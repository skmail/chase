// Which functions make new memory while the game runs: node scratch/memory.mjs <second> [pictures]
import { chromium } from 'playwright-core';
const [at, count = 300] = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 30_000 });
const client = await page.context().newCDPSession(page);
const show = (n) => page.evaluate(async ([at, n]) => {
  chase.loop.stop();
  await chase.landAt(at);
  for (let k = 0; k < n; k++) { chase.loop.show(at + k / 60); await new Promise(requestAnimationFrame); }
}, [at, n]);
await show(60);
await client.send('HeapProfiler.startSampling', { samplingInterval: 2048, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
await show(count);
const { profile } = await client.send('HeapProfiler.stopSampling');
const sums = new Map();
const walk = ({ callFrame: { functionName, url, lineNumber }, selfSize, children }) => {
  const name = `${functionName || '(no name)'} ${url.split('/').pop().split('?')[0]}:${lineNumber + 1}`;
  sums.set(name, (sums.get(name) ?? 0) + selfSize);
  children.forEach(walk);
};
walk(profile.head);
const list = [...sums].sort((a, b) => b[1] - a[1]);
console.log(`${(list.reduce((sum, [, size]) => sum + size, 0) / count / 1024).toFixed(1)} KB for each picture`);
for (const [name, size] of list.slice(0, 22)) console.log(`${(size / count / 1024).toFixed(2).padStart(8)} KB  ${name}`);
await browser.close();
