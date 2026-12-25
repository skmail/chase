// Structure rules oxlint cannot express: layer boundaries, file and folder naming, folder size.
import fs from 'node:fs';
import path from 'node:path';
import { CODE_FILE, makeFinding } from './findings.mjs';

export const MAX_FILES_PER_FOLDER = 20;
// The engine is the reusable layer: it must not reach up into the game, its maps or its tools.
// Set in tools/lint/layers.json: {"core": "src/engine/", "above": ["demo", "game", ...]} (names under src/).
const LAYERS = JSON.parse(fs.readFileSync(new URL('./layers.json', import.meta.url), 'utf8'));
const ENGINE_DIR = LAYERS.core;
const APP_LAYERS = new RegExp(`^src/(${LAYERS.above.join('|')})/`);

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DOTTED_KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)*$/;
const IMPORT_SPEC = /(?:^|[^\w.])(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s+['"]([^'"]+)['"]/gm;

function stemOf(base) {
  return base.replace(/\.d\.m?ts$/, '').replace(/\.wgsl\.ts$/, '').replace(CODE_FILE, '');
}

// Every code file name is kebab-case; dotted parts are allowed: vite.perf.config.ts,
// pbr-forward.wgsl.ts, math-ecs-test.ts.
function nameRule(file) {
  const base = path.basename(file);
  if (base.endsWith('.d.ts')) return null;
  return DOTTED_KEBAB.test(stemOf(base)) ? null : 'a file name is kebab-case (dotted parts allowed: vite.perf.config.ts)';
}

function layerFindings(file, text) {
  if (!file.startsWith(ENGINE_DIR)) return [];
  const out = [];
  for (const m of text.matchAll(IMPORT_SPEC)) {
    const spec = m[1] ?? m[2] ?? m[3];
    if (!spec?.startsWith('.')) continue;
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
    if (!APP_LAYERS.test(target)) continue;
    const line = text.slice(0, m.index).split('\n').length;
    out.push(makeFinding({
      file, line, code: 'structure(layer-boundary)', name: spec,
      message: `${ENGINE_DIR} imports '${spec}' from an app layer (${LAYERS.above.join(', ')}). Move the shared piece into the core layer, or pass it in from the app.`,
    }));
  }
  return out;
}

function folderFindings(files) {
  const dirs = new Set();
  const counts = new Map();
  for (const f of files) {
    const dir = path.posix.dirname(f);
    for (let d = dir; d !== '.'; d = path.posix.dirname(d)) dirs.add(d);
    if (f.startsWith('src/') && CODE_FILE.test(f)) counts.set(dir, (counts.get(dir) ?? 0) + 1);
  }
  const out = [];
  for (const d of dirs) {
    const seg = path.posix.basename(d);
    if (!KEBAB.test(seg)) out.push(makeFinding({ file: d, code: 'structure(folder-name)', message: `Folder '${seg}' is not kebab-case.` }));
  }
  for (const [d, n] of counts) {
    if (n <= MAX_FILES_PER_FOLDER) continue;
    out.push(makeFinding({
      file: d, code: 'structure(folder-size)', value: n,
      message: `Folder holds ${n} source files (max ${MAX_FILES_PER_FOLDER}). Group related files into a subfolder.`,
    }));
  }
  return out;
}

export function runStructure(root, files) {
  const out = folderFindings(files);
  for (const file of files) {
    if (!CODE_FILE.test(file)) continue;
    let text;
    try { text = fs.readFileSync(path.join(root, file), 'utf8'); } catch { continue; }
    const why = nameRule(file);
    if (why) out.push(makeFinding({ file, code: 'structure(file-name)', message: `File name breaks the rule: ${why}.` }));
    out.push(...layerFindings(file, text));
  }
  return out;
}
