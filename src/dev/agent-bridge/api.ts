import type { Push, Session } from './types.ts';

const BASE = '/__agent';
const HEADERS = { 'Content-Type': 'application/json', 'X-Agent-Bridge': '1' };
const RECONNECT_MS = 2000;

/** Where the panel stores the session that the user chose last. */
export const SESSION_KEY = 'agentBridge.session';

export interface Outgoing {
  message: string;
  sessionId?: string;
  skill?: string;
  screenshot?: string;
  debug?: string;
  visualTests?: boolean;
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const init = body === undefined ? { headers: HEADERS } : { method: 'POST', headers: HEADERS, body: JSON.stringify(body) };
  const res = await fetch(`${BASE}${path}`, init);
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? res.statusText);
  return data;
}

export const listSessions = async () => (await call<{ sessions: Session[] }>('/sessions')).sessions;
export const listSkills = async (session: string) => (await call<{ skills: { name: string; description: string }[] }>(`/skills?session=${encodeURIComponent(session)}`)).skills;
export const openSession = (agent: string) => call('/new', { agent });
export const reply = (body: unknown) => call('/reply', body);

/** Types the message into the agent's session. Without a session it goes to the clipboard. */
export async function sendMessage(out: Outgoing): Promise<string> {
  const { line, typed } = await call<{ line: string; typed: boolean }>('/send', out);
  if (typed) return 'Sent.';
  await navigator.clipboard.writeText(line);
  return 'No agent session of this project is open. The message is on the clipboard.';
}

/** The last session that was used, if it is idle; else the first idle one of this project; else the first one. */
export function pickSession(sessions: readonly Session[], preferred: string | null): Session | undefined {
  const free = sessions.filter((s) => !s.busy);
  const here = free.filter((s) => s.sameProject);
  const pool = here.length ? here : free.length ? free : sessions;
  return pool.find((s) => s.id === preferred) ?? pool[0];
}

/** For an order that changes files: only a session of this project, the one that the user chose last if it is idle. */
export const pickOwnSession = (sessions: readonly Session[], preferred: string | null) => pickSession(sessions.filter((s) => s.sameProject), preferred);

async function readLines(res: Response, onLine: (line: string) => void): Promise<void> {
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    const lines = (rest + value).split('\n');
    rest = lines.pop() ?? '';
    for (const line of lines) if (line) onLine(line);
  }
}

/** Listens for messages of the agents until the returned function is called. */
export function listen(onPush: (push: Push) => void): () => void {
  const stop = new AbortController();
  const run = async () => {
    while (!stop.signal.aborted) {
      try {
        await readLines(await fetch(`${BASE}/events`, { headers: HEADERS, signal: stop.signal }), (line) => onPush(JSON.parse(line) as Push));
      } catch { /* the dev server restarted */ }
      if (!stop.signal.aborted) await new Promise((next) => setTimeout(next, RECONNECT_MS));
    }
  };
  void run();
  return () => stop.abort();
}
