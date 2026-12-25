// The coding agents that the bridge knows: command (also the process name), skill folders, and how each one starts a skill.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const AGENTS = {
  claude: { cmd: 'claude', label: 'Claude', project: ['.claude/skills'], user: ['.claude/skills'], sigil: '/' },
  antigravity: { cmd: 'agy', label: 'Antigravity', project: ['.agents/skills'], user: ['.agents/skills'], sigil: '/' },
  codex: { cmd: 'codex', label: 'Codex', project: ['.agents/skills'], user: ['.codex/skills', '.agents/skills'], sigil: '$' },
};

const SKILL_NAME = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,63}$/;

function description(text) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
  const line = /^description:\s*(.*)$/m.exec(front)?.[1] ?? '';
  return oneLine(line.replace(/^["']|["']$/g, '')).slice(0, 240);
}

function skillsIn(dir) {
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return []; }
  const out = [];
  for (const name of names) {
    if (!SKILL_NAME.test(name)) continue;
    try { out.push({ name, description: description(fs.readFileSync(path.join(dir, name, 'SKILL.md'), 'utf8')) }); } catch { /* not a skill folder */ }
  }
  return out;
}

/** Skills that `agent` can run in `cwd`. A project skill hides a home skill of the same name. */
export function listSkills(agent, cwd, home = os.homedir()) {
  if (!Object.hasOwn(AGENTS, agent)) return [];
  const spec = AGENTS[agent];
  const found = new Map();
  const add = (base, dirs, scope) => {
    if (!base) return;
    for (const dir of dirs) for (const s of skillsIn(path.join(base, dir))) if (!found.has(s.name)) found.set(s.name, { ...s, scope });
  };
  add(cwd, spec.project, 'project');
  add(home, spec.user, 'user');
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** One line without control characters: a newline would submit half a message at the agent's prompt. */
export function oneLine(text) {
  let out = '';
  for (const ch of String(text ?? '').replace(/\r\n?|\n/g, ' / ')) {
    const code = ch.codePointAt(0);
    out += code < 0x20 || (code >= 0x7f && code < 0xa0) ? ' ' : ch;
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** The line that the agent gets. A skill goes first, with the message as its input. */
export function composeLine(agent, skill, message, refs) {
  const body = `[from game]${message ? ` ${message}` : ''}${refs.length ? ` [${refs.join(', ')}]` : ''}`;
  return skill ? `${AGENTS[agent]?.sigil ?? '/'}${skill} ${body}` : body;
}
