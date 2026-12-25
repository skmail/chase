// The ratchet: tools/lint/baseline.json holds, per file, every finding that existed when the rules came in.
// A file passes when its findings are dominated by its baseline: no new key, no more findings per key, and no
// measured value above the baseline's (sorted largest first). So old debt may shrink but never grow, and a new
// file has no baseline and must meet every rule. Tightening only ever lowers the baseline.
import fs from 'node:fs';
import path from 'node:path';

export const BASELINE = 'tools/lint/baseline.json';

export function loadBaseline(root) {
  const p = path.join(root, BASELINE);
  if (!fs.existsSync(p)) return { files: {} };
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

// One line per file keeps baseline diffs readable when a file's debt shrinks.
export function saveBaseline(root, baseline) {
  const names = Object.keys(baseline.files).sort();
  const lines = names.map((f) => `    ${JSON.stringify(f)}: ${JSON.stringify(baseline.files[f])}`);
  const text = `{\n  "files": {\n${lines.join(',\n')}\n  }\n}\n`;
  const p = path.join(root, BASELINE);
  fs.writeFileSync(`${p}.tmp`, text);
  fs.renameSync(`${p}.tmp`, p);
}

function groupByFileAndKey(findings) {
  const byFile = new Map();
  for (const f of findings) {
    const byKey = byFile.get(f.file) ?? new Map();
    byFile.set(f.file, byKey);
    const list = byKey.get(f.key) ?? [];
    byKey.set(f.key, list);
    list.push(f);
  }
  for (const byKey of byFile.values()) for (const list of byKey.values()) list.sort((a, b) => b.value - a.value);
  return byFile;
}

function entryOf(byKey) {
  const entry = {};
  for (const k of [...byKey.keys()].sort()) entry[k] = byKey.get(k).map((f) => f.value);
  return entry;
}

// A folder finding (name, size) belongs to the scope when a scoped file sits below that folder.
export function inScope(file, scope) {
  if (!scope) return true;
  if (scope.has(file)) return true;
  for (const s of scope) if (s.startsWith(`${file}/`)) return true;
  return false;
}

export function compare(baseline, findings, scope) {
  const violations = [];
  for (const [file, byKey] of groupByFileAndKey(findings)) {
    if (!inScope(file, scope)) continue;
    const base = baseline.files[file] ?? {};
    for (const [key, list] of byKey) {
      const allowed = base[key] ?? [];
      list.forEach((f, i) => {
        if (i >= allowed.length || f.value > allowed[i]) violations.push({ ...f, allowed: allowed[i] });
      });
    }
  }
  return violations;
}

// Lowers the baseline of every scoped file that passes; drops entries of files that no longer exist.
export function tighten(baseline, findings, violations, scope, existing) {
  const failing = new Set(violations.map((v) => v.file));
  const current = groupByFileAndKey(findings);
  const names = new Set([...Object.keys(baseline.files), ...current.keys()]);
  let changed = 0;
  for (const file of names) {
    if (!inScope(file, scope) || failing.has(file)) continue;
    const before = JSON.stringify(baseline.files[file] ?? null);
    const byKey = current.get(file);
    if (byKey && existing.has(file)) baseline.files[file] = entryOf(byKey);
    else delete baseline.files[file];
    if (JSON.stringify(baseline.files[file] ?? null) !== before) changed++;
  }
  return changed;
}

export function snapshot(findings) {
  const files = {};
  for (const [file, byKey] of groupByFileAndKey(findings)) files[file] = entryOf(byKey);
  return { files };
}
