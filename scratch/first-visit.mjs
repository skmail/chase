// What a player gets: the production build in a browser with an empty device, then a second visit. Seconds until the first picture, what was downloaded, and errors.
//   bun run build && node scratch/first-visit.mjs
// PHONE=1: the screen of a phone, and a card that reads only the pictures of phones, so that the game builds as on a phone. The computer keeps its own speed: CDP cannot
// slow workers down, so the seconds compare two versions of the game and are never the seconds of a phone. OUT=folder: another build than dist, to compare in turns. MEMORY=1: the memory of the page in each second.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { execSync } from 'node:child_process';
import { preview } from 'vite';
/** Of all processes of this browser: seconds of the processor, and megabytes in memory now. */
function usage(device) {
  const rows = execSync('ps -axo pid=,ppid=,rss=,time=,command=', { maxBuffer: 2 ** 26 }).toString().split('\n').map((row) => row.trim().split(/\s+/));
  const root = rows.find((row) => row.join(' ').includes(device) && !row.join(' ').includes('--type='))?.[0];
  const own = rows.filter((row) => row[0] === root || row[1] === root);
  const seconds = (text) => text.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  const page = own.filter((row) => row.join(' ').includes('--type=renderer'));
  return { cpu: own.reduce((sum, row) => sum + seconds(row[3]), 0), page: Math.max(0, ...page.map((row) => row[2] / 1024)) };
}
const server = await preview({ build: { outDir: process.env.OUT ?? 'dist' }, preview: { port: 5197, strictPort: true }, logLevel: 'error' });
const device = fs.mkdtempSync(path.join(os.tmpdir(), 'visit-'));
const browser = await chromium.launchPersistentContext(device, { channel: 'chromium', headless: true, ...(process.env.PHONE ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } }), args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu', '--autoplay-policy=no-user-gesture-required'] });
if (process.env.PHONE) await browser.addInitScript(() => {
  const real = Object.getOwnPropertyDescriptor(GPUAdapter.prototype, 'features').get;
  Object.defineProperty(GPUAdapter.prototype, 'features', { get() { return new Set([...real.call(this)].filter((name) => !name.startsWith('texture-compression-bc'))); } });
});
console.log(`load average ${os.loadavg().map((n) => n.toFixed(1)).join(' ')}, ${process.env.PHONE ? 'phone' : 'desktop'} form, build in ${process.env.OUT ?? 'dist'}`);
for (const visit of ['first', 'second']) {
  const page = await browser.newPage();
  let bytes = 0;
  page.on('response', async (r) => { bytes += (await r.body().catch(() => '')).length; if (r.status() >= 400) console.log(r.status(), r.url()); });
  page.on('console', (m) => { if (m.type() !== 'log' || process.env.ALL) console.log(m.type(), m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.log('error', e.message.slice(0, 300)));
  const start = performance.now();
  await page.goto('http://localhost:5197/');
  let last = '';
  let opened = false;
  const before = usage(device);
  let most = 0;
  const memory = [];
  const peak = setInterval(() => { const now = usage(device).page; most = Math.max(most, now); memory.push(Math.round(now)); }, 1000);
  for (;;) {
    const state = await page.evaluate(() => { const l = document.querySelector('#loading'); return l ? { open: l.dataset.open, part: l.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), failed: l.dataset.failed, text: l.querySelector('p').textContent } : null; });
    if (!state || state.failed) { if (state) console.log('FAILED', state.text); break; }
    if (state.open && !opened) {
      opened = true;
      console.log(`${visit} visit: the forest is seen after ${((performance.now() - start) / 1000).toFixed(1)} s`);
      for (let k = 0; k < 4; k++) { await page.waitForTimeout(2500); await page.screenshot({ timeout: 120000, path: `scratch/shots/overture-${k}.png` }).catch(() => {}); }
    }
    // The player presses the button as soon as it is there.
    if (await page.evaluate(() => { const l = document.querySelector('#loading'); return Boolean(l?.dataset.ready) && !l.querySelector('button').disabled; })) {
      console.log(`${((performance.now() - start) / 1000).toFixed(1)} s: the button is there`);
      await page.click('#loading button');
    }
    if (state.text !== last) { last = state.text; console.log(`${((performance.now() - start) / 1000).toFixed(1)} s: ${state.part} % ${state.text}`); }
    await page.waitForTimeout(100);
  }
  if (process.env.MEMORY) console.log(`MB in each second: ${memory.join(' ')}`);
  console.log(`${visit} visit: ${((performance.now() - start) / 1000).toFixed(1)} s, ${(bytes / 2 ** 20).toFixed(1)} MB downloaded, ${(usage(device).cpu - before.cpu).toFixed(0)} s of the processor, page at most ${most.toFixed(0)} MB`);
  // The entrance, with everything that the lion sneaks up on.
  await page.screenshot({ timeout: 120000, path: `scratch/shots/visit-${visit}-entrance.png` });
  if (visit === 'first') for (let k = 1; k < 8; k++) { await page.waitForTimeout(700); await page.screenshot({ timeout: 120000, path: `scratch/shots/visit-first-entrance-${k}.png` }); }
  await page.waitForTimeout(3000);
  // FOLLOW=240: the chase goes on while the other worlds are built. Pictures in a second, the longest one, and how many objects the device has.
  if (visit === 'first') for (let t = 0; t < Number(process.env.FOLLOW ?? 0); t += 20) {
    console.log(`play ${t} s:`, await page.evaluate(() => new Promise((done) => {
      const start = performance.now();
      let [count, longest, last] = [0, 0, start];
      const next = async (now) => {
        count++; longest = Math.max(longest, now - last); last = now;
        if (now - start < 20000) return requestAnimationFrame(next);
        const kept = (await (await caches.open('chase-objects')).keys()).length;
        done(`${(count / 20).toFixed(1)} pictures a second, longest ${longest.toFixed(0)} ms, ${kept} objects`);
      };
      requestAnimationFrame(next);
    })));
    await page.screenshot({ timeout: 120000, path: `scratch/shots/follow-${t}.png` });
  }
  if (process.env.FOLLOW && visit === 'first') console.log(`page at most ${most.toFixed(0)} MB with the chase`);
  clearInterval(peak);
  await page.screenshot({ timeout: 120000, path: `scratch/shots/visit-${visit}.png` });
  await page.close();
}
await browser.close();
await server.close();
fs.rmSync(device, { recursive: true, force: true });
process.exit(0);
