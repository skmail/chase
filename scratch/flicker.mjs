// Where a picture flickers while the camera goes on: node scratch/flicker.mjs <from> <to> <file.jpg>   in seconds of the watcher, 60 pictures each.
// Bright: a place that gets lighter and darker again from picture to picture, much more than an even move does. The left half is the last picture.
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const [from, to] = process.argv.slice(2, 4).map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
process.on('uncaughtException', async (error) => { console.error(error.message); await browser.close(); process.exit(1); });
const page = await browser.newPage({ viewport: { width: 2560, height: 1440 } });
page.on('pageerror', (error) => console.error(error.message));
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 600_000 });
const { image, rows } = await page.evaluate(async ({ from, to }) => {
  chase.loop.stop();
  const [w, h] = [640, 360];
  const pen = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  const [sum, rows] = [new Float32Array(w * h), []];
  let [a, b] = [null, null];
  await chase.landAt(from);
  for (let k = -20; k <= (to - from) * 60; k++) {
    chase.loop.show(from + k / 60);
    pen.drawImage(document.querySelector('#game'), 0, 0, w, h);
    const data = pen.getImageData(0, 0, w, h).data;
    const now = Float32Array.from({ length: w * h }, (_, i) => (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3);
    if (a && k > 0) {
      let all = 0;
      // Up and down again within three pictures.
      for (let i = 0; i < now.length; i++) { const [d, e] = [b[i] - a[i], now[i] - b[i]]; if (d * e < 0) { const f = Math.min(Math.abs(d), Math.abs(e)); sum[i] += f; all += f; } }
      rows.push(all / now.length);
    }
    [a, b] = [b, now];
  }
  const out = document.createElement('canvas');
  [out.width, out.height] = [w * 2, h];
  const ink = out.getContext('2d');
  ink.drawImage(document.querySelector('#game'), 0, 0, w, h);
  const map = ink.createImageData(w, h);
  for (let i = 0; i < sum.length; i++) { const v = Math.min((sum[i] / rows.length) * 40, 255); map.data.set([v, v, v, 255], i * 4); }
  ink.putImageData(map, w, 0);
  return { image: out.toDataURL('image/jpeg', 0.9).split(',')[1], rows };
}, { from, to });
fs.writeFileSync(process.argv[4], Buffer.from(image, 'base64'));
console.log(`mean flicker ${(rows.reduce((a, b) => a + b, 0) / rows.length).toFixed(3)} of 255`);
await browser.close();
