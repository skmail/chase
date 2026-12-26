// Pictures one after the other, cut out at full size and laid in a row, to see what flickers: node scratch/row.mjs <name> <second> <x,y> <x,y,z/x,y,z>   the last one is the view, as in look.mjs
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const [name, at, corner, view] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 2560, height: 1440 } });
page.on('pageerror', (error) => console.error(error.message));
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 60_000 });
const text = await page.evaluate(async ([second, [left, top], spots]) => {
  chase.loop.stop();
  await chase.landAt(second);
  if (spots) chase.watchFrom({ position: spots[0], lookAt: spots[1] });
  const all = document.createElement('canvas');
  [all.width, all.height] = [1240, 480];
  const pen = all.getContext('2d');
  for (let k = -12; k < 4; k++) {
    chase.loop.show(second + k / 60);
    if (k >= 0) pen.drawImage(document.querySelector('#game'), left, top, 306, 480, k * 311, 0, 306, 480);
  }
  return all.toDataURL('image/png').split(',')[1];
}, [Number(at), corner.split(',').map(Number), view?.split('/').map((spot) => spot.split(',').map(Number))]);
fs.writeFileSync(`scratch/shots/${name}.png`, Buffer.from(text, 'base64'));
await browser.close();
