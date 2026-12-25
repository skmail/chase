#!/usr/bin/env node
// Usage:
//   node tools/lint/lint.mjs                 lint files changed vs HEAD (tracked + untracked)
//   node tools/lint/lint.mjs <files...>      lint these files
//   node tools/lint/lint.mjs --all           lint the whole project
//   add --summary for one line per file (the worklist of a project-wide cleanup)
//   add --tighten to lower the baseline of the files that pass (never raises it)
//   --init [--force]                         write the baseline from the current tree: user approval only
import { changedFiles, repoRoot } from './findings.mjs';
import { check, formatReport, formatSummary, initBaseline } from './check.mjs';
import { loadBaseline } from './ratchet.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const root = repoRoot();

if (flag('--init')) {
  if (Object.keys(loadBaseline(root).files).length && !flag('--force')) {
    console.error('A baseline exists. Re-initialising legalises every current violation: only with the user\'s approval, then pass --force.');
    process.exit(2);
  }
  console.log(`Baseline written: ${initBaseline(root)} findings recorded.`);
  process.exit(0);
}

const fileArgs = args.filter((a) => !a.startsWith('--'));
const scope = flag('--all') ? null : fileArgs.length ? fileArgs : changedFiles(root);
if (scope && scope.length === 0) {
  console.log('Lint: no changed files.');
  process.exit(0);
}

const { violations, tightened } = check(root, scope, { tighten: flag('--tighten') });
if (tightened) console.log(`Baseline tightened for ${tightened} file(s).`);
if (violations.length) {
  console.error(flag('--summary') ? formatSummary(violations) : formatReport(violations));
  process.exit(1);
}
console.log(`Lint: clean (${scope ? `${scope.length} file(s)` : 'whole project'}).`);
