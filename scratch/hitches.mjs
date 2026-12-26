// Late pictures in a real run: the script time of each picture and the time between two pictures, from one second to another.   node scratch/hitches.mjs 0 60
import { chromium } from 'playwright-core';
const [from, to] = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--enable-precise-memory-info'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 30_000 });
console.log(await page.evaluate(async ([from, to]) => {
  chase.loop.stop();
  await chase.landAt(from);
  const all = [];
  const begin = performance.now();
  let before = begin;
  const heap = [performance.memory?.usedJSHeapSize ?? 0];
  await new Promise((resolve) => {
    const next = () => {
      const now = performance.now();
      const at = from + (now - begin) / 1000;
      chase.loop.show(at);
      all.push([at, now - before, performance.now() - now]);
      before = now;
      heap.push(performance.memory?.usedJSHeapSize ?? 0);
      if (at < to) requestAnimationFrame(next); else resolve();
    };
    requestAnimationFrame(next);
  });
  const sorted = (k) => all.slice(5).map((one) => one[k]).sort((a, b) => a - b);
  const part = (list, p) => list[Math.floor((list.length - 1) * p)].toFixed(1);
  const [gaps, scripts] = [sorted(1), sorted(2)];
  const freed = heap.slice(1).filter((size, i) => size < heap[i] - 1e6).length;
  const grown = heap.slice(1).reduce((sum, size, i) => sum + Math.max(size - heap[i], 0), 0) / all.length / 1024;
  return [`${all.length} pictures. Between two: middle ${part(gaps, 0.5)}, 99 of 100 ${part(gaps, 0.99)}, most ${part(gaps, 1)} ms`,
    `Script: middle ${part(scripts, 0.5)}, 99 of 100 ${part(scripts, 0.99)}, most ${part(scripts, 1)} ms. New memory ${grown.toFixed(1)} KB for each picture, freed ${freed} times`,
    'Slowest scripts: ' + all.slice(5).sort((a, b) => b[2] - a[2]).slice(0, 12).map(([at, , ms]) => `${at.toFixed(2)} s ${ms.toFixed(1)}`).join(', ')].join('\n');
}, [from, to]));
await browser.close();
