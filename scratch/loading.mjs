// How long the game loads, how long the page stands still, and what it takes: node scratch/loading.mjs [times slower processor]
import { chromium } from 'playwright-core';
const slower = Number(process.argv[2] ?? 1);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const client = await page.context().newCDPSession(page);
await client.send('Emulation.setCPUThrottlingRate', { rate: slower });
let bytes = 0;
await client.send('Network.enable');
client.on('Network.loadingFinished', ({ encodedDataLength }) => { bytes += encodedDataLength; });
await page.addInitScript(() => {
  window.stops = [];
  new PerformanceObserver((list) => { for (const one of list.getEntries()) stops.push([Math.round(one.startTime), Math.round(one.duration)]); }).observe({ type: 'longtask', buffered: true });
  window.memory = 0;
  for (const name of ['createTexture', 'createBuffer']) {
    const real = GPUDevice.prototype[name];
    GPUDevice.prototype[name] = function (given) {
      const [w, h = 1, d = 1] = given.size?.length ? given.size : [given.size?.width ?? given.size, given.size?.height, given.size?.depthOrArrayLayers];
      const pixel = { rgba16float: 8, rgba32float: 16, r8unorm: 1, rg32float: 8, 'bc4-r-unorm': 0.5 }[given.format] ?? (/^bc/.test(given.format ?? '') ? 1 : 4);
      const size = name === 'createBuffer' ? given.size : given.usage & 32 && !(given.usage & 4) && given.sampleCount > 1 ? 0 : w * h * d * pixel * (given.mipLevelCount > 1 ? 4 / 3 : 1);
      const kind = given.format ?? 'buffer';
      (window.kinds ??= {})[kind] = (window.kinds[kind] ?? 0) + size / 1048576;
      return real.call(this, given);
    };
  }
});
const from = Date.now();
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 120_000 });
const ready = Date.now() - from;
const { stops, kinds } = await page.evaluate(() => ({ stops, kinds }));
console.log(`ready after ${(ready / 1000).toFixed(1)} s, ${(bytes / 1048576).toFixed(0)} MB, stands still: ${stops.length} times, longest ${Math.max(0, ...stops.map(([, ms]) => ms))} ms`);
console.log(stops.sort((a, b) => b[1] - a[1]).slice(0, 8).map(([at, ms]) => `${ms} ms at ${(at / 1000).toFixed(1)} s`).join(', '));
console.log('MB on the card:', Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([kind, mb]) => `${kind} ${mb.toFixed(0)}`).join(', '));
await browser.close();
