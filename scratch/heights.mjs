// The lowest and the highest points of each kind of ground, as the shader reads them: node scratch/heights.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage();
await page.addInitScript(() => {
  const real = GPUDevice.prototype.createTexture;
  GPUDevice.prototype.createTexture = function (given) { const own = given.label === 'ground colours'; const made = real.call(this, own ? { ...given, usage: given.usage | 1 } : given); if (own) { window.grounds = made; window.card = this; } return made; };
});
await page.goto('http://localhost:5181/');
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 30_000 });
console.log(await page.evaluate(async () => {
  const out = [];
  for (let layer = 0; layer < grounds.depthOrArrayLayers; layer++) for (const mipLevel of [0, 3]) {
    const size = 1024 >> mipLevel;
    const read = card.createBuffer({ label: 'read', size: size * size * 4, usage: 9 });
    const encoder = card.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture: grounds, mipLevel, origin: [0, 0, layer] }, { buffer: read, bytesPerRow: size * 4 }, [size, size]);
    card.queue.submit([encoder.finish()]);
    await read.mapAsync(1);
    const all = new Uint8Array(read.getMappedRange()).filter((_, i) => i % 4 === 3).sort();
    out.push(`${layer} copy ${mipLevel}: ` + [0, 0.001, 0.01, 0.5, 0.99, 0.999, 1].map((p) => (all[Math.min(Math.floor(p * all.length), all.length - 1)] / 255).toFixed(2)).join(' '));
  }
  return out.join('\n');
}));
await browser.close();
