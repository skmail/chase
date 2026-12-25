#!/usr/bin/env python3
"""Sandbox-native token-budget & context-efficiency hook for Antigravity (agy).

Runs 100% inside the workspace / artifact sandbox:
  - Lives in .agents/hooks/ (workspace-local)
  - Stores state ONLY in <artifactDirectoryPath>/scratch/ (or /tmp fallback)
  - Reads target files ONLY after verifying realpath is inside workspacePaths / artifactDirectoryPath / /tmp
  - Reads exact live token usage from transcriptPath (PLANNER_RESPONSE.input_tokens + cache_read_tokens)
  - Strictly fail-open (any error outputs {} and exits 0)

Events handled:
  PreInvocation:
    1. Live context-depth alerts at 150k, 220k (user + model), and 280k+ (every +40k).
       Auto-resets alert buckets and read-dedup cache when /compact drops context >35%.
    2. Sequential solo-tool streak detector (4+ back-to-back single-tool turns) -> 1-line batching nudge.
  PreToolUse (read_file | run_command | invoke_subagent):
    1. read_file: block whole-file reads >300 lines once (suggest tools/q.mjs outline or StartLine/EndLine).
    2. read_file: block exact unchanged re-reads once (tracked by mtime + size).
    3. read_file: block images >1280px once (suggest sips -Z 1024 or tools/q.mjs sheet).
    4. run_command: permanently block headless agent launches (claude -p, agy -p, gemini -p).
    5. run_command: block until/while sleep polling loops once (suggest schedule / NotificationTimeoutSeconds).
    6. run_command: block bare `cat <file>` on >300-line files once.
    7. invoke_subagent: nudge once when launching `research` without Model="flash"/"flash_lite".
"""
import json, os, re, struct, sys, time

MAX_WHOLE_LINES = 300
MAX_IMAGE_SIDE = 1280
IMAGE_BUDGET_SOFT = 6
FILE_CHURN_LIMIT = 6
CMD_REPEAT_LIMIT = 8
CTX_WARN_1 = 150_000
CTX_WARN_2 = 220_000
CTX_URGENT = 280_000
# Worker cap: past this a worker lands, writes a progress note and ends; a fresh worker continues from brief + note.
# Not applied to the conversation the user started.
WORKER_CAP = 150_000
# Pre-cap guard:
# Above WORKER_PRECAP, block >200-line read_file / q.mjs reads in workers so a large batch cannot overshoot past 155k.
WORKER_PRECAP = 135_000
PRECAP_MAX_LINES = 200
CAP_ALLOWED_CMD = re.compile(r'tools/harness/snap\.mjs|\bgit (status|diff|log|add|commit)\b')
CTX_URGENT_STEP = 40_000
SOLO_STREAK_NUDGE = 4
TAIL_BYTES = 256 * 1024
IMAGE_EXT = ('.png', '.jpg', '.jpeg', '.webp', '.gif')

HEADLESS_RE = re.compile(
    r'(?:^|[;&|(`])\s*'
    r'(?:(?:nohup|exec|env|time|caffeinate|timeout\s+\S+|[A-Za-z_][A-Za-z0-9_]*=\S*)\s+)*'
    r'(?:\S*/)?(?:claude|agy|gemini)\s+(?:[^;&|\n]*\s)?(?:-p\b|--print\b|--prompt(?![-\w])|--no-session-persistence\b)',
    re.M,
)
LITERAL_RE = re.compile(r"<<-?\s*(['\"])(\w+)\1.*?\n.*?^\s*\2\s*$|'[^']*'", re.S | re.M)
POLL_LOOP_RE = re.compile(r'\b(?:until|while)\b[^;\n]*;\s*do\b[^;\n]*\bsleep\s+\d+', re.S)
BARE_CAT_RE = re.compile(r'^\s*cat\s+([^\s|;&><]+)\s*$')


def emit(obj):
    sys.stdout.write(json.dumps(obj) + '\n')


def allowed_roots(data):
    raw_roots = ['/tmp', '/private/tmp']
    for p in data.get('workspacePaths') or []:
        if p:
            raw_roots.append(p)
    for k in ('artifactDirectoryPath', 'cwd'):
        p = data.get(k)
        if p:
            raw_roots.append(p)
    tp = data.get('transcriptPath')
    if tp:
        raw_roots.append(os.path.dirname(tp))
    out = set()
    for r in raw_roots:
        norm = os.path.normpath(os.path.abspath(r))
        out.add(norm)
        try:
            out.add(os.path.realpath(norm))
        except OSError:
            pass
    return sorted(out)


def is_safe_path(path, roots):
    if not path:
        return False
    # Check lexical path FIRST (zero syscalls) so we never lstat() outside the sandbox!
    norm = os.path.normpath(os.path.abspath(path))
    if not any(norm == r or norm.startswith(r + os.sep) for r in roots):
        return False
    try:
        rp = os.path.realpath(norm)
    except OSError:
        return False
    return any(rp == r or rp.startswith(r + os.sep) for r in roots)


def state_path_for(data):
    art = data.get('artifactDirectoryPath') or ''
    cid = re.sub(r'[^A-Za-z0-9_.-]', '_', str(data.get('conversationId') or 'default'))
    if art:
        d = os.path.join(art, 'scratch')
        try:
            os.makedirs(d, exist_ok=True)
            return os.path.join(d, f'.token_budget_{cid[:16]}.json')
        except OSError:
            pass
    return os.path.join('/tmp', f'agy_token_budget_{cid[:24]}.json')


def load_state(path):
    try:
        with open(path, 'r', encoding='utf-8') as f:
            st = json.load(f)
            st.setdefault('img_reads', 0)
            st.setdefault('file_edits', {})
            st.setdefault('cmd_counts', {})
            st.setdefault('churn_warned', {})
            return st
    except (OSError, ValueError):
        return {
            'ctx_level': -1, 'last_ctx': 0, 'reads': {}, 'retries': {},
            'solo_streak': 0, 'last_nudge_step': -99,
            'img_reads': 0, 'file_edits': {}, 'cmd_counts': {}, 'churn_warned': {},
        }


def save_state(path, state):
    try:
        tmp = path + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(state, f)
        os.replace(tmp, path)
    except OSError:
        pass


def read_transcript_stats(transcript_path, roots):
    """Returns (last_ctx_tokens, recent_turn_tool_counts) from the tail of transcript.jsonl."""
    if not transcript_path or not is_safe_path(transcript_path, roots):
        return None, []
    try:
        size = os.path.getsize(transcript_path)
        with open(transcript_path, 'rb') as f:
            f.seek(max(0, size - TAIL_BYTES))
            chunk = f.read()
    except OSError:
        return None, []

    lines = chunk.split(b'\n')
    if size > TAIL_BYTES and lines:
        lines = lines[1:]  # drop partial first line

    last_ctx = None
    turn_tool_counts = []
    cur_tools = 0
    seen_planner = False
    for raw in lines:
        if not raw:
            continue
        if b'"PLANNER_RESPONSE"' in raw:
            try:
                obj = json.loads(raw)
            except ValueError:
                continue
            if obj.get('type') == 'PLANNER_RESPONSE':
                if seen_planner:
                    turn_tool_counts.append(cur_tools)
                seen_planner = True
                cur_tools = 0
                inp = obj.get('input_tokens') or 0
                cac = obj.get('cache_read_tokens') or 0
                if inp or cac:
                    last_ctx = inp + cac
        elif seen_planner and b'"GENERIC"' in raw:
            try:
                if json.loads(raw).get('type') == 'GENERIC':
                    cur_tools += 1
            except ValueError:
                pass
        elif seen_planner and b'"USER_INPUT"' in raw:
            try:
                if json.loads(raw).get('type') == 'USER_INPUT':
                    turn_tool_counts.append(cur_tools)
                    seen_planner = False
                    cur_tools = 0
            except ValueError:
                pass
    if seen_planner:
        turn_tool_counts.append(cur_tools)
    return last_ctx, turn_tool_counts


def count_lines(path):
    n = 0
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 18), b''):
            n += chunk.count(b'\n')
    return n


def image_size(path):
    with open(path, 'rb') as f:
        head = f.read(32)
        if head[:8] == b'\x89PNG\r\n\x1a\n':
            return struct.unpack('>II', head[16:24])
        if head[:4] == b'RIFF' and head[8:12] == b'WEBP' and head[12:16] == b'VP8X':
            w = int.from_bytes(head[24:27], 'little') + 1
            h = int.from_bytes(head[27:30], 'little') + 1
            return w, h
        if head[:2] == b'\xff\xd8':
            f.seek(2)
            while True:
                b = f.read(1)
                while b and b != b'\xff':
                    b = f.read(1)
                while b == b'\xff':
                    b = f.read(1)
                if not b:
                    return None
                marker = b[0]
                seglen = struct.unpack('>H', f.read(2))[0]
                if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
                    h, w = struct.unpack('>xHH', f.read(5))
                    return w, h
                f.seek(seglen - 2, 1)
    return None


def ctx_level_of(ctx):
    if ctx < CTX_WARN_1:
        return -1
    if ctx < CTX_WARN_2:
        return 0
    if ctx < CTX_URGENT:
        return 1
    return 2 + (ctx - CTX_URGENT) // CTX_URGENT_STEP


def is_worker(data, state, roots):
    """A conversation the user did not start (subagent or system message) begins with a SYSTEM step."""
    if 'role' not in state:
        tp = data.get('transcriptPath') or ''
        role = None
        if tp and is_safe_path(tp, roots):
            try:
                with open(tp, 'rb') as f:
                    first = f.readline()
                if first.strip():
                    role = 'worker' if json.loads(first).get('source') == 'SYSTEM' else 'main'
            except (OSError, ValueError):
                role = None
        if role is None:
            return False  # transcript not written yet: decide on a later call
        state['role'] = role
    return state['role'] == 'worker'


CAP_MESSAGE = (
    '[token-budget] CONTEXT CAP ({k}k >= 150k). Stop this step now; a fresh worker continues it. '
    '1) Commit all finished, verified edits (git commit -m "..." -- <files>); '
    'every edited file must either be committed OR explicitly listed (path + status) in .harness/notes/<stepId>.md. '
    '2) Write .harness/notes/<stepId>.md (at most 60 lines): what is done (commit ids), every uncommitted edited file, '
    'what is left, the exact file:line ranges and numbers the next worker needs, and any failing check. '
    '3) End your turn with one line: `CAP: note .harness/notes/<stepId>.md; start a fresh worker for this step with this note`. '
    'From now on read_file and run_command are blocked, except snap.mjs and git status/diff/log/add/commit.'
)

PRECAP_MESSAGE = (
    '[token-budget] PRE-CAP GUARD ({k}k >= 135k): blocked read of {lines} lines (>{max_l}). '
    'Do not load more large files in this worker — finish your current edit, commit finished files '
    '(`git commit -m "..." -- <files>`), list EVERY remaining edited file in '
    '`.harness/notes/<stepId>.md`, and end with `CAP: note .harness/notes/<stepId>.md; start a fresh worker for this step with this note`.'
)


def qmjs_read_lines(cmd, cwd, roots):
    """Total lines requested by a `node tools/q.mjs` range/doc read command (0 for search/check/diff/sheet/outline)."""
    if 'tools/q.mjs' not in cmd:
        return 0
    toks = [t.strip('\'"') for t in cmd.replace('\\n', ' ').split()]
    if 'tools/q.mjs' not in toks:
        return 0
    idx = toks.index('tools/q.mjs')
    sub = toks[idx + 1] if idx + 1 < len(toks) else ''
    specs = toks[idx + 2:]
    total = 0
    def _nlines(rel):
        fp = rel if os.path.isabs(rel) else os.path.join(cwd, rel)
        return count_lines(fp) if is_safe_path(fp, roots) and os.path.isfile(fp) else 0
    if sub == 'doc':
        files = [t for t in specs if re.search(r'\.\w+$', t) and not t.startswith('-')]
        has_query = any(not re.search(r'\.\w+$', t) and not t.startswith('-') for t in specs)
        if not has_query:
            for f in files:
                total += _nlines(f)
    elif sub == 'multi':
        for t in specs:
            if t.startswith(('outline:', 'find:')):
                continue
            if t.startswith('doc:'):
                f, _, q = t[4:].partition(':')
                if not q:
                    total += _nlines(f)
                continue
            m = re.fullmatch(r'([^\s:]+\.\w+)(?::(\d+)(?:-(\d+)|~(\d+)))?', t)
            if m:
                f, a1, b1, r1 = m.groups()
                if a1 and b1:
                    total += max(0, int(b1) - int(a1) + 1)
                elif a1 and r1:
                    total += 2 * int(r1) + 1
                else:
                    total += _nlines(f)
    return total


def handle_pre_invocation(data, state, spath, roots):
    tp = data.get('transcriptPath') or ''
    ctx, turn_counts = read_transcript_stats(tp, roots)
    inject = []
    changed = False

    if ctx is not None:
        # Detect /compact (context dropped >35% from previous peak) -> reset alert buckets & read cache
        if state.get('last_ctx', 0) > 80_000 and ctx < state['last_ctx'] * 0.65:
            state['ctx_level'] = -1
            state['reads'] = {}
            state['img_reads'] = 0
            state['capped'] = False
            changed = True
        if ctx != state.get('last_ctx'):
            state['last_ctx'] = ctx
            changed = True

        if ctx >= WORKER_CAP and not state.get('capped') and is_worker(data, state, roots):
            state['capped'] = True
            changed = True
            inject.append({'systemMessage': {'systemMessage': CAP_MESSAGE.format(k=ctx // 1000)}})

        lvl = ctx_level_of(ctx)
        if lvl > state.get('ctx_level', -1):
            state['ctx_level'] = lvl
            changed = True
            k = ctx // 1000
            if lvl == 0:
                inject.append({
                    'systemMessage': {
                        'systemMessage': (
                            f'[token-budget] Context is {k}k tokens. Batch independent tool calls, '
                            f'use `node tools/q.mjs` (outline/find/multi/check), and avoid starting new unrelated tasks here.'
                        )
                    }
                })
            elif lvl == 1:
                inject.append({
                    'systemMessage': {
                        'systemMessage': (
                            f'[token-budget] Context reached {k}k tokens. '
                            f'Wrap up this step cleanly, save state to disk, and recommend `/compact` or a fresh conversation.'
                        ),
                        'metadata': {
                            'user_markdown': (
                                f'> **Token Budget:** Context is **{k}k tokens**. '
                                f'Run `/compact` or start a fresh conversation at the next checkpoint to avoid 300k+ costs.'
                            )
                        },
                    }
                })
            else:
                inject.append({
                    'systemMessage': {
                        'systemMessage': (
                            f'[token-budget] HIGH CONTEXT ({k}k tokens). '
                            f'Do NOT start new steps here: finish the active edit, write a short handoff to disk, '
                            f'and ask the user to run `/compact` or open a new conversation.'
                        ),
                        'metadata': {
                            'user_markdown': (
                                f'> **Token Budget Warning:** Context is **{k}k tokens** (high-cost band). '
                                f'Consider `/compact` or a fresh conversation now.'
                            )
                        },
                    }
                })

    # Solo-turn streak check (only on follow-up invocations within an active turn)
    step_idx = int(data.get('initialNumSteps') or 0)
    if turn_counts:
        streak = 0
        for c in reversed(turn_counts):
            if c == 1:
                streak += 1
            else:
                break
        if streak >= SOLO_STREAK_NUDGE and step_idx - state.get('last_nudge_step', -99) >= 12:
            state['last_nudge_step'] = step_idx
            changed = True
            inject.append({
                'systemMessage': {
                    'systemMessage': (
                        f'[token-budget] {streak} sequential single-tool turns in a row. '
                        f'Batch independent reads/commands in one turn or use `node tools/q.mjs multi` to save full-context round-trips.'
                    )
                }
            })

    if changed:
        save_state(spath, state)
    return {'injectSteps': inject} if inject else {}


def deny_once(state, spath, sig, reason):
    retries = state.setdefault('retries', {})
    if retries.get(sig):
        del retries[sig]
        save_state(spath, state)
        return {'decision': 'allow'}
    retries[sig] = int(time.time())
    # Keep retry map compact
    if len(retries) > 30:
        for k in sorted(retries, key=retries.get)[:-15]:
            del retries[k]
    save_state(spath, state)
    return {'decision': 'deny', 'reason': reason}


def handle_pre_tool_use(data, state, spath, roots):
    tc = data.get('toolCall') or {}
    name = tc.get('name') or ''
    args = tc.get('args') or {}

    if state.get('capped'):
        cmd = str(args.get('CommandLine') or '')
        if name in ('read_file', 'invoke_subagent') or (name == 'run_command' and not CAP_ALLOWED_CMD.search(cmd)):
            return {'decision': 'deny', 'reason': CAP_MESSAGE.format(k=state.get('last_ctx', 0) // 1000)}

    # Pre-cap guard (workers only, ctx >= WORKER_PRECAP): block >200-line read_file / q.mjs reads to prevent batch overshoot >155k.
    last_ctx = state.get('last_ctx', 0)
    if last_ctx >= WORKER_PRECAP and is_worker(data, state, roots):
        if name == 'read_file':
            p_chk = args.get('Path') or args.get('AbsolutePath') or ''
            if p_chk and not p_chk.lower().endswith(IMAGE_EXT) and is_safe_path(p_chk, roots) and os.path.isfile(p_chk):
                s_l = args.get('StartLine')
                e_l = args.get('EndLine')
                if s_l is not None and e_l is not None:
                    req_lines = max(0, int(e_l) - int(s_l) + 1)
                elif s_l is not None:
                    req_lines = max(0, count_lines(p_chk) - int(s_l) + 1)
                elif e_l is not None:
                    req_lines = int(e_l)
                else:
                    req_lines = count_lines(p_chk)
                if req_lines > PRECAP_MAX_LINES:
                    return {
                        'decision': 'deny',
                        'reason': PRECAP_MESSAGE.format(k=last_ctx // 1000, lines=req_lines, max_l=PRECAP_MAX_LINES),
                    }
        elif name == 'run_command':
            cmd_chk = str(args.get('CommandLine') or '')
            if not CAP_ALLOWED_CMD.search(cmd_chk) and 'tools/q.mjs' in cmd_chk:
                req_lines = qmjs_read_lines(cmd_chk, data.get('cwd') or '.', roots)
                if req_lines > PRECAP_MAX_LINES:
                    return {
                        'decision': 'deny',
                        'reason': PRECAP_MESSAGE.format(k=last_ctx // 1000, lines=req_lines, max_l=PRECAP_MAX_LINES),
                    }

    if name == 'read_file':
        path = args.get('Path') or args.get('AbsolutePath') or ''
        if not is_safe_path(path, roots) or not os.path.isfile(path):
            return {'decision': 'allow'}

        low = path.lower()
        # Rule 1: Oversized image & per-session image budget
        if low.endswith(IMAGE_EXT):
            sz = image_size(path)
            if sz and max(sz) > MAX_IMAGE_SIDE:
                sig = f'img:{path}:{sz}'
                return deny_once(
                    state, spath, sig,
                    f'Image {os.path.basename(path)} is {sz[0]}x{sz[1]} (>{MAX_IMAGE_SIDE}px). '
                    f'Downscale with `sips -Z 1024` or pack multiple shots with `node tools/q.mjs sheet <out.jpg> <imgs...>` (retry identically to override).'
                )
            cnt = state.get('img_reads', 0)
            if cnt >= IMAGE_BUDGET_SOFT:
                sig = f'imgbudget:{cnt}:{path}'
                res = deny_once(
                    state, spath, sig,
                    f'Already loaded {cnt} images in this session (each image is re-billed on every turn). '
                    f'Pack shots into one contact sheet with `node tools/q.mjs sheet <out.jpg> <imgs...>` or check metrics instead (retry identically to override).'
                )
                if res.get('decision') == 'deny':
                    return res
            state['img_reads'] = cnt + 1
            save_state(spath, state)
            return {'decision': 'allow'}

        start_l = args.get('StartLine')
        end_l = args.get('EndLine')
        ranged = start_l is not None or end_l is not None

        # Rule 2: Whole-file read > 300 lines
        if not ranged:
            nlines = count_lines(path)
            if nlines > MAX_WHOLE_LINES:
                sig = f'long:{path}:{nlines}'
                rel_p = os.path.relpath(path, data.get('cwd') or '.')
                hint = f'node tools/q.mjs doc {rel_p}' if low.endswith('.md') else f'node tools/q.mjs outline {rel_p}'
                return deny_once(
                    state, spath, sig,
                    f'{rel_p} has {nlines} lines (>{MAX_WHOLE_LINES}). '
                    f'Run `{hint}` or pass StartLine/EndLine instead of reading the whole file (retry identically to override).'
                )

        # Rule 3: Exact unchanged re-read
        try:
            st = os.stat(path)
            stamp = f'{st.st_mtime_ns}:{st.st_size}'
        except OSError:
            return {'decision': 'allow'}
        rkey = f'{os.path.realpath(path)}:{start_l}:{end_l}'
        reads = state.setdefault('reads', {})
        if reads.get(rkey) == stamp:
            sig = f'reread:{rkey}:{stamp}'
            return deny_once(
                state, spath, sig,
                f'Unchanged re-read of {os.path.basename(path)} ({start_l or 1}-{end_l or "EOF"}) already in context. '
                f'Reuse prior lines or retry identically if context was compacted.'
            )
        reads[rkey] = stamp
        if len(reads) > 200:
            reads.pop(next(iter(reads)))
        save_state(spath, state)
        return {'decision': 'allow'}

    if name == 'run_command':
        cmd = args.get('CommandLine') or ''
        stripped = LITERAL_RE.sub("''", cmd)

        # Rule 4: Headless agent launches (hard block)
        if HEADLESS_RE.search(stripped):
            return {
                'decision': 'deny',
                'reason': 'Blocked: headless agent launches (`claude -p`, `agy -p`, `gemini -p`) leave unaudited spend. Use `invoke_subagent` instead.',
            }

        # Rule 5: Polling loops (once)
        if POLL_LOOP_RE.search(stripped):
            sig = f'poll:{cmd[:120]}'
            return deny_once(
                state, spath, sig,
                'Avoid shell `until/while ... sleep` polling loops (wastes wall time & timeouts). '
                'Use `schedule` or `NotificationTimeoutSeconds` instead (retry identically to override).'
            )

        # Rule 6: Bare `cat <big-file>` (once)
        m = BARE_CAT_RE.match(stripped)
        if m:
            target = m.group(1).strip('"\'')
            cwd = data.get('cwd') or '.'
            full = target if os.path.isabs(target) else os.path.join(cwd, target)
            if is_safe_path(full, roots) and os.path.isfile(full):
                nlines = count_lines(full)
                if nlines > MAX_WHOLE_LINES:
                    sig = f'cat:{full}:{nlines}'
                    return deny_once(
                        state, spath, sig,
                        f'`cat {target}` dumps {nlines} lines into context. '
                        f'Use `node tools/q.mjs outline {target}` or `read_file` with StartLine/EndLine (retry identically to override).'
                    )

        # Rule 7: Repeated probe/capture/bench spiral detector
        words = re.sub(r'^cd \S+ (?:&&|;) ', '', stripped.strip()).split()
        ckey = ' '.join(words[:2]) if words and words[0] in ('node', 'npx', 'python3', 'npm', 'bun') else ''
        if ckey and not ckey.startswith('node tools/q.mjs'):
            cc = state.setdefault('cmd_counts', {})
            cc[ckey] = cc.get(ckey, 0) + 1
            if cc[ckey] >= CMD_REPEAT_LIMIT and cc[ckey] % CMD_REPEAT_LIMIT == 0:
                save_state(spath, state)
                return deny_once(
                    state, spath, f'cmdrepeat:{ckey}:{cc[ckey]}',
                    f'You ran `{ckey}` {cc[ckey]} times in this session (trial-and-error spiral). '
                    f'Batch remaining edits first, then run ONE verification pass at the end of the round (retry identically to run now).'
                )
            save_state(spath, state)
        return {'decision': 'allow'}

    if name == 'edit_file':
        path = args.get('Path') or ''
        if path:
            bn = os.path.basename(path)
            fe = state.setdefault('file_edits', {})
            fe[bn] = fe.get(bn, 0) + 1
            if fe[bn] >= FILE_CHURN_LIMIT and fe[bn] % FILE_CHURN_LIMIT == 0:
                save_state(spath, state)
                return deny_once(
                    state, spath, f'churn:{bn}:{fe[bn]}',
                    f'You edited `{bn}` {fe[bn]} times in this session. '
                    f'Combine multiple hunks into one `edit_file(Edits=[...])` call and verify once per round (retry identically to proceed).'
                )
            save_state(spath, state)
        return {'decision': 'allow'}

    if name == 'invoke_subagent':
        tname = (args.get('TypeName') or '').lower()
        model = (args.get('Model') or '').lower()
        if tname == 'research' and model in ('', 'inherit'):
            sig = f'sub:{tname}:{args.get("Role", "")}'
            return deny_once(
                state, spath, sig,
                'Read-only `research` subagent defaults to the heavy parent model. '
                'Pass `Model: "flash"` (or `"flash_lite"` for simple scans) to save tokens, or retry identically if you need the full model.'
            )
        return {'decision': 'allow'}

    return {'decision': 'allow'}


def main():
    raw = sys.stdin.read()
    if not raw.strip():
        emit({})
        return
    data = json.loads(raw)
    event = data.get('hookEventName') or ''
    roots = allowed_roots(data)
    spath = state_path_for(data)
    state = load_state(spath)

    if event == 'PreInvocation':
        emit(handle_pre_invocation(data, state, spath, roots))
    elif event == 'PreToolUse':
        emit(handle_pre_tool_use(data, state, spath, roots))
    else:
        emit({})


if __name__ == '__main__':
    try:
        main()
    except Exception:
        emit({})
        sys.exit(0)
