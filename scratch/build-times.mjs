// Where the time goes when the browser builds an object: shapes with small pictures, then sharp pictures, then our own part (cut leaves, thin ears, one piece).
//   node scratch/build-times.mjs forest-oak lion      (dev server of the working folder on PORT, default 5181)
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu'] });
const page = await browser.newPage();
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/package.json`);
for (const id of process.argv.slice(2)) console.log(id, await page.evaluate(async (wanted) => {
  const [{ CATALOGUE }, { Workshop }, { putTogether }] = await Promise.all(['catalogue', 'build/workshop', 'build/put-together'].map((name) => import(`/src/game/objects/${name}.ts`)));
  const s = (from) => ((performance.now() - from) / 1000).toFixed(1);
  const start = performance.now();
  const workshop = new Workshop({ hands: 1, painters: 2, packers: 2, painting: 2 });
  const making = workshop.make(CATALOGUE.find((one) => one.id === wanted), 'urgent');
  await making.first;
  const first = s(start);
  const pieces = await making.sharp;
  const sharp = s(start);
  workshop.close();
  const last = performance.now();
  const made = putTogether(pieces);
  return `shapes ${first} s, sharp ${sharp} s, then our own part ${s(last)} s, triangles ${made.head.levels.map(({ triangles }) => triangles).join(' ')}`;
}, id));
await browser.close();
