// What the life beside the way shows and costs: node scratch/life-count.mjs <second>...
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
try {
  const page = await browser.newPage({ viewport: { width: 2560, height: 1440 } });
  page.on('console', (line) => { if (['error', 'warning'].includes(line.type())) console.error(line.text().slice(0, 400)); });
  await page.goto('http://localhost:5181/');
  await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 60_000 });
  for (const second of process.argv.slice(2).map(Number)) console.log(second, JSON.stringify(await page.evaluate(async (at) => {
    chase.loop.stop();
    await chase.landAt(at);
    chase.loop.show(at);
    const life = chase.renderer.drawings.find((one) => one.roster);
    const [p, v] = [life.sorted, life.view];
    const seen = [];
    for (let list = 0; list < 36; list++) for (let i = 0; i < life.counts[list]; i++) {
      const o = (life.starts[list] + i) * 16;
      const [x, y, z] = p.subarray(o, o + 3);
      const w = v[15] * x + v[19] * y + v[23] * z + v[27];
      seen.push(`${Math.floor(list / 3)}/${list % 3}: ${((v[12] * x + v[16] * y + v[20] * z + v[24]) / w * 1.46).toFixed(2)} ${((v[13] * x + v[17] * y + v[21] * z + v[25]) / w).toFixed(2)} ${w.toFixed(0)}m`);
    }
    let ms = performance.now();
    for (let i = 0; i < 200; i++) life.at(at + i / 60, { position: [...chase.camera?.position ?? [0, 0, 0]], writeView() {} });
    ms = (performance.now() - ms) / 200;
    return { triangles: life.triangles, seen: seen.slice(0, 14), all: seen.length, ms: ms.toFixed(3) };
  }, second)));
} finally { await browser.close(); }
