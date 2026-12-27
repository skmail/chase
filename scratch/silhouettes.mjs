// Traces the outlines of objects of the game as SVG paths, for the loading screen in index.html: node scratch/silhouettes.mjs <out.json>
// It shows each object in the studio from the side, once with and once without it, and follows the edge of the difference.
import fs from 'node:fs';
import { chromium } from 'playwright-core';

/** id, move, frames of one round, units of the longer side, tolerance in units, smallest hole in square units. */
const WANTED = [
  ['lion', 'Run', 12, 400, 0.9, 90], ['gazelle', 'Leap', 12, 400, 0.9, 60],
  ['forest-oak', null, 1, 400, 1.3, 30], ['forest-tall', null, 1, 400, 1.3, 30], ['forest-young', null, 1, 400, 1.3, 30], ['dead-tree', null, 1, 400, 1.2, 30], ['fern', null, 1, 400, 1.2, 40], ['forest-grass', null, 1, 400, 1.2, 60],
];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1696, height: 1000 } });
page.on('pageerror', (error) => console.log('ERROR', error.message));
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/studio/#lion`);
await page.waitForFunction(() => globalThis.film, null, { timeout: 400_000 });
const out = {};
for (const [id, move, frames, long, fine, hole] of WANTED) {
  await page.evaluate((to) => { film.loop.start(); location.hash = to; }, id);
  await page.waitForTimeout(900);
  await page.waitForFunction(() => !document.querySelector('#busy').hasAttribute('data-on'), null, { timeout: 200_000 });
  if (move) await page.evaluate((name) => { [...document.querySelectorAll('#moves button')].find((one) => one.textContent === name).click(); }, move);
  await page.waitForTimeout(1500);
  const { masks, width, height, seconds } = await page.evaluate(async ({ move, frames }) => {
    const { loop, orbit, scene, renderer } = film;
    loop.stop();
    orbit.isFree = false;
    const canvas = document.querySelector('#studio');
    const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', { willReadFrequently: true });
    const read = () => { copy.drawImage(canvas, 0, 0); return copy.getImageData(0, 0, canvas.width, canvas.height).data; };
    const key = Object.keys(renderer).find((one) => Array.isArray(renderer[one]) && renderer[one].some((d) => d.constructor.name === 'Floor'));
    const list = renderer[key];
    const floor = list.findIndex((d) => d.constructor.name === 'Floor');
    list.splice(floor, 1);
    const walk = scene.walk;
    const long = move ? walk.move(move).seconds : 1;
    const side = () => { Object.assign(orbit.wish, { aside: 0, up: -0.02 }); Object.assign(orbit.now, { aside: 0, up: -0.02 }); };
    const masks = [];
    let clock = 5000;
    // The clock stands while the empty picture is taken.
    for (let k = 0; k < 30; k++) { side(); loop.show(clock += long / 12); }
    for (let k = 0; k < frames; k++) {
      side();
      for (let j = 0; j < 4; j++) { side(); loop.show(clock += long / frames / 4); }
      const all = list.splice(0);
      list.push(...all);
      for (let j = 0; j < 3; j++) loop.show(clock);
      const seen = read().slice();
      list.splice(0);
      for (let j = 0; j < 3; j++) loop.show(clock);
      const empty = read().slice();
      list.push(...all);
      let bits = '';
      for (let i = 0; i < seen.length; i += 4) bits += Math.abs(seen[i] - empty[i]) + Math.abs(seen[i + 1] - empty[i + 1]) + Math.abs(seen[i + 2] - empty[i + 2]) > 60 ? '1' : '0';
      masks.push(bits);
    }
    location.hash = '';
    renderer[key].length = 0;
    return { masks, width: canvas.width, height: canvas.height, seconds: long };
  }, { move, frames });
  out[id] = traced(masks, { width, height, long, fine, hole });
  out[id].seconds = seconds;
  console.log(id, `${out[id].paths.join('').length} letters`, out[id].size.join('x'), seconds.toFixed(2), 's');
  await page.reload();
  await page.waitForFunction(() => globalThis.film, null, { timeout: 400_000 });
}
await browser.close();
fs.writeFileSync(process.argv[2], JSON.stringify(out));

/** All frames share one box, so that the body keeps its rise and fall. */
function traced(masks, { width, height, long, fine, hole }) {
  let [x0, y0, x1, y1] = [width, height, 0, 0];
  for (const mask of masks) for (let y = 0; y < height; y++) {
    const row = mask.slice(y * width, (y + 1) * width);
    const a = row.indexOf('1');
    if (a < 0) continue;
    x0 = Math.min(x0, a); x1 = Math.max(x1, row.lastIndexOf('1') + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
  }
  const scale = long / Math.max(x1 - x0, y1 - y0);
  const paths = masks.map((mask) => loops(mask, width, height).map((loop) => loop.map(([x, y]) => [(x - x0) * scale, (y - y0) * scale])).filter((loop) => Math.abs(area(loop)) > hole)
    .map((loop) => simple(loop, fine)).filter((loop) => loop.length > 2).map(text).join(''));
  return { paths, size: [Math.round((x1 - x0) * scale), Math.round((y1 - y0) * scale)] };
}
function area(loop) { return loop.reduce((sum, [x, y], k) => { const [a, b] = loop[(k + 1) % loop.length]; return sum + x * b - a * y; }, 0) / 2; }
/** The edges of the points, joined to closed lines. */
function loops(mask, width, height) {
  const on = (x, y) => x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x] === '1';
  const next = new Map();
  const add = (ax, ay, bx, by) => { const key = ay * (width + 1) + ax; if (!next.has(key)) next.set(key, []); next.get(key).push([bx, by]); };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (on(x, y)) {
    if (!on(x, y - 1)) add(x, y, x + 1, y);
    if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!on(x - 1, y)) add(x, y + 1, x, y);
  }
  const all = [];
  for (const [key, ends] of next) while (ends.length > 0) {
    const from = [key % (width + 1), Math.floor(key / (width + 1))];
    const loop = [from];
    let to = ends.pop();
    while (to[0] !== from[0] || to[1] !== from[1]) { loop.push(to); to = next.get(to[1] * (width + 1) + to[0]).pop(); }
    all.push(loop);
  }
  // The middles of the edges: no stairs.
  return all.map((loop) => loop.map(([x, y], k) => { const [a, b] = loop[(k + 1) % loop.length]; return [(x + a) / 2, (y + b) / 2]; }));
}
function simple(loop, fine) {
  let far = 0;
  for (let k = 1; k < loop.length; k++) if (Math.hypot(loop[k][0] - loop[0][0], loop[k][1] - loop[0][1]) > Math.hypot(loop[far][0] - loop[0][0], loop[far][1] - loop[0][1])) far = k;
  const keep = new Set([0, far]);
  const stack = [[0, far], [far, loop.length]];
  while (stack.length > 0) {
    const [a, b] = stack.pop();
    const [p, q] = [loop[a], loop[b % loop.length]];
    const wide = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    let [most, at] = [fine, -1];
    for (let k = a + 1; k < b; k++) { const off = Math.abs((q[0] - p[0]) * (loop[k][1] - p[1]) - (q[1] - p[1]) * (loop[k][0] - p[0])) / wide; if (off > most) [most, at] = [off, k]; }
    if (at > 0) { keep.add(at); stack.push([a, at], [at, b]); }
  }
  return [...keep].sort((a, b) => a - b).map((k) => loop[k]);
}
function text(loop) {
  const points = loop.map(([x, y]) => [Math.round(x), Math.round(y)]);
  let line = `M${points[0]}l`;
  for (let k = 1; k < points.length; k++) line += `${k > 1 ? ' ' : ''}${points[k][0] - points[k - 1][0]},${points[k][1] - points[k - 1][1]}`;
  return `${line}z`.replace(/,-/g, '-').replace(/ -/g, '-');
}
