// The picture as a Retina screen shows it, nothing made smaller: node scratch/real.mjs <name> <second>[:x,y] ...   x,y is the corner of the piece of 1240 x 800 that is cut out.
// An emulated Retina screen tells the canvas a wrong size, so the window has all its pixels here.
// The loop runs before each picture as it does in the game, so all that needs earlier pictures is there.
import { chromium } from 'playwright-core';
const [name, ...views] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 3024, height: 1720 } });
page.on('pageerror', (error) => console.error(error.message));
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 60_000 });
for (const [i, view] of views.entries()) {
  const [at, corner = '900,700'] = view.split(':');
  const [x, y] = corner.split(',').map(Number);
  const [url, wide, whole] = await page.evaluate(async ([second, px, py]) => {
    chase.loop.stop();
    await chase.landAt(second);
    for (let k = 14; k >= 0; k--) chase.loop.show(second - k / 30);
    const game = document.querySelector('#game');
    const piece = document.createElement('canvas');
    [piece.width, piece.height] = [1240, 800];
    piece.getContext('2d').drawImage(game, -px, -py);
    const all = document.createElement('canvas');
    [all.width, all.height] = [1280, 728];
    all.getContext('2d').drawImage(game, 0, 0, 1280, 728);
    return [piece.toDataURL('image/png'), `${game.width} x ${game.height}`, all.toDataURL('image/png')];
  }, [Number(at), x, y]);
  (await import('node:fs')).writeFileSync(`scratch/shots/${name}-${i}.png`, Buffer.from(url.split(',')[1], 'base64'));
  (await import('node:fs')).writeFileSync(`scratch/shots/${name}-${i}-all.png`, Buffer.from(whole.split(',')[1], 'base64'));
  if (i === 0) console.log(wide);
}
await browser.close();
