// Pictures of objects in the studio, and each error of the page: node scratch/studio.mjs <folder> <id>... [--size=1280x720] [--port=5181]
import { chromium } from 'playwright-core';
const [folder, ...rest] = process.argv.slice(2);
const option = (name, or) => rest.find((one) => one.startsWith(`--${name}=`))?.split('=')[1] ?? or;
const [width, height] = option('size', '1280x720').split('x').map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width, height } });
const found = new Set();
page.on('pageerror', (error) => found.add(error.message));
page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) found.add(message.text()); });
const ids = rest.filter((one) => !one.startsWith('--'));
const start = Date.now();
await page.goto(`http://localhost:${option('port', '5181')}/studio/#${ids[0]}`);
await page.waitForFunction(() => !document.querySelector('#loading') || document.querySelector('#loading').dataset.failed, null, { timeout: 400_000 });
console.log(`open after ${Date.now() - start} ms`);
for (const id of ids) {
  const from = Date.now();
  await page.evaluate((to) => { location.hash = to; }, id);
  await page.waitForTimeout(300);
  await page.waitForFunction(() => !document.querySelector('#busy').hasAttribute('data-on'), null, { timeout: 400_000 });
  console.log(id, Date.now() - from, 'ms');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${folder}/${id}.png` });
}
await browser.close();
console.log(`${found.size} errors and warnings`, ...found);
