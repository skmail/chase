// The start screen as a player sees it: node scratch/start-button.mjs. Pictures at two sizes, then the button, and what sounds after it.
import { chromium } from 'playwright-core';
const keys = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--autoplay-policy=user-gesture-required'] });
// With the loading view of a developer, as `npm run dev` opens it, and with the screen of the player.
for (const [name, viewport, query] of [['wide', { width: 1280, height: 720 }, ''], ['phone', { width: 390, height: 780 }, '?loading=player']]) {
  const page = await (await browser.newContext({ viewport })).newPage();
  page.on('pageerror', (error) => console.log('ERROR', error.message));
  page.on('console', (line) => { if (line.type() === 'error') console.log('ERROR', line.text()); });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    const Real = AudioContext;
    globalThis.AudioContext = class extends Real { constructor(given) { super(given); globalThis.speakers = this; } };
  });
  await page.goto(`http://localhost:${process.env.PORT ?? 5181}/${query}`);
  await page.waitForSelector('#loading[data-ready]', { timeout: 600_000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `scratch/shots/start-${name}.png` });
  console.log(name, 'before:', await page.evaluate(() => speakers.state));
  if (keys) await page.keyboard.press(keys); else await page.click('#loading button');
  await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 60_000 });
  console.log(name, 'after:', await page.evaluate(() => [speakers.state, chase.debugInfo().split('\n').slice(2, 6)].flat().join(' | ')));
  await page.screenshot({ path: `scratch/shots/begun-${name}.png` });
  await page.close();
}
await browser.close();
