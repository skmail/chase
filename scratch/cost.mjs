// Mean time of a frame at some seconds, with the card finished after each. SKIP=water,falling leaves out the pipelines with these labels: node scratch/cost.mjs 23 45.5 ...
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: Number(process.env.WIDE ?? 2560), height: Number(process.env.WIDE ?? 2560) * 9 / 16 } });
await page.addInitScript(() => { const ask = GPUAdapter.prototype.requestDevice; GPUAdapter.prototype.requestDevice = async function (...a) { return (window.card = await ask.apply(this, a)); }; });
await page.addInitScript((skip) => {
  const proto = GPURenderPassEncoder.prototype;
  const { setPipeline } = proto;
  let off = false;
  proto.setPipeline = function (one) { off = skip.includes(one.label); return setPipeline.call(this, one); };
  for (const name of ['draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect']) { const real = proto[name]; proto[name] = function (...a) { if (!off) real.apply(this, a); }; }
}, (process.env.SKIP ?? '').split(','));
await page.goto('http://localhost:5181/');
await page.waitForFunction(() => !document.querySelector('#loading') || document.querySelector('#loading').dataset.failed, null, { timeout: 30_000 });
for (const at of process.argv.slice(2).map(Number)) console.log(at, await page.evaluate(async (second) => {
  chase.loop.stop(); await chase.landAt?.(second);
  const all = [];
  for (let k = 0; k < 60; k++) { const from = performance.now(); chase.loop.show(second + k / 60); await card.queue.onSubmittedWorkDone(); all.push(performance.now() - from); }
  all.sort((a, b) => a - b); return `median ${all[30].toFixed(1)} ms, p95 ${all[57].toFixed(1)} ms`;
}, at));
await browser.close();
