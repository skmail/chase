// Finds agent sessions in a terminal and types a line into one. This file is the only part that knows the terminal:
// iTerm2 on macOS. For another terminal, keep the three exports and replace the bodies. Without a supported terminal
// the list is empty and the game copies the message to the clipboard instead.
import { execFile } from 'node:child_process';
import path from 'node:path';
import { AGENTS } from './agents.mjs';

const BY_COMMAND = new Map(Object.entries(AGENTS).map(([agent, a]) => [a.cmd, agent]));
const supported = process.platform === 'darwin';

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 8000, maxBuffer: 4 << 20 }, (err, out, stderr) => (err ? reject(new Error(stderr.trim() || err.message)) : resolve(out)));
  });
}

const LIST = `
if application "iTerm2" is not running then return ""
set TB to tab
tell application "iTerm2"
  set out to ""
  repeat with w in windows
    repeat with t in tabs of w
      repeat with s in sessions of t
        set out to out & (id of s) & TB & (tty of s) & TB & (is processing of s) & TB & (name of s) & linefeed
      end repeat
    end repeat
  end repeat
  return out
end tell`;

// Text and Return go in two writes: one chunk could read as a paste, with Return as a new line.
const WRITE = `
on run argv
  set sid to item 1 of argv
  set msg to item 2 of argv
  tell application "iTerm2"
    repeat with w in windows
      repeat with t in tabs of w
        repeat with s in sessions of t
          if (id of s) is sid then
            tell s to write text msg newline NO
            delay 0.25
            tell s to write text ""
            return "ok"
          end if
        end repeat
      end repeat
    end repeat
  end tell
  error "session not found"
end run`;

const OPEN = `
on run argv
  set dir to item 1 of argv
  set cmd to item 2 of argv
  tell application "iTerm2"
    if (count of windows) is 0 then
      set w to (create window with default profile)
    else
      set w to current window
      tell w to create tab with default profile
    end if
    set s to current session of w
    tell s to write text "cd " & quoted form of dir & " && " & cmd
    return id of s
  end tell
end run`;

async function folderOf(pid) {
  try {
    const out = await run('lsof', ['-a', '-p', pid, '-d', 'cwd', '-Fn']);
    return out.split('\n').find((l) => l.startsWith('n'))?.slice(1) ?? '';
  } catch { return ''; }
}

/** tty -> { agent, cwd } for each running agent. */
async function agentTtys() {
  const found = new Map();
  for (const line of (await run('ps', ['-axo', 'pid=,tty=,comm='])).split('\n')) {
    const m = /^(\d+)\s+(\S+)\s+(.+)$/.exec(line.trim());
    const agent = m && m[2] !== '??' ? BY_COMMAND.get(path.basename(m[3])) : undefined;
    if (agent) found.set(m[2], { agent, cwd: await folderOf(m[1]) });
  }
  return found;
}

/** Sessions that run an agent: this project first, then idle ones. */
export async function listSessions(root) {
  if (!supported) return [];
  const [ttys, list] = await Promise.all([agentTtys().catch(() => new Map()), run('osascript', ['-e', LIST]).catch(() => '')]);
  const out = [];
  for (const line of list.split('\n')) {
    const [id, tty, busy, ...name] = line.split('\t');
    const info = tty ? ttys.get(tty.replace(/^\/dev\//, '')) : undefined;
    if (info) out.push({ id, ...info, name: name.join(' ').trim(), busy: busy === 'true', sameProject: info.cwd === root });
  }
  return out.sort((a, b) => Number(b.sameProject) - Number(a.sameProject) || Number(a.busy) - Number(b.busy));
}

export const typeInto = (sessionId, line) => run('osascript', ['-e', WRITE, sessionId, line]);

/** Opens an interactive agent in a new tab. */
export async function openAgent(root, agent) {
  if (!supported) throw new Error(`Start ${AGENTS[agent].cmd} by hand: tools/agent-bridge/terminal.mjs has no support for this system.`);
  return (await run('osascript', ['-e', OPEN, root, AGENTS[agent].cmd])).trim();
}
