// Where the workers of the workshop spend their time while they build all that comes before the start: node scratch/profile-workshop.mjs [hands,painters,packers,painting]   (SMALL=1: only small pictures)
import { chromium } from 'playwright-core';
const crew = (process.argv[2] ?? '2,1,2,1').split(',').map(Number);
const server = await chromium.launchServer({ channel: 'chromium', args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu', '--remote-debugging-port=9333'] });
const { webSocketDebuggerUrl } = await (await fetch('http://localhost:9333/json/version')).json();
const socket = new WebSocket(webSocketDebuggerUrl);
await new Promise((resolve) => { socket.onopen = resolve; });
let count = 0;
const waiting = new Map(), profiles = [], workers = new Map();
const send = (method, params = {}, sessionId) => new Promise((resolve) => { waiting.set(++count, resolve); socket.send(JSON.stringify({ id: count, method, params, sessionId })); });
socket.onmessage = async ({ data }) => {
  const { id, result, error, method, params } = JSON.parse(data);
  if (id) { waiting.get(id)?.(result ?? { error }); waiting.delete(id); return; }
  if (method !== 'Target.attachedToTarget') return;
  const { sessionId, targetInfo } = params;
  if (targetInfo.type === 'worker') {
    workers.set(sessionId, targetInfo.title);
    void send('Profiler.enable', {}, sessionId);
    void send('Profiler.setSamplingInterval', { interval: 1000 }, sessionId);
    void send('Profiler.start', {}, sessionId);
  }
  void send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sessionId);
  void send('Runtime.runIfWaitingForDebugger', {}, sessionId);
};
const { targetId } = await send('Target.createTarget', { url: 'http://localhost:5181/package.json' });
const { sessionId: page } = await send('Target.attachToTarget', { targetId, flatten: true });
await new Promise((resolve) => setTimeout(resolve, 1500));
const { result } = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => {
  const [{ CATALOGUE }, { Workshop }, { FIRST_OBJECTS, FILM_NEEDS }] = await Promise.all(['objects/catalogue', 'objects/build/workshop', 'world/needs'].map((name) => import('/src/game/' + name + '.ts')));
  const [hands, painters, packers, painting] = ${JSON.stringify(crew)};
  const start = performance.now();
  const shop = globalThis.shop = new Workshop({ hands, painters, packers, painting });
  // Its workers stay, so that their profiles can be read.
  const real = Worker.prototype.terminate; Worker.prototype.terminate = function () {};
  await Promise.all(FIRST_OBJECTS.map((id) => { const { first, sharp } = shop.make(CATALOGUE.find((one) => one.id === id), 'normal'); return ${process.env.SMALL ? 'first' : 'FILM_NEEDS.includes(id) ? sharp : first'}; }));
  return (performance.now() - start) / 1000; })()` }, page);
console.log('seconds', result?.value ?? JSON.stringify(result));
for (const [session, title] of workers) {
  const { profile } = await send('Profiler.stop', {}, session);
  if (profile) profiles.push({ title, profile });
}
const own = new Map(), files = new Map(), all = new Map();
for (const { title, profile } of profiles) {
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
  const parents = new Map(profile.nodes.flatMap((node) => (node.children ?? []).map((child) => [child, node.id])));
  let busy = 0;
  profile.samples.forEach((sample, i) => {
    const ms = profile.timeDeltas[i] / 1000;
    const node = nodes.get(sample), { functionName, url } = node.callFrame;
    if (['(idle)', '(root)'].includes(functionName)) return;
    busy += ms;
    const nameOf = (frame) => `${frame.functionName || 'arrow'} ${frame.url.split('/').slice(-2).join('/').split('?')[0]}:${frame.lineNumber + 1}`;
    own.set(nameOf(node.callFrame), (own.get(nameOf(node.callFrame)) ?? 0) + ms);
    const file = url.split('/').slice(-3).join('/').split('?')[0] || functionName;
    files.set(file, (files.get(file) ?? 0) + ms);
    const seen = new Set();
    for (let at = sample; at !== undefined; at = parents.get(at)) { const name = nameOf(nodes.get(at).callFrame); if (!seen.has(name)) { seen.add(name); all.set(name, (all.get(name) ?? 0) + ms); } }
  });
  console.log(title.split('/').pop(), 'busy', (busy / 1000).toFixed(1), 's');
}
const top = (map, many) => [...map].sort((a, b) => b[1] - a[1]).slice(0, many).map(([name, ms]) => `${(ms / 1000).toFixed(1).padStart(6)}  ${name}`).join('\n');
console.log('--- own\n' + top(own, 28)); console.log('--- files\n' + top(files, 18)); console.log('--- with all below\n' + top(all, 60));
await server.close(); process.exit(0);
