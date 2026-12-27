// Pictures in which the light or a thing jumps: node scratch/jumps.mjs <from..to>...   in seconds of the watcher. Each picture is compared with the one before, 1/120 second earlier.
// A picture that changes much more than its neighbours is listed, with how much brighter it is..
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (error) => console.error(error.message));
await page.routeWebSocket(/.*/, () => {});
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 600_000 });
const rows = [];
for (const [from, to] of process.argv.slice(2).map((piece) => piece.split('..').map(Number))) {
  for (let start = from; start < to; start += 1) {
    rows.push(...await page.evaluate(async ({ start, end, warm }) => {
      chase.loop.stop();
      const small = new OffscreenCanvas(160, 90).getContext('2d', { willReadFrequently: true });
      const out = [];
      let last = null;
      for (let k = warm; k <= Math.round((end - start) * 120); k++) {
        const at = start + k / 120;
        await chase.landAt(at);
        chase.loop.show(at);
        small.drawImage(document.querySelector('#game'), 0, 0, 160, 90);
        const now = small.getImageData(0, 0, 160, 90).data;
        if (last && k > 0) {
          let [change, brighter] = [0, 0];
          for (let i = 0; i < now.length; i += 4) { const d = now[i] + now[i + 1] + now[i + 2] - last[i] - last[i + 1] - last[i + 2]; change += Math.abs(d); brighter += d; }
          out.push({ at, change: change / 43200, brighter: brighter / 43200 });
        }
        last = now;
      }
      return out;
    }, { start, end: Math.min(start + 1, to), warm: start === from ? -30 : 0 }));
  }
}
await browser.close();
const middle = (list) => list.toSorted((a, b) => a - b)[list.length >> 1];
let found = 0;
rows.forEach(({ at, change, brighter }, i) => {
  const usual = middle(rows.slice(Math.max(i - 10, 0), i + 11).map((row) => row.change));
  if (change > usual * 1.6 + 0.4) { found++; console.log(`${at.toFixed(3)} s: ${change.toFixed(1)}, usual ${usual.toFixed(1)}, brighter ${brighter.toFixed(1)}`); }
});
console.log(`${rows.length} pictures, ${found} jumps`);
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(rows));
