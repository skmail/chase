// Milliseconds of the graphics card in each pass, the middle of 40 pictures. SKIP=label,label leaves out pipelines:   node scratch/passes.mjs 20 44 ...
import { chromium } from 'playwright-core';
const wide = Number(process.env.WIDE ?? 2560);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--enable-dawn-features=allow_unsafe_apis', '--disable-dawn-features=timestamp_quantization'] });
const page = await browser.newPage({ viewport: { width: wide, height: (wide * 9) / 16 } });
page.on('pageerror', (error) => console.error(error.message));
await page.addInitScript((skip) => {
  const ask = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (given = {}) {
    const device = await ask.call(this, { ...given, requiredFeatures: [...(given.requiredFeatures ?? []), 'timestamp-query'] });
    window.card = device;
    window.clock = { set: device.createQuerySet({ type: 'timestamp', count: 64 }), buffer: device.createBuffer({ size: 512, usage: 512 | 4 }), read: device.createBuffer({ size: 512, usage: 1 | 8 }), names: [], on: false };
    return device;
  };
  for (const name of ['beginRenderPass', 'beginComputePass']) {
    const real = GPUCommandEncoder.prototype[name];
    GPUCommandEncoder.prototype[name] = function (given = {}) {
      if (!window.clock?.on) return real.call(this, given);
      const k = clock.names.push(given.label) - 1;
      return real.call(this, { ...given, timestampWrites: { querySet: clock.set, beginningOfPassWriteIndex: k * 2, endOfPassWriteIndex: k * 2 + 1 } });
    };
  }
  const finish = GPUCommandEncoder.prototype.finish;
  GPUCommandEncoder.prototype.finish = function (...a) {
    if (window.clock?.on && clock.names.length) { this.resolveQuerySet(clock.set, 0, clock.names.length * 2, clock.buffer, 0); this.copyBufferToBuffer(clock.buffer, 0, clock.read, 0, 512); }
    return finish.apply(this, a);
  };
  const proto = GPURenderPassEncoder.prototype;
  const { setPipeline } = proto;
  let off = false;
  proto.setPipeline = function (one) { off = skip.includes(one.label); return setPipeline.call(this, one); };
  for (const name of ['draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect']) { const real = proto[name]; proto[name] = function (...a) { if (!off) real.apply(this, a); }; }
}, (process.env.SKIP ?? '').split(','));
await page.goto('http://localhost:5181/');
await page.waitForFunction(() => !document.querySelector('#loading') || document.querySelector('#loading').dataset.failed, null, { timeout: 30_000 });
for (const at of process.argv.slice(2).map(Number)) console.log(String(at).padStart(4), await page.evaluate(async (second) => {
  chase.loop.stop();
  await chase.landAt(second);
  const sums = new Map();
  const add = (name, ms) => { if (!sums.has(name)) sums.set(name, []); sums.get(name).push(ms); };
  for (let k = 0; k < 40; k++) {
    clock.names.length = 0; clock.on = true;
    const from = performance.now();
    chase.loop.show(second + k / 60);
    clock.on = false;
    add('script', performance.now() - from);
    await card.queue.onSubmittedWorkDone();
    add('all', performance.now() - from);
    await clock.read.mapAsync(1);
    const times = new BigUint64Array(clock.read.getMappedRange().slice(0));
    clock.read.unmap();
    const one = new Map();
    // Passes overlap on the card: each one counts only from the end of all that came before it.
    let ended = 0n;
    clock.names.forEach((name, i) => {
      const from = times[i * 2] > ended ? times[i * 2] : ended;
      const to = times[i * 2 + 1];
      if (to > from) one.set(name, (one.get(name) ?? 0) + Number(to - from) / 1e6);
      if (to > ended) ended = to;
    });
    for (const [name, ms] of one) add(name, ms);
  }
  return [...sums].map(([name, all]) => `${name} ${all.sort((a, b) => a - b)[all.length >> 1].toFixed(1)}`).join('  ');
}, at));
await browser.close();
