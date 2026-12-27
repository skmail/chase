// The loading screen of index.html at some parts of the load, without the game: node scratch/loading-look.mjs <folder> [1280x720]
import { chromium } from 'playwright-core';
const [folder, size = '1280x720'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width, height } });
await page.route('**/main.ts*', (route) => route.abort());
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
for (const done of [0, 0.5, 1]) {
  await page.evaluate((part) => { document.querySelector('#loading').style.setProperty('--done', part); document.querySelector('#percent').textContent = `${part * 100} %`; document.querySelector('.say p').textContent = 'The old oaks'; }, done);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${folder}/load-${done * 100}.png` });
}
await browser.close();
