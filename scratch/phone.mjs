// The game as a phone sees it: a card that reads only the pictures of phones, an upright screen. Pictures and errors.
//   node scratch/phone.mjs 14 30 60      (dev server of the working folder on PORT, default 5181)
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 400)); });
page.on('pageerror', (e) => console.log('error', e.message.slice(0, 400)));
await page.addInitScript(() => {
  const real = Object.getOwnPropertyDescriptor(GPUAdapter.prototype, 'features').get;
  Object.defineProperty(GPUAdapter.prototype, 'features', { get() { return new Set([...real.call(this)].filter((name) => !name.startsWith('texture-compression-bc'))); } });
});
const start = performance.now();
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading') || document.querySelector('#loading').dataset.failed, null, { timeout: 300000 });
console.log(`loaded in ${((performance.now() - start) / 1000).toFixed(1)} s`, await page.evaluate(() => document.querySelector('#loading p')?.textContent ?? ''));
const begun = performance.now();
for (const at of process.argv.slice(2).map(Number)) {
  await page.waitForTimeout(Math.max(at * 1000 - (performance.now() - begun), 0));
  await page.screenshot({ path: `scratch/shots/phone-${at}.png`, scale: 'css' });
}
await browser.close();
