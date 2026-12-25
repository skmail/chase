// The true cost of each drawing: time of 30 frames on the card, with the drawing and without it, in turns in one run. 'control' changes nothing and must read as zero.
// Short turns, and the value of the quiet quarter: other programs on the machine disturb the rest.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-background-timer-throttling'] });
try {
  const page = await browser.newPage({ viewport: { width: 2560, height: 1440 } });
  await page.goto('http://localhost:5181/');
  await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 30_000 });
  const rows = await page.evaluate(async () => {
    const { drawings } = chase.renderer;
    const [animals, ground] = drawings;
    const sets = { all: [animals, ground], control: [animals, ground], 'no animals': [ground], 'no ground': [animals], 'sky only': [] };
    const found = Object.fromEntries(Object.keys(sets).map((name) => [name, []]));
    chase.loop.stop();
    const { queue } = chase.device;
    let second = 0;
    // Through the browser, frames wait in its queue and one turn pays for the turn before it. So: many frames in one task, then a wait for the card.
    const turn = async () => {
      const start = performance.now();
      for (let i = 0; i < 30; i++) chase.loop.show(second += 1 / 60);
      await queue.onSubmittedWorkDone();
      return (performance.now() - start) / 30;
    };
    const end = performance.now() + 20_000;
    while (performance.now() < end) for (const [name, set] of Object.entries(sets)) {
      drawings.splice(0, drawings.length, ...set);
      await new Promise((resolve) => { setTimeout(resolve, 20); });
      found[name].push(await turn());
    }
    return Object.entries(found).map(([name, list]) => { list.sort((a, b) => a - b); return [name, list[list.length >> 2], list[0], list[list.length >> 1], list.length]; });
  });
  const all = rows[0][1];
  console.log(`${rows[0][4]} rounds`);
  for (const [name, middle, least, most] of rows) console.log(`${name.padEnd(11)} ${middle.toFixed(2)} ms  (best ${least.toFixed(2)}, middle ${most.toFixed(2)})  saves ${(all - middle).toFixed(2)} ms`);
} finally { await browser.close(); }
