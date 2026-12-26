// Does an object pop when its sharp pictures come? The same moment of the chase, in one still picture: with small pictures, right after the change, and when it is sharp.
//   node scratch/sharpen.mjs <second> forest-oak fern      (dev server of the working folder on PORT, default 5181; the objects must be baked)
import { chromium } from 'playwright-core';
const [second, ...ids] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('error', e.message));
await page.route('**/src/main.ts*', async (route) => { const answer = await route.fetch(); await route.fulfill({ response: answer, body: (await answer.text()).replace('Object.assign(globalThis, { chase: {', 'Object.assign(globalThis, { chase: { get scene() { return scene; },') }); });
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 120000 });
console.log(await page.evaluate(async ([at, wanted]) => {
  const { scene, loop } = chase;
  loop.stop();
  const [{ CATALOGUE }, { Workshop }, { putTogether }] = await Promise.all(['catalogue', 'build/workshop', 'build/put-together'].map((name) => import(`/src/game/objects/${name}.ts`)));
  const workshop = new Workshop({ hands: 2, painters: 2, packers: 2, painting: 2 });
  const made = await Promise.all(wanted.map((id) => { const making = workshop.make(CATALOGUE.find((one) => one.id === id), 'normal'); return Promise.all([making.first, making.sharp]); }));
  workshop.close();
  await scene.landAt(at);
  const canvas = document.querySelector('#game');
  const view = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', { willReadFrequently: true });
  const shot = () => { for (let k = 0; k < 6; k++) loop.show(at); view.drawImage(canvas, 0, 0); return view.getImageData(0, 0, canvas.width, canvas.height).data; };
  const bring = (which) => { for (const pair of made) scene.sharpen(putTogether(pair[which])); while (scene.coming.length > 0) loop.show(at); };
  const apart = (a, b) => { const all = []; for (let i = 0; i < a.length; i += 4) all.push((Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3); const mean = all.reduce((x, y) => x + y, 0) / all.length; all.sort((x, y) => x - y); return `mean ${mean.toFixed(2)}, 99 of 100 points under ${all[Math.floor(all.length * 0.99)].toFixed(0)}`; };
  const still = apart(shot(), shot());
  bring(0);
  const small = shot();
  bring(1);
  const changed = shot();
  await new Promise((done) => setTimeout(done, 3500));
  const sharp = shot();
  return [`of 255. nothing changed: ${still}`, `the change itself: ${apart(small, changed)}`, `small to sharp in all: ${apart(small, sharp)}`].join('\n');
}, [Number(second), ids]));
await browser.close();
