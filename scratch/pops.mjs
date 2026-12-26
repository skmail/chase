// How suddenly the levels of detail change: the difference to the finest level everywhere, and how much of it comes in one frame.
//   node scratch/pops.mjs <from second> ...      PORT= another server
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
async function open(isFine) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (error) => console.error(error.message));
  await page.addInitScript(([fine]) => {
    const real = GPUDevice.prototype.createShaderModule;
    // Without levels: each thing is at its first one, but for what is so far that all of it would not fit into the lists.
    if (fine) GPUDevice.prototype.createShaderModule = function (given) { return real.call(this, { ...given, code: given.code.replace(/let near = far \/ mix\(size, 1\.0, 0\.5\)([^;]*);/, 'let near = far * select(1.0, mix(0.1, 1.0, smoothstep(18.0, 30.0, far)), view_ == 0u);') }); };
  }, [isFine]);
  await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
  await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 60_000 });
  return page;
}
const moments = process.argv.slice(2).map(Number);
const B = 16;
const run = (page, start) => page.evaluate(async ([from, size]) => {
  chase.loop.stop();
  await chase.landAt(from);
  const [W, H] = [1280, 720];
  const small = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
  const out = [];
  for (let k = 0; k < 120; k++) {
    chase.loop.show(from + k / 60);
    small.drawImage(document.querySelector('#game'), 0, 0, W, H);
    const { data } = small.getImageData(0, 0, W, H);
    const means = new Array((W / size) * (H / size)).fill(0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) means[Math.floor(y / size) * (W / size) + Math.floor(x / size)] += data[(y * W + x) * 4 + 1] / (size * size);
    out.push(means.map((v) => Math.round(v * 100) / 100));
  }
  return out;
}, [start, B]);
const all = [];
// One page after the other: a page in the background stands still.
for (const isFine of [false, true]) {
  const page = await open(isFine);
  const runs = [];
  for (const from of moments) runs.push(await run(page, from));
  all.push(runs);
  await page.close();
}
for (const [i, from] of moments.entries()) {
  const [seen, fine] = [all[0][i], all[1][i]];
  let [pops, sum, most, apart, count] = [0, 0, 0, 0, 0];
  for (let k = 1; k < seen.length; k++) for (let b = 0; b < seen[k].length; b++) {
    const change = Math.abs(seen[k][b] - fine[k][b] - (seen[k - 1][b] - fine[k - 1][b]));
    apart += Math.abs(seen[k][b] - fine[k][b]); count++;
    if (change > 3) pops++;
    sum += change ** 2;
    most = Math.max(most, change);
  }
  console.log(`${String(from).padStart(4)}: ${String(pops).padStart(6)} pops of a block, all changes ${sum.toFixed(0).padStart(7)}, largest ${most.toFixed(1)}, mean difference ${(apart / count).toFixed(2)}`);
}
await browser.close();
