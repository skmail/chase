// Plays with real keys and takes pictures: node scratch/play.mjs <name> <from second> "KeyD:0-1.2,Space:1.5,KeyW:2-4" <second after> ...
import { chromium } from 'playwright-core';
const [name, from, given, ...at] = process.argv.slice(2);
const events = given.split(',').flatMap((one) => { const [key, time] = one.split(':'); const [a, b = +a + 0.1] = time.split('-').map(Number); return [[a, 'down', key], [b, 'up', key]]; });
const moments = [...events, ...at.map((t) => [Number(t), 'picture'])].sort((a, b) => a[0] - b[0]);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (error) => console.error(error.message));
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 60_000 });
await page.evaluate(async (second) => { chase.loop.stop(); await chase.landAt(second); chase.loop.show(second); }, Number(from));
let now = 0;
let count = 0;
for (const [time, what, key] of moments) {
  // The clock of the game goes on in steps of a picture, as in play.
  const text = await page.evaluate(([start, a, b]) => { const steps = Math.round((b - a) * 60); for (let k = 1; k <= steps; k++) chase.loop.show(start + a + k / 60); return chase.debugInfo().split('\n').find((line) => /gap/.test(line)); }, [Number(from), now, time]);
  now += Math.round((time - now) * 60) / 60;
  if (what === 'picture') { await page.evaluate(() => { chase.loop.show(); return chase.device.queue.onSubmittedWorkDone(); }); await page.screenshot({ path: `scratch/shots/${name}-${count++}.jpg`, type: 'jpeg', quality: 85 }); console.log(time, text); }
  else await page.keyboard[what](key);
}
await browser.close();
