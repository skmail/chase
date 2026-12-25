#!/usr/bin/env node
// MCP server `game`: lets Claude Code (.mcp.json), Antigravity (.agents/plugins/) and Codex (.codex/config.toml) reach the
// running game. MCP over stdio, one JSON message per line, no dependencies. Each tool becomes one push to server.mjs.
// The bridge writes its address to .harness/agent-bridge/server.json; GAME_URL replaces it.
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PREFIX, SERVER_FILE } from './server.mjs';

// `localhost` has two addresses and the dev server listens on one. Node leaves the right one after 250 ms, which a busy start can take.
setDefaultAutoSelectFamilyAttemptTimeout(5000);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const VEC3 = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 3 };

const TOOLS = [
  {
    name: 'game_screenshot',
    description: 'Picture of what the running game shows now.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'game_debug_info',
    description: 'Live debug report of the running game: camera, what is at the centre of the view, frame times, recent errors.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'game_focus',
    description: 'Move the camera of the running game to a named object, or to look at a point.',
    inputSchema: { type: 'object', properties: { object: { type: 'string' }, look_at: VEC3, position: VEC3 } },
  },
  {
    name: 'game_notify',
    description: 'Show a short message to the user inside the running game.',
    inputSchema: { type: 'object', properties: { title: { type: 'string' }, message: { type: 'string' } }, required: ['title'] },
  },
  {
    name: 'game_show_variant',
    description:
      'Show an alternative live in the running game, without a reload. Write the variant file first (see tools/agent-bridge/README.md). ' +
      'Variants of one set replace each other. The user can switch between them and press Keep, which sends you a message. ' +
      'Call it again after you change the file. With show_now: true it is applied at once and errors come back to you.',
    inputSchema: {
      type: 'object',
      properties: {
        set: { type: 'string', description: 'Group of alternatives, such as "lighting" or "jump-feel".' },
        module: { type: 'string', description: 'Path of the variant file inside the project.' },
        label: { type: 'string', description: 'Short name that the user sees.' },
        message: { type: 'string' },
        show_now: { type: 'boolean', description: 'Default false: the user gets a button.' },
      },
      required: ['set', 'module'],
    },
  },
  {
    name: 'game_clear_variants',
    description: 'Remove one set of variants, or all sets, and restore the original.',
    inputSchema: { type: 'object', properties: { set: { type: 'string' } } },
  },
];

function insideProject(file) {
  const rel = path.relative(ROOT, path.resolve(ROOT, String(file ?? '').replace(/^\/+/, ''))).split(path.sep).join('/');
  if (!rel || rel.startsWith('..')) throw new Error('module must be a file inside the project');
  if (!fs.existsSync(path.join(ROOT, rel))) throw new Error(`No file ${rel}`);
  return rel;
}

/** Tool name -> the message that the game gets. */
const PUSHES = {
  game_screenshot: () => ({ type: 'screenshot', timeoutMs: 30000 }),
  game_debug_info: () => ({ type: 'debug_info' }),
  game_focus: (a) => ({ type: 'focus', object: a.object, lookAt: a.look_at, position: a.position }),
  game_notify: (a) => ({ type: 'notify', title: a.title, message: a.message }),
  game_show_variant: (a) => ({ type: 'variant', set: a.set, module: insideProject(a.module), label: a.label, message: a.message, showNow: a.show_now === true }),
  game_clear_variants: (a) => ({ type: 'clear', set: a.set }),
};

function address() {
  if (process.env.GAME_URL) return process.env.GAME_URL.replace(/\/$/, '');
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, SERVER_FILE), 'utf8')).url;
  } catch {
    throw new Error('The bridge does not run. Ask the user to start the development build of the game.');
  }
}

async function callTool(name, args) {
  const url = `${address()}${PREFIX}/push`;
  const body = JSON.stringify(PUSHES[name](args ?? {}));
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Agent-Bridge': '1' }, body });
  } catch (err) {
    throw new Error(`The bridge at ${url} does not answer (${err.message}). Ask the user to start the development build of the game.`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) throw new Error(data.error ?? `HTTP ${res.status}`);
  const content = [{ type: 'text', text: String(data.result ?? 'Done.') }];
  const image = /^data:([^;]+);base64,(.+)$/.exec(data.image ?? '');
  if (image) content.unshift({ type: 'image', mimeType: image[1], data: image[2] });
  return { content };
}

const METHODS = {
  initialize: (params) => ({
    protocolVersion: params?.protocolVersion ?? '2025-06-18',
    capabilities: { tools: {} },
    serverInfo: { name: 'game', version: '1.0.0' },
    instructions: 'Look at the running game, ask it for debug data, move its camera, and show the user live alternatives.',
  }),
  ping: () => ({}),
  'tools/list': () => ({ tools: TOOLS }),
  'tools/call': async (params) => {
    if (!Object.hasOwn(PUSHES, params?.name)) throw Object.assign(new Error(`Unknown tool ${params?.name}`), { code: -32602 });
    // A failed tool is a result with the error text, so that the agent can act on it.
    try { return await callTool(params.name, params.arguments); } catch (err) { return { content: [{ type: 'text', text: err.message }], isError: true }; }
  },
};

const write = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);

async function handle(line) {
  let msg;
  try { msg = JSON.parse(line); } catch { return write({ id: null, error: { code: -32700, message: 'Parse error' } }); }
  if (msg.id === undefined) return undefined;
  if (!Object.hasOwn(METHODS, msg.method)) return write({ id: msg.id, error: { code: -32601, message: `Method not found: ${msg.method}` } });
  try {
    return write({ id: msg.id, result: await METHODS[msg.method](msg.params) });
  } catch (err) {
    return write({ id: msg.id, error: { code: err.code ?? -32603, message: err.message } });
  }
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  const lines = (buffer + chunk).split('\n');
  buffer = lines.pop() ?? '';
  for (const line of lines) if (line.trim()) void handle(line);
});
