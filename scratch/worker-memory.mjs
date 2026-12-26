// Which worker holds how many megabytes during a first visit of the production build, in the phone form: bun run build && node scratch/worker-memory.mjs
import { chromium } from 'playwright-core';
import { preview } from 'vite';
const web = await preview({ build: { outDir: process.env.OUT ?? 'dist' }, preview: { port: 5198, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launchServer({ channel: 'chromium', args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu', '--remote-debugging-port=9334'] });
const { webSocketDebuggerUrl } = await (await fetch('http://localhost:9334/json/version')).json();
const socket = new WebSocket(webSocketDebuggerUrl);
await new Promise((resolve) => { socket.onopen = resolve; });
let count = 0, made = 0;
const waiting = new Map(), workers = new Map();
const send = (method, params = {}, sessionId) => new Promise((resolve) => { waiting.set(++count, resolve); socket.send(JSON.stringify({ id: count, method, params, sessionId })); });
const PHONE = `{ const real = Object.getOwnPropertyDescriptor(GPUAdapter.prototype, 'features').get; Object.defineProperty(GPUAdapter.prototype, 'features', { get() { return new Set([...real.call(this)].filter((name) => !name.startsWith('texture-compression-bc'))); } }); }`;
socket.onmessage = ({ data }) => {
  const { id, result, error, method, params } = JSON.parse(data);
  if (id) { waiting.get(id)?.(result ?? { error }); waiting.delete(id); return; }
  if (method === 'Target.detachedFromTarget') workers.delete(params.sessionId);
  if (method !== 'Target.attachedToTarget') return;
  if (params.targetInfo.type === 'worker') workers.set(params.sessionId, `${params.targetInfo.title.split('/').pop().slice(0, 14)}#${++made}`);
  void send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, params.sessionId);
};
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId: page } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, page);
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true }, page);
await send('Page.addScriptToEvaluateOnNewDocument', { source: PHONE }, page);
await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, page);
await send('Page.navigate', { url: 'http://localhost:5198/' }, page);
const start = performance.now();
for (;;) {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const rows = await Promise.all([[page, 'page'], ...workers].map(async ([session, name]) => {
    const answer = await Promise.race([send('Runtime.getHeapUsage', {}, session), new Promise((resolve) => setTimeout(resolve, 700, {}))]);
    return [name, Math.round((answer.totalSize ?? 0) / 2 ** 20), Math.round((answer.backingStorageSize ?? 0) / 2 ** 20)];
  }));
  const seconds = ((performance.now() - start) / 1000).toFixed(0);
  console.log(seconds, rows.reduce((sum, [, a, b]) => sum + a + b, 0), rows.filter(([, a, b]) => a + b > 40 || a + b === 0).map(([name, a, b]) => `${name} ${a}+${b}`).join(', '));
  const { result } = await send('Runtime.evaluate', { expression: `!document.querySelector('#loading')` }, page);
  if (result?.value || seconds > 200) break;
}
await browser.close(); await web.close(); process.exit(0);
