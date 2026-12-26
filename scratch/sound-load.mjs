// How long the page waits for each part of the sound: node scratch/sound-load.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
for (let k = 0; k < 3; k++) {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    window.parts = [];
    const time = (name, work) => { const from = performance.now(); const made = work(); parts.push([name, performance.now() - from]); return made; };
    const Real = AudioContext;
    window.AudioContext = class { constructor(given) { return time('open the sound device', () => new Real(given)); } };
    for (const [of, name] of [[BaseAudioContext, 'decodeAudioData'], [AudioBuffer, 'copyToChannel'], [AudioNode, 'connect'], [AudioBufferSourceNode, 'start']]) {
      const real = of.prototype[name];
      of.prototype[name] = function (...given) { return time(name, () => real.apply(this, given)); };
    }
    for (const [of, name] of [[AudioBufferSourceNode, 'buffer'], [ConvolverNode, 'buffer']]) {
      const real = Object.getOwnPropertyDescriptor(of.prototype, name);
      Object.defineProperty(of.prototype, name, { ...real, set(value) { time(`${of.name} buffer`, () => real.set.call(this, value)); } });
    }
  });
  await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
  await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 120_000 });
  const parts = await page.evaluate(() => parts);
  const sums = {};
  for (const [name, ms] of parts) { const one = sums[name] ??= { ms: 0, count: 0 }; one.ms += ms; one.count++; }
  console.log(Object.entries(sums).sort((a, b) => b[1].ms - a[1].ms).map(([name, { ms, count }]) => `${name} ${ms.toFixed(1)} ms (${count})`).join(', '));
  await page.close();
}
await browser.close();
