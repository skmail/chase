// Many views of the running game from one browser, on one sheet. The proof that a picture repeats is `tools/harness/run.mjs capture`.
//   node scratch/look.mjs <name> <view>...   a view is second[:object][:from x,y,z][:to x,y,z][:fov], for example 6  6:lion  6::5,1.2,1:0,0.6,0
import { execFileSync } from 'node:child_process';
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
await page.goto('http://localhost:5181/');
await page.waitForFunction(() => !document.querySelector('#loading') || document.querySelector('#loading').dataset.failed, null, { timeout: 30_000 });
fs.mkdirSync('scratch/shots', { recursive: true });
const files = [];
for (const [i, text] of views.entries()) {
  const [at, object, from, to] = text.split(':');
  const data = await page.evaluate(({ at: second, view }) => {
    chase.loop.stop();
    chase.watchFrom(view);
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
await browser.close();
console.log(execFileSync('node', ['tools/q.mjs', 'sheet', `scratch/shots/${name}.jpg`, ...files]).toString().trim());
