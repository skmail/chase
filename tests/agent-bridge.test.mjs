import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { composeLine, listSkills, oneLine } from '../tools/agent-bridge/agents.mjs';
import { createBridge, PREFIX } from '../tools/agent-bridge/server.mjs';

const HEADERS = { 'Content-Type': 'application/json', 'X-Agent-Bridge': '1' };

async function start(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-'));
  const handle = createBridge(root);
  const server = http.createServer((req, res) => { req.url = req.url.slice(PREFIX.length); return handle(req, res); });
  await new Promise((next) => server.listen(0, '127.0.0.1', next));
  t.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(root, { recursive: true, force: true }); });
  return { root, port: server.address().port, url: `http://127.0.0.1:${server.address().port}` };
}

const post = (url, route, body) => fetch(`${url}${PREFIX}${route}`, { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });

/** A small game: answers each message with `answer(message)`. */
async function joinAsGame(url, answer) {
  const res = await fetch(`${url}${PREFIX}/events`, { headers: HEADERS });
  void (async () => {
    let rest = '';
    for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
      const lines = (rest + chunk).split('\n');
      rest = lines.pop();
      for (const line of lines) if (line) { const msg = JSON.parse(line); await post(url, '/reply', { id: msg.id, ...answer(msg) }); }
    }
  })().catch(() => {});
}

function statusWith(port, headers, route = '/skills') {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: `${PREFIX}${route}`, headers }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject);
  });
}

function askMcp(url, messages) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['tools/agent-bridge/mcp.mjs'], { env: { ...process.env, GAME_URL: url }, stdio: ['pipe', 'pipe', 'inherit'] });
    const answers = [];
    let rest = '';
    child.on('error', reject);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      const lines = (rest + chunk).split('\n');
      rest = lines.pop();
      answers.push(...lines.map((l) => JSON.parse(l)));
      if (answers.length === messages.length) { child.kill(); resolve(new Map(answers.map((a) => [a.id, a]))); }
    });
    for (const m of messages) child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
  });
}

test('an MCP tool call reaches the game and brings back its picture', async (t) => {
  const { url } = await start(t);
  await joinAsGame(url, (m) => (m.type === 'screenshot' ? { ok: true, result: 'seen', image: 'data:image/png;base64,AAAA' } : { ok: false, error: `no ${m.type}` }));
  const got = await askMcp(url, [
    { id: 1, method: 'initialize', params: {} },
    { id: 2, method: 'tools/list' },
    { id: 3, method: 'tools/call', params: { name: 'game_screenshot' } },
    { id: 4, method: 'tools/call', params: { name: 'game_debug_info' } },
    { id: 5, method: 'tools/call', params: { name: 'game_show_variant', arguments: { set: 'a', module: '../outside.ts' } } },
  ]);
  assert.equal(got.get(1).result.serverInfo.name, 'game');
  assert.equal(got.get(2).result.tools.length, 6);
  assert.deepEqual(got.get(3).result.content, [{ type: 'image', mimeType: 'image/png', data: 'AAAA' }, { type: 'text', text: 'seen' }]);
  assert.equal(got.get(4).result.isError, true);
  assert.match(got.get(5).result.content[0].text, /inside the project/);
});

test('without a game the agent gets a clear error', async (t) => {
  const { url } = await start(t);
  const res = await post(url, '/push', { type: 'screenshot' });
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /No game is connected/);
});

test('without a session the message comes back as one line, with its files saved', async (t) => {
  const { url, root } = await start(t);
  const { line, typed } = await (await post(url, '/send', { message: 'too\ndark', debug: 'scene: a', screenshot: 'data:image/jpeg;base64,AAAA' })).json();
  assert.equal(typed, false);
  assert.match(line, /^\[from game\] too \/ dark \[screenshot: .+\.jpg, debug: .+\.md\]$/);
  assert.equal(fs.readFileSync(path.join(root, /debug: (.+\.md)/.exec(line)[1]), 'utf8').includes('scene: a'), true);
  assert.equal((await post(url, '/send', { message: ' \n ' })).status, 400);
});

test('only local programs with the header and a local host name get in', async (t) => {
  const { port } = await start(t);
  const ok = { 'X-Agent-Bridge': '1' };
  assert.equal(await statusWith(port, ok), 200);
  assert.equal(await statusWith(port, {}), 403);
  assert.equal(await statusWith(port, { ...ok, Host: `evil.example:${port}`, Origin: `http://evil.example:${port}` }), 403);
  assert.equal(await statusWith(port, { ...ok, Origin: 'http://evil.example' }), 403);
  assert.equal(await statusWith(port, { ...ok, 'Sec-Fetch-Site': 'cross-site' }), 403);
});

test('a path that is not a URL gets an answer and does not stop the server', async (t) => {
  const { port } = await start(t);
  const ok = { 'X-Agent-Bridge': '1' };
  assert.equal(await statusWith(port, {}, '//'), 403);
  assert.equal(await statusWith(port, ok, '//'), 400);
  assert.equal(await statusWith(port, ok), 200);
});

test('skills come from the folders of the agent, and a project skill hides a home skill', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-skills-'));
  const add = (dir, text) => { fs.mkdirSync(path.join(root, dir), { recursive: true }); if (text) fs.writeFileSync(path.join(root, dir, 'SKILL.md'), `---\ndescription: ${text}\n---\n`); };
  add('project/.claude/skills/build-map', 'project copy');
  add('home/.claude/skills/build-map', 'home copy');
  add('home/.claude/skills/empty', '');
  add('home/.codex/skills/paint', 'Paint');
  const names = (agent) => listSkills(agent, path.join(root, 'project'), path.join(root, 'home')).map((s) => `${s.name}: ${s.description}`);
  assert.deepEqual(names('claude'), ['build-map: project copy']);
  assert.deepEqual(names('codex'), ['paint: Paint']);
  assert.deepEqual(names('other'), []);
  fs.rmSync(root, { recursive: true, force: true });
});

test('a message is one line, and a skill goes first in the way of its agent', () => {
  assert.equal(oneLine('  a\r\nb\x07\tc '), 'a / b c');
  assert.equal(composeLine('claude', 'paint', 'the wall', ['scene: x']), '/paint [from game] the wall [scene: x]');
  assert.equal(composeLine('codex', 'paint', '', []), '$paint [from game]');
});
