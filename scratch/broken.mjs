// Finds points of the scene that are no number: node scratch/broken.mjs <from> <to> [step]      PLAY= leads the lion, see player.js
import { chromium } from 'playwright-core';
const [from, to, step = 0.1] = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: Number(process.env.WIDE ?? 1280), height: Number(process.env.WIDE ?? 1280) * 9 / 16 } });
page.on('pageerror', (error) => console.error(error.message));
await page.addInitScript((swaps) => {
  const real = GPUDevice.prototype.createShaderModule;
  GPUDevice.prototype.createShaderModule = function (given) {
    let { code } = given;
    // The mark goes through the lens: the first pass after the scene turns a broken point into pure light, and everything else into black.
    const mark = (name) => `let bits = bitcast<vec3u>(${name}) & vec3u(0x7f800000u); if (any(bits == vec3u(0x7f800000u)) || any(${name} < vec3f(-0.5)) || any(${name} > vec3f(2000.0))) { return vec4f(50.0, 50.0, 50.0, 1.0); } if (view.eye.w > -1.0e9) { return vec4f(0.0, 0.0, 0.0, 1.0); }`;
    if (/fn aired\(/.test(code)) code = code.replace('  return vec4f(light, ahead);', `  ${mark('light')} return vec4f(light, ahead);`);
    for (const [a, b] of swaps) code = code.replaceAll(a, b);
    return real.call(this, { ...given, code });
  };
}, (process.env.SWAP ?? '').split(';;').filter(Boolean).map((one) => one.split('=>')));
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 60_000 });
const found = await page.evaluate(async ([a, b, by, list]) => {
  const play = (await import('/scratch/player.js')).player(list);
  chase.loop.stop();
  await chase.landAt(a);
  const canvas = document.querySelector('#game');
  const small = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', { willReadFrequently: true });
  const out = [];
  for (let t = a; t < b; t += by) {
    if (Math.floor(t) !== Math.floor(t - by)) await chase.landAt(t);
    play(chase.hand, t);
    chase.loop.show(t);
    small.drawImage(canvas, 0, 0);
    const { data, width } = small.getImageData(0, 0, canvas.width, canvas.height);
    const places = [];
    for (let i = 0; i < data.length; i += 4) if (data[i] > 90) places.push([(i / 4) % width, Math.floor(i / 4 / width)]);
    if (places.length) out.push([t.toFixed(2), places.length, places.slice(0, 3).join(' ')]);
  }
  return out;
}, [from, to, step, process.env.PLAY ?? '']);
console.log(`${found.length} pictures with broken points`);
for (const one of found.slice(0, 25)) console.log(one.join('  '));
await browser.close();
