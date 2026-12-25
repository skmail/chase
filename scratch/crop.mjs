// Pieces of the picture at full resolution, side by side: node scratch/crop.mjs <second> x,y x,y ...   each 640 x 480 of 2560 x 1440
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const [at, ...spots] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
try {
  const page = await browser.newPage({ viewport: { width: 2560, height: 1440 } });
  await page.goto('http://localhost:5181/');
  await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 30_000 });
  const data = await page.evaluate(({ second, places }) => {
    chase.loop.stop();
    chase.loop.show(second);
    const sheet = document.createElement('canvas');
    [sheet.width, sheet.height] = [1280, 480 * Math.ceil(places.length / 2)];
    const pen = sheet.getContext('2d');
    places.forEach(([x, y], i) => pen.drawImage(document.querySelector('#game'), x, y, 640, 480, (i % 2) * 640, Math.floor(i / 2) * 480, 640, 480));
    return sheet.toDataURL('image/jpeg', 0.93);
  }, { second: Number(at), places: spots.map((text) => text.split(',').map(Number)) });
  fs.writeFileSync('scratch/shots/crop.jpg', Buffer.from(data.split(',')[1], 'base64'));
} finally { await browser.close(); }
