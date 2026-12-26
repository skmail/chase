// Where the time goes when the browser builds an object: shapes, then sharp pictures, then our own part (cut leaves, thin ears, one piece).
//   node scratch/build-times.mjs forest-oak lion      (dev server of the working folder on PORT, default 5181)
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu'] });
const page = await browser.newPage();
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/package.json`);
for (const id of process.argv.slice(2)) console.log(id, await page.evaluate(async (wanted) => {
  const { CATALOGUE } = await import('/src/game/objects/catalogue.ts');
  const { createPackedWorld } = await import('/src/world-objects/pack/world.ts');
  const { createRecorder } = await import('/src/game/objects/build/recorder.ts');
  const { buildObject } = await import('/src/game/objects/build/build-object.ts');
  const order = CATALOGUE.find((one) => one.id === wanted);
  const { object, preset, settings, seed, moves } = order;
  const s = (from) => ((performance.now() - from) / 1000).toFixed(1);
  const start = performance.now();
  const world = createPackedWorld(createRecorder(), { density: order.density, resolution: order.resolution, workers: 2 });
  const each = [];
  const built = await Promise.all(order.levels.map(async (level) => {
    const { triangles, settings: own } = typeof level === 'number' ? { triangles: level, settings: {} } : level;
    const one = await world.build({ object, preset, settings: { ...settings, ...own }, seed, triangles, ...(moves && { moves }) });
    each.push(`${one.triangles}:${s(start)}`); return one;
  }));
  const shapes = s(start);
  await Promise.all(built.map(({ sharp }) => sharp));
  const sharp = s(start);
  world.close();
  const again = performance.now();
  await buildObject(order);
  return `shapes ${shapes} s (${each.join(' ')}), sharp ${sharp} s, whole ${s(again)} s`;
}, id));
await browser.close();
