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
    const { Workshop } = await import('/src/game/objects/build/workshop.ts');
    const { reachOf } = await import('/src/game/objects/levels.ts');
    const order = CATALOGUE.find((one) => one.id === wanted);
    const workshop = new Workshop({ hands: 1, painters: 2, packers: 2, painting: 2 });
    const { levels: built, surfaces } = await workshop.make(order, 'urgent').sharp;
    workshop.close();
    const { near, next, far } = reachOf(order.id, [...built[0].min], [...built[0].max]);
    const ends = [near, next, next * 2, far];
    const pack = (view) => { const b = new Uint8Array(view.buffer, view.byteOffset, view.byteLength); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
    const out = [];
    built.forEach(({ parts }, level) => { for (const { name, leaves, count, corners, tints, indices, numbers, holds, surface } of parts) { const { cover } = surfaces[surface]; if (!leaves || !cover || !indices || holds) continue;
      const side = (k) => Math.max(cover.size >> k, 4);
      out.push({ level, name, seen: { near: level === 0 ? 1.5 : ends[level - 1] * 0.88, far: level === built.length - 1 ? far : ends[level] }, count, wide: indices instanceof Uint16Array ? 'uint16' : 'uint32', corners: pack(corners), tints: pack(tints), indices: pack(indices), part: pack(numbers), format: 'bc4-r-unorm', size: [cover.size, cover.size], levels: cover.levels.map((data, k) => ({ bytesPerRow: side(k) * 2, size: [side(k), side(k)], data: pack(data) })) }); } });
    return JSON.stringify(out);
  }, id);
  fs.writeFileSync(`${folder}/trim-${id}.json`, text);
  console.log(id, (text.length / 2 ** 20).toFixed(1), 'MB');
}
await browser.close();
