#!/usr/bin/env node
// Drives the running game in the real Chrome on the real GPU. Start `bun run dev` first and give its address with --url.
//   capture [--out scratch/shots/now.jpg] [--at 6]    the picture at this second of the game, taken twice: both must be equal
//           [--object lion] [--from 3,1,0] [--to 0,0.7,0]   from another side, see src/dev/scene/look-at-chase.ts
//   perf    [--seconds 14] [--vsync]                  frame times and the cause of each slow frame
//   prove                                             makes one slow frame of each kind: the profiler must name each, and none in a quiet run
// All: --size 2560x1440, --dpr 1.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';

const { values: o, positionals: [command] } = parseArgs({
  allowPositionals: true,
  options: {
    url: { type: 'string', default: 'http://localhost:5180/' }, size: { type: 'string', default: '2560x1440' }, dpr: { type: 'string', default: '1' },
    out: { type: 'string', default: 'scratch/shots/now.jpg' }, seconds: { type: 'string', default: '14' }, vsync: { type: 'boolean', default: false },
    at: { type: 'string', default: '6' }, object: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' },
  },
});
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function open(vsync) {
  // Metal is the real GPU. Other back ends lose the device and leave an empty canvas without a word.
  const args = ['--enable-gpu', '--use-angle=metal', '--enable-precise-memory-info', '--disable-background-timer-throttling'];
  if (!vsync) args.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
  const [width, height] = o.size.split('x').map(Number);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(o.dpr) });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (line) => { if (line.type() === 'error') errors.push(line.text()); });
  await page.goto(o.url);
  await page.waitForFunction(() => !document.querySelector('#loading') || document.querySelector('#loading').dataset.failed, null, { timeout: 30_000 });
  const adapter = await page.evaluate(async () => (await navigator.gpu?.requestAdapter())?.info.vendor);
  console.log(`GPU: ${adapter ?? 'none'}, vsync ${vsync ? 'on' : 'off'}, ${o.size} at DPR ${o.dpr}`);
  return { browser, page, errors };
}

const spot = (text) => text?.split(',').map(Number);
const view = { at: Number(o.at), from: { object: o.object, position: spot(o.from), lookAt: spot(o.to) } };
/** The clock stands still, so the picture can repeat. */
const picture = (page) => page.evaluate(({ at, from }) => { chase.loop.stop(); chase.watchFrom(from); chase.loop.show(at); return document.querySelector('#game').toDataURL('image/png'); }, view);

async function capture() {
  const pictures = [];
  let jpeg = '';
  const failures = [];
  for (let i = 0; i < 2; i++) {
    const { browser, page, errors } = await open(false);
    pictures.push(await picture(page));
    // Pictures for people are small: at most 1200 px wide.
    jpeg = await page.evaluate(() => {
      chase.loop.show();
      const from = document.querySelector('#game');
      const small = document.createElement('canvas');
      small.width = Math.min(1200, from.width);
      small.height = Math.round(small.width * from.height / from.width);
      small.getContext('2d').drawImage(from, 0, 0, small.width, small.height);
      return small.toDataURL('image/jpeg', 0.9);
    });
    failures.push(...errors);
    await browser.close();
  }
  fs.mkdirSync(path.dirname(o.out), { recursive: true });
  fs.writeFileSync(o.out, Buffer.from(jpeg.split(',')[1], 'base64'));
  const same = pictures[0] === pictures[1];
  console.log(`${o.out}\nsame picture in two browsers: ${same ? 'yes' : 'NO'}`);
  return same ? failures : [...failures, 'the capture does not repeat'];
}

async function perf() {
  const { browser, page, errors } = await open(o.vsync);
  await wait(Number(o.seconds) * 1000);
  console.log(await page.evaluate(() => chase.debugInfo()));
  await browser.close();
  return errors;
}

/** Each entry makes one slow frame on purpose. */
const FAULTS = {
  'nothing at all': [null, null],
  'game code': [/game code: draw/, () => { const { loop } = chase; const { draw } = loop; loop.draw = (seconds) => { loop.draw = draw; const end = performance.now() + 60; while (performance.now() < end); draw(seconds); }; }],
  compile: [/pipeline compiled during play: proof/, () => {
    const { device } = chase;
    const lines = Array.from({ length: 3000 }, (_, i) => `x = fract(sin(x * ${i}.37 + ${Math.random()}) * vec4f(x.yzw, ${i}.1));`).join('\n');
    const module = device.createShaderModule({ label: 'proof', code: `@vertex fn v() -> @builtin(position) vec4f { return vec4f(); } @fragment fn f(@builtin(position) p: vec4f) -> @location(0) vec4f { var x = p; ${lines} return x; }` });
    const pipeline = device.createRenderPipeline({ label: 'proof', layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format: 'rgba8unorm' }] } });
    const target = device.createTexture({ label: 'proof', size: [4, 4], format: 'rgba8unorm', usage: 16 });
    const encoder = device.createCommandEncoder({ label: 'proof' });
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: target.createView(), loadOp: 'clear', storeOp: 'store' }] });
    pass.setPipeline(pipeline); pass.draw(3); pass.end();
    device.queue.submit([encoder.finish()]);
    const end = performance.now() + 60; while (performance.now() < end);
  }],
  upload: [/upload or new GPU memory: .*proof/, () => {
    const { device } = chase;
    const size = 2 ** 28;
    device.queue.writeBuffer(device.createBuffer({ label: 'proof', size, usage: 8 }), 0, new Uint8Array(size));
  }],
};

async function prove() {
  const wrong = [];
  // With vsync, as the player sees it: a frame that is late is late against the refresh.
  for (const [name, [expected, fault]] of Object.entries(FAULTS)) {
    const { browser, page, errors } = await open(true);
    await wait(1500);
    await page.evaluate(() => chase.profiler.reset());
    if (fault) { await wait(300); await page.evaluate(fault); }
    await wait(1500);
    const causes = await page.evaluate(() => chase.profiler.slow.map((s) => `${s.ms.toFixed(0)} ms ${s.cause}`));
    const right = expected ? causes.some((cause) => expected.test(cause)) : causes.length === 0;
    console.log(`${right ? 'ok   ' : 'WRONG'} ${name}: ${causes.join(' | ') || 'no slow frame'}`);
    if (!right) wrong.push(`the profiler did not name: ${name}`);
    wrong.push(...errors);
    await browser.close();
  }
  return wrong;
}

const commands = { capture, perf, prove };
if (!commands[command]) { console.error(`Commands: ${Object.keys(commands).join(', ')}`); process.exit(2); }
const errors = await commands[command]();
console.log(errors.length === 0 ? 'errors: none' : `errors:\n  ${errors.join('\n  ')}`);
process.exit(errors.length === 0 ? 0 : 1);
