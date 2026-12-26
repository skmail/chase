// Who asks for the functions of the land, by time on the script thread: node scratch/calls.mjs <second>
import { chromium } from 'playwright-core';
const [at] = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.goto('http://localhost:5181/');
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 30_000 });
const client = await page.context().newCDPSession(page);
const show = (n) => page.evaluate(async ([at, n]) => {
  chase.loop.stop();
  await chase.landAt(at);
  for (let k = 0; k < n; k++) { chase.loop.show(at + k / 60); if (k % 20 === 0) await new Promise(requestAnimationFrame); }
}, [at, n]);
await show(200);
await client.send('Profiler.enable');
await client.send('Profiler.setSamplingInterval', { interval: 100 });
await client.send('Profiler.start');
await show(600);
const { profile } = await client.send('Profiler.stop');
const nodes = new Map(profile.nodes.map((node) => [node.id, { ...node, self: 0, total: 0 }]));
profile.samples.forEach((id, i) => { nodes.get(id).self += profile.timeDeltas[i] / 1000; });
const sum = (node) => { node.total = node.self + (node.children ?? []).reduce((all, id) => all + sum(nodes.get(id)), 0); return node.total; };
const root = nodes.get(profile.nodes[0].id);
sum(root);
const print = (node, depth) => {
  if (node.total / 600 < 0.02) return;
  if (depth >= 0) console.log(`${(node.total / 600).toFixed(3).padStart(7)} ms ${' '.repeat(depth * 2)}${node.callFrame.functionName} ${node.callFrame.url.split('/').pop().split('?')[0]}:${node.callFrame.lineNumber + 1}`);
  (node.children ?? []).map((id) => nodes.get(id)).sort((a, b) => b.total - a.total).forEach((one) => print(one, depth + 1));
};
print(root, -1);
await browser.close();
