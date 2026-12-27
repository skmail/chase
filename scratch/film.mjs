// A film of the running game, picture by picture, with its sound: one take, from..to in seconds of the watcher.
//   node scratch/film.mjs <file.mp4> <from..to>      PLAY="right:14-15,leap:16" leads the lion, see player.js. FPS=120: so many pictures a second
//   SIZE=3840x2160. JOBS=3: so many browsers record at the same time, each its own part. RATE=80M: bits a second. WORK: folder for the parts; a part that is there is not made again.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const [file, piece] = process.argv.slice(2);
const [from, to] = piece.split('..').map(Number);
const FPS = Number(process.env.FPS ?? 30);
const [width, height] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);
/** Seconds of one part, and the pictures before it that are shown but not kept, so that all that needs earlier pictures is there. */
const PART = 5;
const WARM = 60;
/** The film of the game begins here. */
const START = -7.7;
const work = process.env.WORK ?? fs.mkdtempSync('/tmp/film-');
fs.mkdirSync(work, { recursive: true });

const parts = Array.from({ length: Math.ceil((to - from) / PART) }, (_, k) => ({ picture: path.join(work, `${String(k).padStart(3, '0')}.mp4`), first: k * PART * FPS, count: Math.round((Math.min(to, from + (k + 1) * PART) - from - k * PART) * FPS) }));
const open = parts.filter(({ picture }) => !fs.existsSync(picture));

/** A browser that records parts until none is open. When its graphics device is lost, the part goes back into the row and a new browser takes over. */
async function record() {
  for (let tries = 0; open.length > 0; tries++) {
    if (tries === 8) throw new Error('the graphics device was lost too often');
    const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
    let part;
    try {
      const page = await browser.newPage({ viewport: { width, height } });
      const wrong = [];
      page.on('pageerror', (error) => wrong.push(error.message));
      page.on('console', (line) => { if (line.type() === 'error' || /reference no longer|device.*lost/i.test(line.text())) wrong.push(line.text()); });
      // Somebody can save a file while the film is made: the page must not load again.
      await page.routeWebSocket(/.*/, () => {});
      await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
      await page.waitForFunction(() => !document.querySelector('#loading') || document.querySelector('#loading').dataset.failed, null, { timeout: 600_000 });
      await page.evaluate(async (list) => { chase.loop.stop(); window.player = (await import('/scratch/player.js')).player; window.list = list; }, process.env.PLAY ?? '');
      wrong.length = 0;
      while ((part = open.shift())) await recordPart(page, part, wrong);
    } catch (error) {
      console.error(`${part ? path.basename(part.picture) : 'start'} again: ${error.message.split('\n')[0]}`);
      if (part) open.unshift(part);
    } finally { await browser.close(); }
  }
}

async function recordPart(page, { picture, first, count }, wrong) {
  const begun = Date.now();
  const half = `${picture}.part.mp4`;
  const film = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'hevc_videotoolbox', '-b:v', process.env.RATE ?? '40M', '-tag:v', 'hvc1',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', half], { stdio: ['pipe', 'inherit', 'inherit'] });
  await page.evaluate(async ({ from, first, fps, warm, start }) => {
    window.play = player(list);
    for (let i = first - warm; i < first; i++) {
      const at = Math.max(from + i / fps, start);
      play(chase.hand, at);
      await chase.landAt(at);
      chase.loop.show(at);
    }
  }, { from, first, fps: FPS, warm: WARM, start: START });
  for (let i = 0; i < count; i += 4) {
    const pictures = await page.evaluate(async ({ from, start, many, fps }) => {
      const out = [];
      for (let j = start; j < start + many; j++) {
        play(chase.hand, from + j / fps);
        // All land that this moment needs, so that nothing depends on how fast this machine is.
        await chase.landAt(from + j / fps);
        chase.loop.show(from + j / fps);
        out.push(document.querySelector('#game').toDataURL('image/jpeg', 0.97).split(',')[1]);
      }
      return out;
    }, { from, start: first + i, many: Math.min(4, count - i), fps: FPS });
    if (wrong.length > 0) { film.stdin.end(); throw new Error(wrong[0]); }
    for (const text of pictures) if (!film.stdin.write(Buffer.from(text, 'base64'))) await new Promise((done) => { film.stdin.once('drain', done); });
  }
  film.stdin.end();
  const code = await new Promise((done) => { film.on('close', done); });
  if (code !== 0) throw new Error(`ffmpeg ended with ${code}`);
  fs.renameSync(half, picture);
  console.log(`${path.basename(picture)}: ${count} pictures in ${((Date.now() - begun) / 1000).toFixed(0)} s, ${open.length} parts open`);
}

await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 1) }, async (_, k) => {
  // One after the other: a browser needs the most memory while it loads.
  await new Promise((done) => { setTimeout(done, k * 25_000); });
  await record();
}));
const sound = path.join(work, 'sound.wav');
const seconds = to - from;
if (!fs.existsSync(sound)) execFileSync('node', ['scratch/sound/render.mjs', String(from), String(seconds), sound], { stdio: 'inherit' });
fs.writeFileSync(path.join(work, 'list.txt'), parts.map(({ picture }) => `file '${picture}'`).join('\n'));
fs.mkdirSync(path.dirname(file), { recursive: true });
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(work, 'list.txt'), '-i', sound, '-af', `afade=t=in:d=0.25,afade=t=out:st=${seconds - 2.5}:d=2.5`, '-c:v', 'copy', '-tag:v', 'hvc1', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', file]);
console.log(file, (fs.statSync(file).size / 2 ** 20).toFixed(1), 'MB');
