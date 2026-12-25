#!/usr/bin/env node
/**
 * snap — a safety net for the working tree. Nothing an agent does can lose work that was snapped.
 *
 * Each snapshot records every tracked and untracked (not ignored) file into a separate git store at
 * .harness/shadow. It never touches the real .git, its index, HEAD or any file in the tree, so it is
 * safe to run beside other agents and from a sandbox that cannot write .git.
 * The shadow borrows the main object store through git alternates, so only changed files cost space.
 * (Limit: a blob that exists only as a staged, never-committed object in the main repo can be pruned
 * by a main `git gc` after two weeks; the snapshot then lacks that one file.)
 *
 *   node tools/harness/snap.mjs [label]             snapshot now (skips when nothing changed)
 *   node tools/harness/snap.mjs list [n]            newest snapshots
 *   node tools/harness/snap.mjs changed <id> [id2]  files that differ between a snapshot and now (or id2)
 *   node tools/harness/snap.mjs show <id> <path>    print a file as it was in a snapshot
 *   node tools/harness/snap.mjs restore <id> <path...>  snapshot now, then write those files back
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHADOW = path.join(ROOT, '.harness', 'shadow');
const REF = 'refs/heads/snaps';

function git(args, { input, allowFail = false } = {}) {
  const r = spawnSync('git', args, {
    cwd: ROOT, input, encoding: 'utf8', maxBuffer: 1 << 28,
    env: { ...process.env, GIT_DIR: SHADOW, GIT_WORK_TREE: ROOT, GIT_INDEX_FILE: path.join(SHADOW, 'index') },
  });
  if (r.status !== 0 && !allowFail) throw new Error(`git ${args.join(' ')}: ${r.stderr.trim()}`);
  return r.status === 0 ? r.stdout.trim() : null;
}

function init() {
  if (fs.existsSync(path.join(SHADOW, 'HEAD'))) return;
  fs.mkdirSync(SHADOW, { recursive: true });
  spawnSync('git', ['init', '-q', '--bare', SHADOW]);
  const mainGit = spawnSync('git', ['rev-parse', '--absolute-git-dir'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  fs.writeFileSync(path.join(SHADOW, 'objects', 'info', 'alternates'), path.join(mainGit, 'objects') + '\n');
  const mainExclude = path.join(mainGit, 'info', 'exclude');
  fs.mkdirSync(path.join(SHADOW, 'info'), { recursive: true });
  fs.writeFileSync(path.join(SHADOW, 'info', 'exclude'),
    '/.harness/\n' + (fs.existsSync(mainExclude) ? fs.readFileSync(mainExclude, 'utf8') : ''));
  git(['config', 'core.bare', 'false']);
  git(['config', 'gc.auto', '0']); // never prune snapshots behind the user's back
  git(['config', 'user.name', 'harness-snap']);
  git(['config', 'user.email', 'snap@localhost']);
}

/** Snapshot the tree. Returns { id, changed } or { id: null } when nothing changed. */
export function snap(label = 'snap') {
  init();
  git(['add', '-A', '--', '.']);
  const tree = git(['write-tree']);
  const parent = git(['rev-parse', '--verify', '-q', REF], { allowFail: true });
  if (parent && git(['rev-parse', `${parent}^{tree}`]) === tree) return { id: parent.slice(0, 10), changed: 0, skipped: true };
  const changed = parent ? git(['diff', '--name-only', parent, tree]).split('\n').filter(Boolean).length : -1;
  const msg = `${new Date().toISOString()} ${label}`;
  const id = git(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', msg]);
  git(['update-ref', REF, id, ...(parent ? [parent] : [])]);
  return { id: id.slice(0, 10), changed };
}

function cmdList(rest) {
  init();
  const out = git(['log', '--format=%h %s', `-${Number(rest[0]) || 20}`, REF], { allowFail: true });
  console.log(out || '(no snapshots)');
}

function cmdChanged(rest) {
  init();
  const [a, b] = rest;
  if (!a) throw new Error('usage: changed <id> [id2]');
  if (b) { console.log(git(['diff', '--stat=120', a, b]) || '(same)'); return; }
  git(['add', '-A', '--', '.']);
  console.log(git(['diff', '--cached', '--stat=120', a]) || '(same)');
}

function cmdRestore(rest) {
  const [id, ...paths] = rest;
  if (!id || !paths.length) throw new Error('usage: restore <id> <path...>');
  const before = snap(`before restore of ${paths.join(' ')} from ${id}`);
  for (const p of paths) {
    const r = spawnSync('git', ['show', `${id}:${p}`], {
      cwd: ROOT, maxBuffer: 1 << 28, env: { ...process.env, GIT_DIR: SHADOW, GIT_WORK_TREE: ROOT },
    });
    if (r.status !== 0) throw new Error(`${p} is not in snapshot ${id}`);
    fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true });
    fs.writeFileSync(path.join(ROOT, p), r.stdout);
  }
  console.log(`restored ${paths.length} file(s) from ${id}; the state before is snapshot ${before.id} (undo: restore ${before.id} …)`);
}

function cmdShow(rest) {
  init();
  const [id, p] = rest;
  process.stdout.write(git(['show', `${id}:${p}`]) + '\n');
}

const COMMANDS = { list: cmdList, changed: cmdChanged, show: cmdShow, restore: cmdRestore };

function main(argv) {
  const [cmd, ...rest] = argv;
  if (Object.hasOwn(COMMANDS, cmd)) { COMMANDS[cmd](rest); return; }
  const t0 = Date.now();
  const r = snap([cmd, ...rest].filter(Boolean).join(' ') || 'manual');
  console.log(r.skipped ? `no change since ${r.id}` : `snapshot ${r.id} (${r.changed < 0 ? 'first' : r.changed + ' files changed'}, ${Date.now() - t0} ms)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(`snap: ${e.message}`); process.exit(1); }
}
