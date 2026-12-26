// What a player gets: the production build in a browser with an empty device, then a second visit. Seconds until the first picture, what was downloaded, and errors.
//   bun run build && node scratch/first-visit.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
const server = await preview({ preview: { port: 5197, strictPort: true }, logLevel: 'error' });
const device = fs.mkdtempSync(path.join(os.tmpdir(), 'visit-'));
const browser = await chromium.launchPersistentContext(device, { channel: 'chromium', headless: true, viewport: { width: 1280, height: 720 }, args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu', '--autoplay-policy=no-user-gesture-required'] });
for (const visit of ['first', 'second']) {
  const page = await browser.newPage();
  let bytes = 0;
  page.on('response', async (r) => { bytes += (await r.body().catch(() => '')).length; if (r.status() >= 400) console.log(r.status(), r.url()); });
  page.on('console', (m) => { if (m.type() !== 'log' || process.env.ALL) console.log(m.type(), m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.log('error', e.message.slice(0, 300)));
  const start = performance.now();
  await page.goto('http://localhost:5197/');
  let last = '';
  for (;;) {
    const state = await page.evaluate(() => { const l = document.querySelector('#loading'); return l ? { part: l.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), failed: l.dataset.failed, text: l.querySelector('p').textContent } : null; });
    if (!state || state.failed) { if (state) console.log('FAILED', state.text); break; }
    const minute = Math.floor((performance.now() - start) / 20000);
    if (`${minute}` !== last) { last = `${minute}`; console.log(`${((performance.now() - start) / 1000).toFixed(0)} s: ${state.part} % ${state.text}`); await page.screenshot({ path: 'scratch/shots/visit-loading.png' }); }
    await page.waitForTimeout(500);
  }
  console.log(`${visit} visit: ${((performance.now() - start) / 1000).toFixed(1)} s, ${(bytes / 2 ** 20).toFixed(1)} MB downloaded`);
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
    await page.screenshot({ path: `scratch/shots/follow-${t}.png` });
  }
  await page.screenshot({ path: `scratch/shots/visit-${visit}.png` });
  await page.close();
}
await browser.close();
await server.close();
fs.rmSync(device, { recursive: true, force: true });
process.exit(0);
