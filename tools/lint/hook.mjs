#!/usr/bin/env node
// Agent lint gate, shared by Claude Code and Antigravity. Reads the hook event on stdin, prints one JSON reply.
//   Claude      PostToolUse Edit|Write  lint the edited file; violations go back to the agent to fix now
//               Stop                    lint every file this session touched; block once, tighten the baseline
//               PreToolUse              edits to the lint rules or baseline, and `--init`, ask the user first
//   Antigravity (no post-edit or stop event) PreInvocation injects the report for pending edited files;
//               PreToolUse records edited files and guards the rules.
// Fail-open: any internal error prints {} so a broken linter never blocks the agent.
import fs from 'node:fs';
import path from 'node:path';
import { CODE_FILE, LINT_ROOTS } from './findings.mjs';

const GUARDED = new Set(['tools/lint/baseline.json', '.oxlintrc.json', 'tools/lint/structure.mjs', 'tools/lint/layers.json']);
const INIT_CMD = /lint\.mjs\b[^\n]*--init/;
const GUARD_REASON = 'This changes the lint rules or baseline. Only with the user\'s explicit approval: fix the code instead.';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');

function rel(file) {
  if (!file) return null;
  const r = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  return r.startsWith('..') ? null : r;
}

function lintable(r) {
  return r && CODE_FILE.test(r) && LINT_ROOTS.some((d) => r.startsWith(`${d}/`));
}

function statePath(id) {
  return path.join(root, '.harness', 'lint', `${String(id || 'default').replace(/[^\w.-]/g, '_')}.json`);
}

function loadState(id) {
  try { return JSON.parse(fs.readFileSync(statePath(id), 'utf8')); } catch { return { touched: [] }; }
}

function saveState(id, state) {
  fs.mkdirSync(path.dirname(statePath(id)), { recursive: true });
  fs.writeFileSync(statePath(id), JSON.stringify(state));
}

function remember(id, r) {
  const state = loadState(id);
  if (!state.touched.includes(r)) state.touched.push(r);
  saveState(id, state);
}

// Loaded lazily: guard-only events (every Bash call) should not pay for oxlint.
async function lint(files, opts) {
  const { check, formatReport } = await import('./check.mjs');
  const res = check(root, files, opts);
  return { ...res, report: res.violations.length ? formatReport(res.violations) : '' };
}

async function claude(ev) {
  const event = ev.hook_event_name;
  const input = ev.tool_input ?? {};
  const file = rel(input.file_path ?? input.notebook_path);
  if (event === 'PreToolUse') {
    const guarded = GUARDED.has(file) || (ev.tool_name === 'Bash' && INIT_CMD.test(input.command ?? ''));
    if (!guarded) return {};
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: GUARD_REASON } };
  }
  if (event === 'PostToolUse') {
    if (!lintable(file)) return {};
    remember(ev.session_id, file);
    const { report } = await lint([file]);
    return report ? { decision: 'block', reason: report } : {};
  }
  if (event === 'Stop') {
    const { touched } = loadState(ev.session_id);
    if (!touched.length) return {};
    const { report, violations } = await lint(touched, { tighten: true });
    if (!report) return {};
    // One forced fix round; after that, let the turn end and tell the user rather than loop.
    if (ev.stop_hook_active) return { systemMessage: `Lint: ${violations.length} violation(s) left in files this session changed. Run npm run lint.` };
    return { decision: 'block', reason: report };
  }
  return {};
}

// Records the edit; PreInvocation reports on it before the next model step. No hard deny here: the usual fix
// (moving code into a new or sibling module) is itself an edit to another file.
function antigravityPreToolUse(ev, id) {
  const name = ev.toolCall?.name ?? '';
  if (name !== 'edit_file' && name !== 'write_file') return { decision: 'allow' };
  const target = rel(ev.toolCall?.args?.Path);
  if (GUARDED.has(target)) return { decision: 'deny', reason: GUARD_REASON };
  if (lintable(target)) remember(id, target);
  return { decision: 'allow' };
}

async function antigravity(ev) {
  const id = `agy-${ev.conversationId ?? 'default'}`;
  if (ev.hookEventName === 'PreToolUse') return antigravityPreToolUse(ev, id);
  if (ev.hookEventName !== 'PreInvocation') return {};
  const state = loadState(id);
  if (!state.touched.length) return {};
  const { violations, report } = await lint(state.touched);
  // Files that pass leave the pending list, so a clean session costs nothing per step.
  const failing = new Set(violations.map((v) => v.file));
  state.touched = state.touched.filter((f) => failing.has(f) || violations.some((v) => f.startsWith(`${v.file}/`)));
  saveState(id, state);
  return report ? { injectSteps: [{ systemMessage: { systemMessage: report } }] } : {};
}

async function main() {
  const raw = fs.readFileSync(0, 'utf8');
  if (!raw.trim()) return {};
  const ev = JSON.parse(raw);
  return ev.hookEventName ? antigravity(ev) : claude(ev);
}

main()
  .then((out) => process.stdout.write(`${JSON.stringify(out)}\n`))
  .catch((err) => {
    process.stderr.write(`lint hook: ${err?.message ?? err}\n`);
    process.stdout.write('{}\n');
  });
