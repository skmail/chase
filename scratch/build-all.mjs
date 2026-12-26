// How long each object takes to build in the browser, one after the other, the slowest first: node scratch/build-all.mjs [id ...]
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu'] });
const page = await browser.newPage();
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/package.json`);
const ids = process.argv.length > 2 ? process.argv.slice(2) : await page.evaluate(async () => (await import('/src/game/objects/catalogue.ts')).CATALOGUE.map(({ id }) => id));
const all = [];
for (const id of ids) {
  const seconds = await page.evaluate(async (wanted) => {
    const [{ CATALOGUE }, { buildObject }] = await Promise.all([import('/src/game/objects/catalogue.ts'), import('/src/game/objects/build/build-object.ts')]);
    const start = performance.now();
    await buildObject(CATALOGUE.find((one) => one.id === wanted));
    return (performance.now() - start) / 1000;
  }, id);
  all.push([seconds, id]);
  console.log(`${seconds.toFixed(1)} ${id}`);
}
await browser.close();
all.sort((a, b) => b[0] - a[0]);
console.log('sum', all.reduce((sum, [seconds]) => sum + seconds, 0).toFixed(0), 's; slowest:', all.slice(0, 15).map(([seconds, id]) => `${id} ${seconds.toFixed(0)}`).join(', '));
