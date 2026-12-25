// One lint pass: oxlint + structure checks over the whole project, then the ratchet over the files in scope.
import path from 'node:path';
import { listProjectFiles, runOxlint } from './findings.mjs';
import { runStructure } from './structure.mjs';
import { compare, loadBaseline, saveBaseline, snapshot, tighten } from './ratchet.mjs';

const MAX_REPORT_LINES = 40;

const HINTS = {
  'eslint(max-lines)': 'split the file by responsibility into sibling modules (a subfolder once there are several).',
  'eslint(max-lines-per-function)': 'extract named helpers; each does one step.',
  'eslint(complexity)': 'early returns, a lookup table, or extracted helpers per branch.',
  'eslint(max-depth)': 'invert conditions into early returns/continues, or extract the inner loop.',
  'eslint(max-params)': 'pass one options object; on a hot path, a reused scratch struct, not a per-call literal.',
  'structure(folder-size)': 'group related files into a subfolder.',
  'structure(layer-boundary)': 'move the shared piece into the core layer, or inject it from the app layer.',
  'structure(file-name)': 'rename the file (and its imports) to the rule.',
};

function withAncestors(files) {
  const out = new Set(files);
  for (const f of files) for (let d = path.posix.dirname(f); d !== '.'; d = path.posix.dirname(d)) out.add(d);
  return out;
}

export function collect(root) {
  const files = listProjectFiles(root);
  return { files, findings: [...runOxlint(root), ...runStructure(root, files)] };
}

export function check(root, scopeList, { tighten: doTighten = false } = {}) {
  const { files, findings } = collect(root);
  const baseline = loadBaseline(root);
  const scope = scopeList ? new Set(scopeList.map((f) => path.relative(root, path.resolve(root, f)).split(path.sep).join('/'))) : null;
  const violations = compare(baseline, findings, scope);
  let tightened = 0;
  if (doTighten) {
    tightened = tighten(baseline, findings, violations, scope, withAncestors(files));
    if (tightened) saveBaseline(root, baseline);
  }
  return { violations, tightened };
}

export function initBaseline(root) {
  const { findings } = collect(root);
  saveBaseline(root, snapshot(findings));
  return findings.length;
}

export function formatReport(violations) {
  const byFile = new Map();
  for (const v of violations) byFile.set(v.file, [...(byFile.get(v.file) ?? []), v]);
  const lines = [];
  for (const [file, list] of byFile) {
    lines.push(file);
    for (const v of list.sort((a, b) => a.line - b.line)) {
      const was = v.allowed === undefined ? '' : ` (baseline ${v.allowed})`;
      lines.push(`  ${v.line ? `L${v.line} ` : ''}${v.code} ${v.message}${was}`);
    }
  }
  const shown = lines.length > MAX_REPORT_LINES ? [...lines.slice(0, MAX_REPORT_LINES), `  ... ${lines.length - MAX_REPORT_LINES} more lines`] : lines;
  const codes = [...new Set(violations.map((v) => v.code))].filter((c) => HINTS[c]);
  const hints = codes.map((c) => `  ${c}: ${HINTS[c]}`);
  return [
    `Lint: ${violations.length} violation(s). Rules: .agents/rules/lint.md`,
    ...shown,
    ...(hints.length ? ['How to fix:', ...hints] : []),
    'Fix the code. Never edit tools/lint/baseline.json or re-run --init to pass; if a rule is wrong for this case, tell the user.',
  ].join('\n');
}

// The worklist for a project-wide cleanup: one line per file, most findings first, file length shown when over budget.
export function formatSummary(violations) {
  const byFile = new Map();
  for (const v of violations) byFile.set(v.file, [...(byFile.get(v.file) ?? []), v]);
  const rows = [...byFile].sort((a, b) => b[1].length - a[1].length).map(([file, list]) => {
    const counts = new Map();
    for (const v of list) counts.set(v.code ?? 'parse-error', (counts.get(v.code) ?? 0) + 1);
    const lines = list.find((v) => v.code === 'eslint(max-lines)');
    const codes = [...counts].map(([c, n]) => `${c.replace(/^[\w-]+\(|\)$/g, '')} ${n}`).join(', ');
    return `${String(list.length).padStart(4)}  ${file}${lines ? ` (${lines.value} lines)` : ''}  ${codes}`;
  });
  return [`Lint: ${violations.length} violation(s) in ${byFile.size} file(s). Rules: .agents/rules/lint.md`, ...rows].join('\n');
}
