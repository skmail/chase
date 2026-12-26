// Many views of the running game from one browser, on one sheet. The proof that a picture repeats is `tools/harness/run.mjs capture`.
//   node scratch/look.mjs <name> <view>...   a view is second[:object][:from x,y,z][:to x,y,z][:fov], for example 6  6:lion  6::5,1.2,1:0,0.6,0
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const [name, ...views] = process.argv.slice(2);
const spot = (text) => (text ? text.split(',').map(Number) : undefined);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
// An error must not leave a browser behind: it would disturb the next measurement.
process.on('uncaughtException', async (error) => { console.error(error.message); await browser.close(); process.exit(1); });
const page = await browser.newPage({ viewport: { width: 2560, height: 1440 } });
page.on('pageerror', (error) => console.error(error.message));
page.on('console', (line) => { if (['error', 'warning'].includes(line.type())) console.error(line.text()); });
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading') || document.querySelector('#loading').dataset.failed, null, { timeout: 30_000 });
fs.mkdirSync('scratch/shots', { recursive: true });
const files = [];
for (const [i, text] of views.entries()) {
  const [at, object, from, to] = text.split(':');
  const data = await page.evaluate(async ({ at: second, view }) => {
    chase.loop.stop();
    await chase.landAt?.(second);
    chase.watchFrom(view);
    // The picture before it, so that the lens knows what moves.
    chase.loop.show(second - 1 / 60);
    chase.loop.show(second);
    const game = document.querySelector('#game');
    const small = document.createElement('canvas');
    [small.width, small.height] = [1280, 720];
    small.getContext('2d').drawImage(game, 0, 0, 1280, 720);
    return small.toDataURL('image/jpeg', 0.92);
  }, { at: Number(at), view: { object: object || undefined, position: spot(from), lookAt: spot(to) } });
  files.push(`scratch/shots/${name}-${i}.jpg`);
  fs.writeFileSync(files.at(-1), Buffer.from(data.split(',')[1], 'base64'));
}
// One sheet, 1260 px wide: tiles without borders, in reading order.
const sheet = await page.evaluate(async (pictures) => {
  const columns = pictures.length > 4 ? 3 : pictures.length > 1 ? 2 : 1;
  const [w, h] = [1260 / columns, (1260 / columns) * 9 / 16];
  const all = document.createElement('canvas');
  [all.width, all.height] = [1260, Math.ceil(pictures.length / columns) * h];
  const pen = all.getContext('2d');
  for (const [i, text] of pictures.entries()) {
    const picture = new Image();
    picture.src = `data:image/jpeg;base64,${text}`;
    await picture.decode();
    pen.drawImage(picture, (i % columns) * w, Math.floor(i / columns) * h, w - 2, h - 2);
  }
  return all.toDataURL('image/jpeg', 0.88).split(',')[1];
}, files.map((file) => fs.readFileSync(file).toString('base64')));
fs.writeFileSync(`scratch/shots/${name}.jpg`, Buffer.from(sheet, 'base64'));
await browser.close();
