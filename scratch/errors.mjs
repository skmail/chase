// Shows the whole round of the worlds, one picture for each half second, and prints each error and warning of the page: node scratch/errors.mjs [to second]
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const found = new Set();
page.on('pageerror', (error) => found.add(error.message));
page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) found.add(message.text()); });
await page.goto('http://localhost:5181/');
await page.waitForFunction(() => !document.querySelector('#loading') || document.querySelector('#loading').dataset.failed, null, { timeout: 60_000 });
await page.evaluate(() => chase.loop.stop());
const to = Number(process.argv[2] ?? 380);
for (let from = -22; from < to; from += 20) await page.evaluate(async (start) => {
  for (let k = 0; k < 40; k++) { await chase.landAt(start + k / 2); chase.loop.show(start + k / 2); }
}, from);
await browser.close();
console.log(`${to + 22} seconds shown, ${found.size} errors and warnings`, ...found);
