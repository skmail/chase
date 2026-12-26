// Saves what trim.ts gets for an object, so that it can be measured without a browser: node scratch/trim-input.mjs <folder> forest-oak
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const [folder, ...ids] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu'] });
const page = await browser.newPage();
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/package.json`);
for (const id of ids) {
  const text = await page.evaluate(async (wanted) => {
    const { CATALOGUE } = await import('/src/game/objects/catalogue.ts');
    const { createPackedWorld } = await import('/src/world-objects/pack/world.ts');
    const { createRecorder } = await import('/src/game/objects/build/recorder.ts');
    const { reachOf } = await import('/src/game/objects/levels.ts');
    const order = CATALOGUE.find((one) => one.id === wanted);
    const { object, preset, settings, seed } = order;
    const world = createPackedWorld(createRecorder(), { density: order.density, resolution: order.resolution, workers: 2 });
    const built = await Promise.all(order.levels.map((level) => { const { triangles, settings: own } = typeof level === 'number' ? { triangles: level, settings: {} } : level; return world.build({ object, preset, settings: { ...settings, ...own }, seed, triangles }); }));
    await Promise.all(built.map(({ sharp }) => sharp));
    const { near, next, far } = reachOf(order.id, [...built[0].min], [...built[0].max]);
    const ends = [near, next, next * 2, far];
    const pack = (view) => { const b = new Uint8Array(view.buffer, view.byteOffset, view.byteLength); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
    const out = [];
    built.forEach(({ parts }, level) => { for (const { info, corners, tints, indices, part, picture, holds } of parts) { const cover = picture.now?.cover; if (!info.leaves || !cover || !indices || holds) continue;
      out.push({ level, name: info.name, seen: { near: level === 0 ? 1.5 : ends[level - 1] * 0.88, far: level === built.length - 1 ? far : ends[level] }, count: info.indices, wide: indices.format, corners: pack(corners.data), tints: pack(tints.data), indices: pack(indices.buffer.data), part: pack(part.data), format: cover.format, size: cover.size, levels: cover.levels.map((l) => ({ ...l, data: pack(l.data) })) }); } });
    return JSON.stringify(out);
  }, id);
  fs.writeFileSync(`${folder}/trim-${id}.json`, text);
  console.log(id, (text.length / 2 ** 20).toFixed(1), 'MB');
}
await browser.close();
