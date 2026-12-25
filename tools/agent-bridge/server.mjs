#!/usr/bin/env node
// Game bridge, development only. It connects the running game with the coding agents, in both directions:
//   agent -> game   an MCP tool (mcp.mjs) posts to /push, the game gets it from /events and answers at /reply
//   game -> agent   the game posts a message to /send; it is typed into the agent's terminal session
// Plain HTTP and JSON, so a game in any language can join. Protocol: README.md.
//
//   node tools/agent-bridge/server.mjs    its own server, for a game without a web dev server
//   vite-plugin.mjs                       the same handler inside Vite, for a browser game
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENTS, composeLine, listSkills, oneLine } from './agents.mjs';
import { listSessions, openAgent, typeInto } from './terminal.mjs';

export const PREFIX = '/__agent';
export const SERVER_FILE = '.harness/agent-bridge/server.json';
const OUT_DIR = '.harness/agent-bridge/messages';
const MAX_BODY = 40 << 20;
const LOCAL_PEER = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const IMAGE = /^data:image\/(jpeg|png);base64,/;

/**
 * This handler types into a terminal, so only a program on this computer may use it. The host name is checked too:
 * without that, a web page whose name resolves to 127.0.0.1 would count as same-origin.
 */
export function isTrusted(req) {
  if (!LOCAL_PEER.has(req.socket.remoteAddress ?? '')) return false;
  if (req.headers['x-agent-bridge'] !== '1') return false;
  if (!LOCAL_HOST.test(req.headers.host ?? '')) return false;
  const { origin } = req.headers;
  if (origin && origin.replace(/^https?:\/\//, '') !== req.headers.host) return false;
  const site = req.headers['sec-fetch-site'];
  return !site || site === 'same-origin' || site === 'none';
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('body too large')); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (err) { reject(err); } });
    req.on('error', reject);
  });
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

/** The game keeps this request open and reads one JSON message per line. An empty line is a sign of life. */
function openEvents(req, res, ctx) {
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' });
  res.write('\n');
  ctx.games.add(res);
  const beat = setInterval(() => res.write('\n'), 15000);
  res.on('close', () => { clearInterval(beat); ctx.games.delete(res); });
}

async function push(req, res, ctx) {
  const body = await readJson(req);
  if (!body.type) return send(res, 400, { error: 'missing type' });
  if (ctx.games.size === 0) return send(res, 409, { error: 'No game is connected. Ask the user to open the game in its development build.' });
  const id = String(ctx.ids.next++);
  const timeoutMs = Math.min(Math.max(Number(body.timeoutMs) || 20000, 1000), 120000);
  const answer = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ ok: false, error: `No answer from the game in ${timeoutMs / 1000} s. Is it hidden or still loading?` }), timeoutMs);
    ctx.waiting.set(id, (reply) => { clearTimeout(timer); resolve(reply); });
    for (const game of ctx.games) game.write(`${JSON.stringify({ ...body, id })}\n`);
  });
  ctx.waiting.delete(id);
  return send(res, 200, answer);
}

async function reply(req, res, ctx) {
  const body = await readJson(req);
  ctx.waiting.get(String(body.id))?.(body);
  return send(res, 200, { ok: true });
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').replace('Z', '');
}

/** Writes the picture and the debug report to files. The line in the terminal only names them. */
function saveAttachments(body, root, relative) {
  const refs = [];
  const base = path.join(root, OUT_DIR, stamp());
  const name = (file) => (relative ? path.relative(root, file) : file);
  fs.mkdirSync(path.dirname(base), { recursive: true });
  const kind = IMAGE.exec(body.screenshot ?? '');
  if (kind) {
    const file = `${base}.${kind[1] === 'png' ? 'png' : 'jpg'}`;
    fs.writeFileSync(file, Buffer.from(body.screenshot.slice(kind[0].length), 'base64'));
    refs.push(`screenshot: ${name(file)}`);
  }
  if (body.debug) {
    fs.writeFileSync(`${base}.md`, `# Message from the game\n\n${body.message ?? ''}\n\n## Debug\n\n\`\`\`\n${body.debug}\n\`\`\`\n`);
    refs.push(`debug: ${name(`${base}.md`)}`);
  }
  if (body.visualTests === false) refs.push('NO visual tests: take no screenshots, the user checks in the game');
  return refs;
}

async function sendToAgent(req, res, { root }) {
  const body = await readJson(req);
  const message = oneLine(body.message);
  const skill = body.skill ? String(body.skill) : '';
  if (!skill && !/[^\s/]/.test(message)) return send(res, 400, { error: 'empty message' });
  // Without a session the caller gets the line and puts it on the clipboard.
  const target = body.sessionId ? (await listSessions(root)).find((s) => s.id === body.sessionId) : null;
  if (body.sessionId && !target) return send(res, 404, { error: 'This session is gone. Choose another one.' });
  // Only a skill that this agent has: anything else would run as an arbitrary slash command.
  if (skill && !(target && listSkills(target.agent, target.cwd).some((s) => s.name === skill))) return send(res, 400, { error: `The session has no skill "${skill}".` });
  const line = composeLine(target?.agent, skill, message, saveAttachments(body, root, !target || target.sameProject));
  if (target && !body.dryRun) await typeInto(target.id, line);
  return send(res, 200, { ok: true, line, typed: Boolean(target && !body.dryRun) });
}

async function skills(_req, res, { root, url }) {
  const target = (await listSessions(root)).find((s) => s.id === url.searchParams.get('session'));
  return send(res, 200, { skills: target ? listSkills(target.agent, target.cwd) : [] });
}

async function newSession(req, res, { root }) {
  const { agent } = await readJson(req);
  if (!Object.hasOwn(AGENTS, String(agent))) return send(res, 400, { error: `agent must be one of ${Object.keys(AGENTS).join(', ')}` });
  return send(res, 200, { ok: true, id: await openAgent(root, agent) });
}

const ROUTES = {
  'GET /events': openEvents,
  'POST /push': push,
  'POST /reply': reply,
  'GET /sessions': async (_req, res, { root }) => send(res, 200, { sessions: await listSessions(root) }),
  'GET /skills': skills,
  'POST /new': newSession,
  'POST /send': sendToAgent,
};

/** A handler for Node's http server, or for any server that takes (req, res). It expects the path without PREFIX. */
export function createBridge(root) {
  const shared = { root, games: new Set(), waiting: new Map(), ids: { next: 1 } };
  return async (req, res) => {
    if (!isTrusted(req)) return send(res, 403, { error: 'forbidden' });
    // Not `new URL`: it throws for a path such as `//`, and an error here would end the dev server.
    const url = URL.parse(req.url ?? '/', 'http://localhost');
    if (!url) return send(res, 400, { error: 'bad path' });
    const route = `${req.method} ${url.pathname}`;
    if (!Object.hasOwn(ROUTES, route)) return send(res, 404, { error: 'not found' });
    try {
      return await ROUTES[route](req, res, { ...shared, url });
    } catch (err) {
      return send(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  };
}

function isRunning(pid) {
  try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; }
}

/** Tells mcp.mjs and native games where the bridge is. The first live server of the project keeps the file. */
export function announce(root, port) {
  const file = path.join(root, SERVER_FILE);
  try {
    const { pid } = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (pid !== process.pid && isRunning(pid)) return;
  } catch { /* no server yet */ }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ url: `http://localhost:${port}`, pid: process.pid }));
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const handle = createBridge(root);
  const server = http.createServer((req, res) => {
    if (!req.url?.startsWith(`${PREFIX}/`)) return send(res, 404, { error: 'not found' });
    req.url = req.url.slice(PREFIX.length);
    return handle(req, res);
  });
  server.listen(Number(process.env.BRIDGE_PORT) || 0, 'localhost', () => {
    const { port } = server.address();
    announce(root, port);
    console.log(`Game bridge: http://localhost:${port}${PREFIX}`);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) main();
