// Where the time of a film picture goes at 4K, in ms: node scratch/film-cost.mjs <second> <pictures>
import { chromium } from 'playwright-core';
const [at, many] = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 3840, height: 2160 } });
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 600_000 });
console.log(await page.evaluate(async ({ at, many }) => {
  chase.loop.stop();
  const sums = { 'land and script': 0, 'graphics card': 0, 'packing as JPEG': 0 };
  const canvas = document.querySelector('#game');
  for (let k = -10; k < many; k++) {
    const t = [performance.now()];
    await chase.landAt(at + k / 120); chase.loop.show(at + k / 120); t.push(performance.now());
    await chase.device.queue.onSubmittedWorkDone(); t.push(performance.now());
    chase.loop.show(at + k / 120); await 0; const drawn = performance.now(); const text = canvas.toDataURL('image/jpeg', 0.97); t.push(performance.now());
    if (k >= 0) { sums['land and script'] += t[1] - t[0]; sums['graphics card'] += t[2] - t[1]; sums['packing as JPEG'] += t[3] - drawn; }
  }
  // Packing waits for its own picture first, so that one is taken off.
  const out = Object.fromEntries(Object.entries(sums).map(([name, sum]) => [name, Math.round(sum / many)]));
  out['packing as JPEG'] -= out['graphics card'];
  return out;
}, { at, many }));
await browser.close();
