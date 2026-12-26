// Who stands at the entrance, and where:   node scratch/herd.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto('http://localhost:5181/');
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 60_000 });
console.log(await page.evaluate(async () => {
  const { makeChunk } = await import('/src/game/world/chunk-job.ts');
  const { Roster } = await import('/src/game/life/roster.ts');
  const { wayX } = await import('/src/game/world/land.ts');
  const roster = new Roster();
  for (const chunk of [0, 1, 2, 3]) roster.learn(makeChunk({ chunk, stays: [0, 0, 0, 0] }));
  return [1, 2].flatMap((c) => roster.of(c).map(({ kind, x, s, fleesAt, flight, far }) => `${kind.id} s ${s.toFixed(1)} d ${(x - wayX(s)).toFixed(1)} flees ${fleesAt.toFixed(2)} to ${flight.toFixed(2)} for ${far}`)).join('\n');
}));
await browser.close();
