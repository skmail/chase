// Pictures per second in the real flow: the script makes the next picture while the card draws the last one, 90 pictures from each second on.   WIDE=2560 PORT=5181 node scratch/flow.mjs -19 20 44
import { chromium } from 'playwright-core';
const wide = Number(process.env.WIDE ?? 2560);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: wide, height: Math.round((wide * 9) / 16) } });
await page.addInitScript(() => {
  const ask = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (given) { window.card = await ask.call(this, given); return window.card; };
});
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 30_000 });
for (const at of process.argv.slice(2).map(Number)) console.log(String(at).padStart(4), await page.evaluate(async (second) => {
  chase.loop.stop();
  await chase.landAt(second);
  const times = [];
  let last = Promise.resolve();
  let before = performance.now();
  for (let k = 0; k < 100; k++) {
    chase.loop.show(second + k / 60);
    const done = card.queue.onSubmittedWorkDone();
    await last;
    last = done;
    const now = performance.now();
    if (k >= 10) times.push(now - before);
    before = now;
  }
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  times.sort((a, b) => a - b);
  return `${mean.toFixed(1)} ms, ${(1000 / mean).toFixed(0)} fps, slowest of twenty ${times[Math.floor(times.length * 0.95)].toFixed(1)} ms`;
}, at));
await browser.close();
