#!/usr/bin/env node
/**
 * tools/q.mjs — Zero-round-trip code navigation, compact verification, and visual contact-sheet CLI.
 * Built to cut agent token spend for both Antigravity and Claude Code:
 *   - Eliminates grep -> sed -> sed sequential round-trips
 *   - Replaces whole-file reads with compact symbol outlines
 *   - Pulls single sections from large Markdown docs
 *   - Compresses tsc/test/diff output into 1-line passes or capped unique-error summaries
 *   - Packs multiple screenshots into one <=1024 px labeled JPEG contact sheet
 *
 * Commands:
 *   node tools/q.mjs outline <file...> [--all]
 *   node tools/q.mjs find <pattern> [path] [--ctx N] [--max N] [--files] [--def]
 *   node tools/q.mjs read <file:start-end | file:line~radius> [...]
 *   node tools/q.mjs doc <file.md> [heading-query]
 *   node tools/q.mjs multi <spec...>   (outline:f | find:pat[@path] | doc:f[:q] | f:a-b | f:l~r)
 *   node tools/q.mjs check [--no-tsc] [cmd...]
 *   node tools/q.mjs diff [--max N] [paths...]
 *   node tools/q.mjs sheet <out.jpg> <img1> [img2...] [--size 1024] [--cols N]
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', '.next', '.cache', '.vite',
  'coverage', '__pycache__', '.trash',
]);
const BINARY_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.ico', '.svg',
  '.wav', '.mp3', '.ogg', '.mp4', '.webm', '.mov', '.bin', '.glb', '.gltf',
  '.woff', '.woff2', '.ttf', '.otf', '.zip', '.gz', '.tar', '.pdf', '.db',
  '.db-wal', '.db-shm', '.pb', '.lock',
]);

function rel(p) {
  const r = path.relative(ROOT, path.resolve(p));
  return r && !r.startsWith('..') ? r : p;
}

function readLines(filePath) {
  const full = path.resolve(filePath);
  if (!fs.existsSync(full)) throw new Error(`File not found: ${filePath}`);
  const stat = fs.statSync(full);
  if (stat.size > 5 * 1024 * 1024) throw new Error(`File too large (${(stat.size / 1e6).toFixed(1)} MB): ${filePath}`);
  return fs.readFileSync(full, 'utf8').split(/\r?\n/);
}

function findBlockEnd(lines, startIdx, maxScan = 600) {
  let depth = 0;
  let seenOpen = false;
  const end = Math.min(lines.length, startIdx + maxScan);
  for (let i = startIdx; i < end; i++) {
    const line = lines[i];
    // Strip single-line comments & simple strings for brace balance
    const clean = line
      .replace(/\/\/.*$/, '')
      .replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, '');
    for (let j = 0; j < clean.length; j++) {
      const ch = clean[j];
      if (ch === '{') { depth++; seenOpen = true; }
      else if (ch === '}') {
        depth--;
        if (seenOpen && depth <= 0) return i;
      }
    }
    if (!seenOpen && i > startIdx + 3) return startIdx;
  }
  return seenOpen ? Math.min(lines.length - 1, startIdx + 1) : startIdx;
}

function outlineMarkdown(lines) {
  const headings = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*```/.test(l)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const m = /^(#{1,4})\s+(.+?)\s*$/.exec(l);
    if (m) headings.push({ level: m[1].length, title: m[2], start: i + 1, end: lines.length });
  }
  for (let i = 0; i < headings.length; i++) {
    for (let j = i + 1; j < headings.length; j++) {
      if (headings[j].level <= headings[i].level) {
        headings[i].end = headings[j].start - 1;
        break;
      }
    }
  }
  return headings.map(h => ({
    range: `${h.start}-${h.end}`,
    span: h.end - h.start + 1,
    text: `${'  '.repeat(h.level - 1)}${'#'.repeat(h.level)} ${h.title}`,
  }));
}

function outlineCode(lines, isWgslFile, includeConsts = false) {
  const items = [];
  const wgslRe = /^\s*(?:@(?:vertex|fragment|compute|workgroup_size)\b.*|\b(?:fn|struct)\s+([A-Za-z_]\w*))/;
  const tsTopRe = /^(export\s+)?(default\s+)?(abstract\s+)?(async\s+)?(class|interface|type|enum|function)\s+([A-Za-z_]\w*)/;
  const tsConstRe = /^(export\s+)?const\s+([A-Za-z_]\w*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_]\w*)\s*=>/;
  const tsExportConstRe = /^export\s+const\s+([A-Za-z_]\w*)/;
  const methodRe = /^  (?:public\s+|private\s+|protected\s+|static\s+|readonly\s+|async\s+|get\s+|set\s+|override\s+)*([A-Za-z_]\w*)\s*(?:<[^>]*>)?\s*\([^;]*\)\s*(?::[^{;]+)?\{/;
  const SKIP_KW = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'else', 'try', 'do']);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || /^\s*(\/\/|\*)/.test(line)) continue;

    let m = tsTopRe.exec(line);
    if (m) {
      const end = findBlockEnd(lines, i) + 1;
      const sig = line.trim().replace(/\s*\{.*$/, '').slice(0, 95);
      items.push({ range: `${i + 1}-${end}`, text: sig });
      continue;
    }

    m = tsConstRe.exec(line) || (includeConsts ? /^const\s+[A-Z0-9_]{3,}/.exec(line) : tsExportConstRe.exec(line));
    if (m) {
      const end = line.includes('{') || line.includes('[') || line.includes('`')
        ? findBlockEnd(lines, i) + 1
        : i + 1;
      const sig = line.trim().replace(/\s*\{.*$/, '').slice(0, 95);
      items.push({ range: `${i + 1}-${end}`, text: sig });
      continue;
    }

    m = methodRe.exec(line);
    if (m && !SKIP_KW.has(m[1])) {
      const end = findBlockEnd(lines, i) + 1;
      const sig = '  ' + line.trim().replace(/\s*\{.*$/, '').slice(0, 90);
      items.push({ range: `${i + 1}-${end}`, text: sig });
      continue;
    }

    if (isWgslFile) {
      const wm = wgslRe.exec(line);
      if (wm && (line.includes('fn ') || line.includes('struct '))) {
        const end = findBlockEnd(lines, i) + 1;
        const sig = '  [wgsl] ' + line.trim().replace(/\s*\{.*$/, '').slice(0, 88);
        items.push({ range: `${i + 1}-${end}`, text: sig });
      }
    }
  }
  return items;
}

function cmdOutline(args) {
  const showAll = args.includes('--all');
  const files = args.filter(a => !a.startsWith('--'));
  if (!files.length) throw new Error('Usage: node tools/q.mjs outline <file...> [--all]');
  const maxPerFile = showAll ? 10000 : 120;

  for (const f of files) {
    const lines = readLines(f);
    const isMd = f.endsWith('.md');
    const isWgsl = f.includes('wgsl') || f.endsWith('.glsl');
    const items = isMd ? outlineMarkdown(lines) : outlineCode(lines, isWgsl);
    console.log(`=== ${rel(f)} (${lines.length} lines, ${items.length} symbols) ===`);
    const shown = items.slice(0, maxPerFile);
    for (const it of shown) {
      const extra = it.span ? ` (${it.span}L)` : '';
      console.log(`  ${it.range.padEnd(11)} ${it.text}${extra}`);
    }
    if (items.length > shown.length) {
      console.log(`  ... (+${items.length - shown.length} more; pass --all to show all)`);
    }
  }
}

function walkFiles(targetPath, out = []) {
  const full = path.resolve(targetPath);
  if (!fs.existsSync(full)) return out;
  const stat = fs.statSync(full);
  if (stat.isFile()) {
    out.push(full);
    return out;
  }
  const entries = fs.readdirSync(full, { withFileTypes: true });
  for (const e of entries) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = path.join(full, e.name);
    if (e.isDirectory()) {
      walkFiles(p, out);
    } else if (e.isFile()) {
      const ext = path.extname(e.name).toLowerCase();
      if (BINARY_EXT.has(ext) || e.name.endsWith('.min.js') || e.name.endsWith('.map')) continue;
      out.push(p);
    }
  }
  return out;
}

function enclosingRange(lines, hitIdx, defaultCtx = 4) {
  // Scan up to 45 lines back for a function/method/class/heading header
  let start = Math.max(0, hitIdx - defaultCtx);
  let end = Math.min(lines.length - 1, hitIdx + defaultCtx);
  const defRe = /^(?:export\s+)?(?:async\s+)?(?:function|class|interface|const\s+\w+\s*=)|^  (?:public|private|protected|static|async|get|set)?\s*[A-Za-z_]\w*\s*\([^;]*\)\s*(?::[^{;]+)?\{|^\s*(?:fn|struct)\s+\w+/;
  for (let i = hitIdx; i >= Math.max(0, hitIdx - 45); i--) {
    if (defRe.test(lines[i])) {
      const blockEnd = findBlockEnd(lines, i, 90);
      if (blockEnd >= hitIdx && blockEnd - i <= 55) {
        return [i, blockEnd];
      }
      start = Math.max(i, hitIdx - 12);
      end = Math.min(lines.length - 1, hitIdx + 12);
      return [start, end];
    }
  }
  return [start, end];
}

function cmdFind(args) {
  let pattern = null;
  let searchPath = 'src';
  let ctx = null;
  let maxHits = 35;
  let filesOnly = false;
  let forceDef = false;
  let caseInsensitive = false;

  const pos = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--ctx') ctx = parseInt(args[++i], 10);
    else if (a === '--max') maxHits = parseInt(args[++i], 10);
    else if (a === '--files' || a === '-l') filesOnly = true;
    else if (a === '--def') forceDef = true;
    else if (a === '-i') caseInsensitive = true;
    else pos.push(a);
  }
  pattern = pos[0];
  if (pos[1]) searchPath = pos[1];
  if (!pattern) throw new Error('Usage: node tools/q.mjs find <pattern> [path] [--ctx N] [--max N] [--def] [-i]');

  const re = new RegExp(pattern, caseInsensitive ? 'i' : '');
  const files = walkFiles(searchPath);
  const hits = [];
  const fileCounts = new Map();

  for (const f of files) {
    let text;
    try {
      const st = fs.statSync(f);
      if (st.size > 2 * 1024 * 1024) continue;
      text = fs.readFileSync(f, 'utf8');
    } catch { continue; }
    if (!re.test(text)) continue;
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (re.test(lines[i])) {
        const rf = rel(f);
        fileCounts.set(rf, (fileCounts.get(rf) || 0) + 1);
        hits.push({ file: f, relFile: rf, lineIdx: i, text: lines[i], lines });
      }
    }
  }

  console.log(`=== find /${pattern}/ in ${searchPath}: ${hits.length} hits across ${fileCounts.size} files ===`);
  if (!hits.length) return;

  if (filesOnly) {
    const sorted = [...fileCounts.entries()].sort((a, b) => b[1] - a[1]);
    for (const [f, n] of sorted.slice(0, maxHits)) console.log(`  ${String(n).padStart(4)}  ${f}`);
    if (sorted.length > maxHits) console.log(`  ... (+${sorted.length - maxHits} more files)`);
    return;
  }

  // Smart one-shot mode: if few hits (<=5) or --def / --ctx specified, show context directly!
  const expandMode = forceDef || ctx !== null || hits.length <= 5;
  if (expandMode) {
    const shownHits = hits.slice(0, Math.min(maxHits, 8));
    let totalPrinted = 0;
    const seenRanges = new Map(); // file -> [[s, e]]
    for (const h of shownHits) {
      const [s, e] = ctx !== null
        ? [Math.max(0, h.lineIdx - ctx), Math.min(h.lines.length - 1, h.lineIdx + ctx)]
        : enclosingRange(h.lines, h.lineIdx, 4);
      const prev = seenRanges.get(h.relFile) || [];
      if (prev.some(([ps, pe]) => h.lineIdx >= ps && h.lineIdx <= pe)) continue;
      prev.push([s, e]);
      seenRanges.set(h.relFile, prev);

      console.log(`--- ${h.relFile}:${s + 1}-${e + 1} (match L${h.lineIdx + 1}) ---`);
      for (let i = s; i <= e; i++) {
        const mark = i === h.lineIdx ? '>' : ' ';
        console.log(`${mark}${String(i + 1).padStart(5)}: ${h.lines[i]}`);
        totalPrinted++;
        if (totalPrinted >= 160) break;
      }
      if (totalPrinted >= 160) {
        console.log(`... (output capped at 160 lines; narrow path or pass --ctx 2)`);
        break;
      }
    }
    if (hits.length > shownHits.length) {
      console.log(`... (+${hits.length - shownHits.length} more hits in ${fileCounts.size} files; pass --files or narrow path)`);
    }
  } else {
    for (const h of hits.slice(0, maxHits)) {
      console.log(`${h.relFile}:${h.lineIdx + 1}: ${h.text.trim().slice(0, 120)}`);
    }
    if (hits.length > maxHits) {
      const top = [...fileCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
        .map(([f, n]) => `${f}(${n})`).join(', ');
      console.log(`... (+${hits.length - maxHits} more hits; top files: ${top})`);
    }
  }
}

function parseSliceSpec(spec) {
  // file:100-150 or file:120~20 or file:120
  let m = /^(.+):(\d+)-(\d+)$/.exec(spec);
  if (m) return { file: m[1], start: parseInt(m[2], 10), end: parseInt(m[3], 10) };
  m = /^(.+):(\d+)~(\d+)$/.exec(spec);
  if (m) {
    const c = parseInt(m[2], 10), r = parseInt(m[3], 10);
    return { file: m[1], start: Math.max(1, c - r), end: c + r };
  }
  m = /^(.+):(\d+)$/.exec(spec);
  if (m) {
    const c = parseInt(m[2], 10);
    return { file: m[1], start: Math.max(1, c - 15), end: c + 25 };
  }
  return { file: spec, start: 1, end: null };
}

function cmdRead(args) {
  const force = args.includes('--force');
  const specs = args.filter(a => !a.startsWith('--'));
  if (!specs.length) throw new Error('Usage: node tools/q.mjs read <file:start-end | file:line~radius> [...]');
  let budget = force ? 2000 : 320;

  for (const raw of specs) {
    const { file, start, end } = parseSliceSpec(raw);
    const lines = readLines(file);
    if (end === null && lines.length > 250 && !force) {
      console.log(`=== ${rel(file)} has ${lines.length} lines (>250); showing outline instead (pass :start-end or --force) ===`);
      cmdOutline([file]);
      continue;
    }
    const s = Math.max(1, start);
    const e = Math.min(lines.length, end ?? lines.length);
    const take = Math.min(e - s + 1, budget);
    console.log(`=== ${rel(file)}:${s}-${s + take - 1} (of ${lines.length}) ===`);
    for (let i = s - 1; i < s - 1 + take; i++) {
      console.log(`${String(i + 1).padStart(5)}: ${lines[i]}`);
    }
    budget -= take;
    if (s + take - 1 < e) {
      console.log(`... (capped at budget; ${e - (s + take - 1)} lines omitted)`);
      break;
    }
  }
}

function cmdDoc(args) {
  const file = args[0];
  const query = args.slice(1).join(' ').trim();
  if (!file) throw new Error('Usage: node tools/q.mjs doc <file.md> [heading-query]');
  const lines = readLines(file);
  const sections = outlineMarkdown(lines);

  if (!query) {
    console.log(`=== ${rel(file)} TOC (${lines.length} lines, ${sections.length} headings) ===`);
    for (const s of sections) {
      console.log(`  ${s.range.padEnd(11)} (${String(s.span).padStart(3)}L) ${s.text}`);
    }
    return;
  }

  const re = new RegExp(query, 'i');
  const matches = sections.filter(s => re.test(s.text));
  if (!matches.length) {
    console.log(`No heading matching /${query}/ in ${rel(file)}. Available top headings:`);
    for (const s of sections.filter(x => !x.text.startsWith('    ')).slice(0, 25)) {
      console.log(`  ${s.range.padEnd(11)} ${s.text}`);
    }
    return;
  }

  let budget = 180;
  for (const m of matches) {
    const [s, e] = m.range.split('-').map(Number);
    const take = Math.min(e - s + 1, budget);
    console.log(`=== ${rel(file)}:${s}-${s + take - 1} (${m.text.trim()}) ===`);
    for (let i = s - 1; i < s - 1 + take; i++) {
      console.log(`${String(i + 1).padStart(5)}: ${lines[i]}`);
    }
    budget -= take;
    if (budget <= 0) {
      console.log('... (capped at 180 lines; narrow query)');
      break;
    }
  }
}

function cmdMulti(args) {
  if (!args.length) {
    throw new Error('Usage: node tools/q.mjs multi <outline:f | find:pat[@path] | doc:f[:q] | f:start-end> ...');
  }
  for (const spec of args) {
    if (spec.startsWith('outline:')) {
      cmdOutline([spec.slice(8)]);
    } else if (spec.startsWith('find:')) {
      const rest = spec.slice(5);
      const at = rest.lastIndexOf('@');
      if (at > 0) cmdFind([rest.slice(0, at), rest.slice(at + 1)]);
      else cmdFind([rest]);
    } else if (spec.startsWith('doc:')) {
      const rest = spec.slice(4);
      const colon = rest.indexOf(':');
      if (colon > 0) cmdDoc([rest.slice(0, colon), rest.slice(colon + 1)]);
      else cmdDoc([rest]);
    } else {
      cmdRead([spec]);
    }
  }
}

function stripAnsi(s) {
  return (s || '').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
}

function cmdCheck(args) {
  const noTsc = args.includes('--no-tsc');
  const cmds = args.filter(a => a !== '--no-tsc');
  const tasks = [];
  if (!noTsc && fs.existsSync(path.join(ROOT, 'tsconfig.json'))) tasks.push({ label: 'tsc', cmd: 'npx tsc --noEmit' });
  for (const c of cmds) tasks.push({ label: c.slice(0, 42), cmd: c });
  if (!tasks.length) throw new Error('Nothing to run.');

  const summary = [];
  const failures = [];
  let fullLog = '';
  let allOk = true;

  for (const t of tasks) {
    const t0 = Date.now();
    const res = spawnSync(t.cmd, { shell: true, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
    const dt = ((Date.now() - t0) / 1000).toFixed(1);
    const out = stripAnsi((res.stdout || '') + '\n' + (res.stderr || '')).trim();
    fullLog += `\n=== ${t.cmd} (exit ${res.status}, ${dt}s) ===\n${out}\n`;

    if (res.status === 0) {
      // Pull a compact pass line if present (e.g. vitest/node test counts)
      const statLine = out.split('\n').reverse().find(l => /\b(pass|passed|tests?|ok|0 errors)\b/i.test(l) && l.length < 100);
      summary.push(`${t.label}: OK${statLine ? ` (${statLine.trim()})` : ''} [${dt}s]`);
    } else {
      allOk = false;
      summary.push(`${t.label}: FAIL(exit ${res.status}) [${dt}s]`);
      const lines = out.split('\n').map(l => l.trimEnd()).filter(Boolean);
      const errLines = lines.filter(l => /error TS|FAIL|Error:|AssertionError|✗|×|ERR_/i.test(l));
      const picked = (errLines.length ? errLines : lines.slice(-20));
      const uniq = [...new Set(picked)];
      failures.push({ label: t.label, total: lines.length, lines: uniq.slice(0, 28) });
    }
  }

  console.log(`${allOk ? 'PASS' : 'FAIL'} | ${summary.join(' | ')}`);
  if (!allOk) {
    try { fs.writeFileSync('/tmp/q-check.log', fullLog); } catch {}
    for (const f of failures) {
      console.log(`--- ${f.label} (${f.lines.length} shown of ${f.total} lines; full log /tmp/q-check.log) ---`);
      for (const l of f.lines) console.log('  ' + l.slice(0, 160));
    }
    process.exitCode = 1;
  }
}

function cmdDiff(args) {
  let maxLines = 120;
  const paths = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--max') maxLines = parseInt(args[++i], 10);
    else paths.push(args[i]);
  }
  const st = spawnSync('git', ['status', '-sb', '--', ...paths], { encoding: 'utf8' });
  const stat = spawnSync('git', ['diff', '--stat', '--', ...paths], { encoding: 'utf8' });
  const diff = spawnSync('git', ['diff', '--unified=2', '--', ...paths], { encoding: 'utf8', maxBuffer: 5 * 1024 * 1024 });

  const stLines = (st.stdout || '').trim().split('\n').filter(Boolean);
  console.log(`=== git status (${stLines.length - 1} changed) ===`);
  console.log(stLines.slice(0, 20).join('\n'));
  if (stLines.length > 20) console.log(`... (+${stLines.length - 20} more)`);

  if ((stat.stdout || '').trim()) {
    console.log('=== diff --stat ===');
    console.log(stat.stdout.trim());
  }
  const dLines = (diff.stdout || '').trim().split('\n').filter(Boolean);
  if (dLines.length) {
    console.log(`=== diff hunks (${Math.min(dLines.length, maxLines)}/${dLines.length} lines) ===`);
    console.log(dLines.slice(0, maxLines).join('\n'));
    if (dLines.length > maxLines) {
      console.log(`... (+${dLines.length - maxLines} diff lines omitted; pass specific path or --max N)`);
    }
  }
}

function cmdSheet(args) {
  let size = 1024;
  let cols = null;
  const pos = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--size') size = parseInt(args[++i], 10);
    else if (args[i] === '--cols') cols = parseInt(args[++i], 10);
    else pos.push(args[i]);
  }
  const outPath = pos[0];
  const imgs = pos.slice(1);
  if (!outPath || !imgs.length) {
    throw new Error('Usage: node tools/q.mjs sheet <out.jpg> <img1> [img2...] [--size 1024] [--cols N]');
  }
  for (const img of imgs) {
    if (!fs.existsSync(img)) throw new Error(`Image not found: ${img}`);
  }
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });

  if (imgs.length === 1) {
    const r = spawnSync('sips', ['-Z', String(size), '-s', 'format', 'jpeg', '-s', 'formatOptions', '85', imgs[0], '--out', outPath], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(r.stderr || 'sips failed');
    console.log(`sheet: 1 image -> ${outPath} (max ${size}px)`);
    return;
  }

  const n = imgs.length;
  const c = cols || Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / c);
  const cellW = Math.floor(size / c);
  const cellH = Math.floor((size * 0.75) / Math.max(rows, 1));

  // Build ffmpeg filter_complex: scale+pad each image to cellW x cellH, draw small filename label, tile into c x rows
  const ffArgs = ['-y', '-loglevel', 'error'];
  for (const img of imgs) ffArgs.push('-i', img);
  const filters = [];
  for (let i = 0; i < n; i++) {
    const label = path.basename(imgs[i]).replace(/[':\\]/g, '');
    filters.push(
      `[${i}:v]scale=${cellW}:${cellH}:force_original_aspect_ratio=decrease,` +
      `pad=${cellW}:${cellH}:(ow-iw)/2:(oh-ih)/2:color=0x181818,` +
      `drawbox=x=0:y=0:w=iw:h=22:color=black@0.65:t=fill,` +
      `drawtext=text='${label}':x=6:y=4:fontsize=14:fontcolor=white[v${i}]`
    );
  }
  // Pad remaining grid cells with dark frames if needed
  const totalCells = c * rows;
  for (let i = n; i < totalCells; i++) {
    filters.push(`color=c=0x181818:s=${cellW}x${cellH}:d=1[v${i}]`);
  }
  const concatIn = Array.from({ length: totalCells }, (_, i) => `[v${i}]`).join('');
  filters.push(`${concatIn}xstack=inputs=${totalCells}:layout=${
    Array.from({ length: totalCells }, (_, i) => `${(i % c) * cellW}_${Math.floor(i / c) * cellH}`).join('|')
  }[out]`);

  ffArgs.push('-filter_complex', filters.join(';'), '-map', '[out]', '-frames:v', '1', '-q:v', '4', outPath);
  const r = spawnSync('ffmpeg', ffArgs, { encoding: 'utf8' });
  if (r.status !== 0) {
    // Fallback without drawtext (in case libfreetype is absent)
    const fbFilters = filters.map(f => f.replace(/,drawtext=[^[]+/, ''));
    const fbArgs = ffArgs.slice(0, ffArgs.indexOf('-filter_complex'));
    fbArgs.push('-filter_complex', fbFilters.join(';'), '-map', '[out]', '-frames:v', '1', '-q:v', '4', outPath);
    const r2 = spawnSync('ffmpeg', fbArgs, { encoding: 'utf8' });
    if (r2.status !== 0) throw new Error(r2.stderr || r.stderr || 'ffmpeg failed');
  }
  const sz = fs.statSync(outPath).size;
  console.log(`sheet: ${n} images (${c}x${rows}) -> ${outPath} (${(sz / 1024).toFixed(0)} KB, ${c * cellW}x${rows * cellH})`);
}

const [cmd, ...rest] = process.argv.slice(2);
try {
  switch (cmd) {
    case 'outline': case 'o': cmdOutline(rest); break;
    case 'find': case 'f': cmdFind(rest); break;
    case 'read': case 'r': cmdRead(rest); break;
    case 'doc': case 'd': cmdDoc(rest); break;
    case 'multi': case 'm': cmdMulti(rest); break;
    case 'check': case 'c': cmdCheck(rest); break;
    case 'diff': cmdDiff(rest); break;
    case 'sheet': case 's': cmdSheet(rest); break;
    default:
      console.log(`tools/q.mjs — zero-round-trip code lookup & verification CLI
Commands:
  outline|o <file...> [--all]                       Compact symbol/heading map with line ranges
  find|f <pattern> [path] [--ctx N] [--max N] [--def]  One-shot grep + enclosing block/context
  read|r <file:start-end | file:line~r> [...]       Batch multi-slice reader (refuses >250L whole files)
  doc|d <file.md> [heading-query]                   Markdown TOC or single-section slice
  multi|m <outline:f | find:pat[@path] | doc:f[:q] | f:a-b> ...  Combine queries into 1 turn
  check|c [--no-tsc] [cmd...]                       1-line PASS or capped unique-error gate
  diff [--max N] [paths...]                         Compact git status + stat + capped hunks
  sheet|s <out.jpg> <img1> [img2...] [--size 1024]  Pack shots into 1 labeled <=1024px JPEG`);
      if (cmd && cmd !== '--help' && cmd !== '-h') process.exitCode = 1;
  }
} catch (err) {
  console.error(`q.mjs error: ${err.message}`);
  process.exitCode = 1;
}
