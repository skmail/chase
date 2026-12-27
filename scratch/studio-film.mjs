// A film of the studio page: each object turns for 3 seconds, and each animal begins a move after the first one. node scratch/studio-film.mjs <file.mp4> [id...]
//   SCALE=3: points of the film for each point of a page of 1280x720. FPS=60. RATE=50M. WORK: folder for the parts; a part that is there is not made again.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const [file, ...asked] = process.argv.slice(2);
const IDS = asked.length > 0 ? asked : ['lion', 'forest-oak', 'elephant', 'glow-blue', 'zebra', 'red-bridge', 'eagle', 'fern', 'stag', 'acacia', 'fox', 'glow-bell', 'heron', 'gazelle', 'duck', 'mangrove', 'crow', 'hare', 'ancient-oak', 'cub'];
const [SCALE, FPS] = [Number(process.env.SCALE ?? 3), Number(process.env.FPS ?? 60)];
const [LONG, WARM] = [3, 40];
/** Radians: from the side, past the face. */
const TURN = [-0.6, 1.3];
/** What an animal does first, and what then. */
const MOVES = {
  lion: ['Stand', 'Run'], elephant: ['Walk', 'Raise trunk'], zebra: ['Look around', 'Gallop'], eagle: ['Soar', 'Flap'], stag: ['Look around', 'Leap'], fox: ['Look around', 'Run'],
  heron: ['Idle', 'Fly'], gazelle: ['Look around', 'Leap'], duck: ['Swim', 'Flap'], crow: ['Idle', 'Fly'], hare: ['Alert', 'Run'], cub: ['Stand', 'Run'],
};
/** Seconds after which the second move begins. */
const CUE = 0.9;
const press = (move) => page.evaluate((name) => { [...document.querySelectorAll('#moves button')].find((one) => one.textContent === name).click(); }, move);
const work = process.env.WORK ?? fs.mkdtempSync('/tmp/studio-film-');
fs.mkdirSync(work, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: SCALE });
const wrong = [];
page.on('pageerror', (error) => wrong.push(error.message));
page.on('console', (line) => { if (line.type() === 'error') wrong.push(line.text()); });
await page.routeWebSocket(/.*/, () => {});
// This size does not know the scale of a page that Playwright sets. Without it the renderer uses devicePixelRatio, as in Safari.
await page.addInitScript(() => { delete ResizeObserverEntry.prototype.devicePixelContentBoxSize; });
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/studio/#${IDS[0]}`);
await page.waitForFunction(() => globalThis.film, null, { timeout: 400_000 });
// The page around the picture is one still with a hole, so each picture comes straight from the canvas.
await page.addStyleTag({ content: 'html,body,main{background:transparent!important} nav,aside{background:var(--back)} canvas{visibility:hidden;transition:none!important} nav,aside{scrollbar-width:none!important}' });
const parts = [];
for (const [k, id] of IDS.entries()) {
  const part = path.join(work, `${String(k).padStart(2, '0')}-${id}.mp4`);
  parts.push(part);
  if (fs.existsSync(part)) continue;
  await page.evaluate((to) => { film.loop.start(); location.hash = to; }, id);
  await page.waitForTimeout(700);
  await page.waitForFunction(() => !document.querySelector('#busy').hasAttribute('data-on'), null, { timeout: 200_000 });
  await page.waitForTimeout(500);
  const moves = MOVES[id];
  const [still, after] = [path.join(work, `${id}.png`), path.join(work, `${id}-after.png`)];
  if (moves) await press(moves[1]);
  await page.screenshot({ path: after, omitBackground: true });
  if (moves) await press(moves[0]);
  await page.screenshot({ path: still, omitBackground: true });
  const left = await page.evaluate(() => { film.loop.stop(); film.orbit.isFree = false; return document.querySelector('canvas').getBoundingClientRect().x; });
  const all = LONG * FPS;
  const film = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-i', still, '-i', after, '-filter_complex',
    `[0]format=gbrp,fade=in:0:${Math.round(FPS * 0.18)}:color=0x10150f,fade=out:${all - Math.round(FPS * 0.12)}:${Math.round(FPS * 0.12)}:color=0x10150f,pad=${1280 * SCALE}:${720 * SCALE}:${left * SCALE}:0:0x10150f[a];[a][1]overlay=format=gbrp:enable='lt(n,${CUE * FPS})'[b];[b][2]overlay=format=gbrp:enable='gte(n,${CUE * FPS})',scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`,
    '-c:v', 'hevc_videotoolbox', '-b:v', process.env.RATE ?? '50M', '-tag:v', 'hvc1', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', `${part}.half.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = -WARM; i < all; i += 4) {
    const pictures = await page.evaluate(({ i, all, fps, turn: [from, to], begin, cue, move }) => {
      const out = [];
      for (let j = i; j < Math.min(i + 4, all); j++) {
        if (move && j === cue) [...document.querySelectorAll('#moves button')].find((one) => one.textContent === move).click();
        const { wish, now } = film.orbit;
        wish.aside = now.aside = from + (to - from) * (j / all);
        film.loop.show(begin + j / fps);
        if (j >= 0) out.push(document.querySelector('canvas').toDataURL('image/jpeg', 0.97).split(',')[1]);
      }
      return out;
    }, { i, all, fps: FPS, turn: TURN, begin: 1000 + k * 10, cue: CUE * FPS, move: moves?.[1] });
    for (const text of pictures) if (!film.stdin.write(Buffer.from(text, 'base64'))) await new Promise((done) => { film.stdin.once('drain', done); });
  }
  film.stdin.end();
  if (await new Promise((done) => { film.on('close', done); }) !== 0 || wrong.length > 0) throw new Error(wrong[0] ?? 'ffmpeg failed');
  fs.renameSync(`${part}.half.mp4`, part);
  console.log(id);
}
await browser.close();
fs.writeFileSync(path.join(work, 'list.txt'), parts.map((part) => `file '${part}'`).join('\n'));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(work, 'list.txt'), '-c', 'copy', '-tag:v', 'hvc1', '-movflags', '+faststart', file]);
console.log(file, (fs.statSync(file).size / 2 ** 20).toFixed(1), 'MB');
