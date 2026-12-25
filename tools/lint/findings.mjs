// One finding shape for oxlint diagnostics and the structure checks, so the ratchet compares both alike.
// A finding's key names what it is about (rule + function/variable name), never its line: lines shift on every edit.
// Its value is the measured size (lines, complexity, params, depth, file count), or 0 for a plain count rule.
import { execFileSync } from 'node:child_process';
import path from 'node:path';

export const LINT_ROOTS = ['src', 'tests', 'tools'];
export const CODE_FILE = /\.(ts|mts|mjs|js)$/;

const QUOTED = /[`'"]([^`'"]+)[`'"]/;
const QUOTED_ALL = /[`'"][^`'"]*[`'"]/g;

export function makeFinding({ file, code, message, line = 0, name = '', value = 0 }) {
  return { file, code, message, line, key: name ? `${code}:${name}` : code, value };
}

function fromDiagnostic(d) {
  const name = QUOTED.exec(d.message)?.[1] ?? '';
  const value = Number(/(\d+)/.exec(d.message.replace(QUOTED_ALL, ''))?.[1] ?? 0);
  const line = d.labels?.[0]?.span?.line ?? 0;
  return makeFinding({ file: d.filename, code: d.code, message: d.message, line, name, value });
}

// Always lints the whole project: 0.3 s, and import/no-cycle is only right with the full module graph.
export function runOxlint(root) {
  const bin = path.join(root, 'node_modules', '.bin', 'oxlint');
  const args = ['-c', '.oxlintrc.json', '-f', 'json', ...LINT_ROOTS];
  let out;
  try {
    out = execFileSync(bin, args, { cwd: root, encoding: 'utf8', maxBuffer: 256 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    // oxlint exits 1 when it reports errors; that is the normal case, not a failure.
    if (!err.stdout) throw err;
    out = err.stdout;
  }
  return JSON.parse(out).diagnostics.map(fromDiagnostic);
}

// Sources of the world library (get_object writes them again). The one exception, also in .oxlintrc.json.
const isOwn = (file) => !file.startsWith('src/world-objects/');

// Tracked and untracked-but-not-ignored files: respects .gitignore without a second ignore list.
export function listProjectFiles(root) {
  const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '--', ...LINT_ROOTS], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });
  return out.split('\n').filter(Boolean).filter(isOwn);
}

export function changedFiles(root) {
  const run = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  const tracked = run(['diff', '--name-only', 'HEAD', '--', ...LINT_ROOTS]);
  const untracked = run(['ls-files', '-o', '--exclude-standard', '--', ...LINT_ROOTS]);
  return [...new Set([...tracked, ...untracked])].filter(isOwn);
}

export function repoRoot(from = process.cwd()) {
  return execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: from, encoding: 'utf8' }).trim();
}
