// Single points that flash as the camera flies past: the part of the points that are much brighter than in the picture before and after, and than their neighbours.
//   node scratch/glint.mjs <second>...     PORT=5181   VIEW=x,y,z/x,y,z looks from one place to another one, as in look.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (error) => console.error(error.message));
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 60_000 });
for (const at of process.argv.slice(2).map(Number)) {
  const share = await page.evaluate(async ([second, view]) => {
    chase.loop.stop();
    await chase.landAt(second);
    if (view) chase.watchFrom({ position: view[0], lookAt: view[1] });
    const pen = new OffscreenCanvas(1920, 540).getContext('2d', { willReadFrequently: true });
    const pictures = [];
    for (let k = -12; k < 12; k++) {
      chase.loop.show(second + k / 60);
      if (k < 0) continue;
      pen.drawImage(document.querySelector('#game'), 0, 0, 1920, 1080);
      const { data } = pen.getImageData(0, 0, 1920, 540);
      pictures.push(Float32Array.from({ length: 1920 * 540 }, (_, i) => data[i * 4] * 0.3 + data[i * 4 + 1] * 0.6 + data[i * 4 + 2] * 0.1));
    }
    let flashes = 0;
    for (let k = 1; k < pictures.length - 1; k++) {
      const [before, now, after] = [pictures[k - 1], pictures[k], pictures[k + 1]];
      for (let y = 6; y < 534; y += 1) for (let x = 6; x < 1914; x += 1) {
        const i = y * 1920 + x;
        // The brightest of the places around it, so that a thing that only moves is no flash.
        if (now[i] < 40) continue;
        let near = 0;
        for (let v = -6; v <= 6; v += 2) for (let u = -6; u <= 6; u += 2) near = Math.max(near, before[i + v * 1920 + u], after[i + v * 1920 + u]);
        if (now[i] > near + 14) flashes++;
      }
    }
    return (flashes / (pictures.length - 2) / (1920 * 540)) * 1e6;
  }, [at, process.env.VIEW?.split('/').map((spot) => spot.split(',').map(Number))]);
  console.log(`${at} s: ${share.toFixed(0)} flashes in a million points of a picture`);
}
await browser.close();
