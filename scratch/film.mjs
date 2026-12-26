// A film of the running game, picture by picture, with its sound. Each piece is from..to in seconds of the watcher.
//   node scratch/film.mjs <file.mp4> <from..to>...      PLAY="right:14-15,leap:16" leads the lion, see player.js. FPS=120: so many pictures a second
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const [file, ...pieces] = process.argv.slice(2);
const FPS = Number(process.env.FPS ?? 30);
const work = fs.mkdtempSync(path.join(process.env.WORK ?? '/tmp', 'film-'));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
process.on('uncaughtException', async (error) => { console.error(error.message); await browser.close(); process.exit(1); });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (error) => console.error(error.message));
// Somebody can save a file while the film is made: the page must not load again.
await page.routeWebSocket(/.*/, () => {});
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/`);
await page.waitForFunction(() => !document.querySelector('#loading') || document.querySelector('#loading').dataset.failed, null, { timeout: 600_000 });
await page.evaluate(async (list) => { chase.loop.stop(); window.play = (await import('/scratch/player.js')).player(list); }, process.env.PLAY ?? '');
const made = [];
for (const [k, piece] of pieces.entries()) {
  const [from, to] = piece.split('..').map(Number);
  const picture = path.join(work, `${k}.mp4`);
  const film = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '19', '-preset', 'medium', '-pix_fmt', 'yuv420p', picture], { stdio: ['pipe', 'inherit', 'inherit'] });
  await page.evaluate(async ({ at, fps }) => { await chase.landAt(at); chase.loop.show(at - 1 / fps); }, { at: from, fps: FPS });
  const count = Math.round((to - from) * FPS);
  for (let i = 0; i < count; i += 6) {
    const pictures = await page.evaluate(async ({ start, many, fps }) => {
      const out = [];
      for (let j = 0; j < many; j++) {
        play(chase.hand, start + j / fps);
        // All land that this moment needs, so that nothing depends on how fast this machine is.
        await chase.landAt(start + j / fps);
        chase.loop.show(start + j / fps);
        out.push(document.querySelector('#game').toDataURL('image/jpeg', 0.95).split(',')[1]);
      }
      return out;
    }, { start: from + i / FPS, many: Math.min(6, count - i), fps: FPS });
    for (const text of pictures) if (!film.stdin.write(Buffer.from(text, 'base64'))) await new Promise((done) => { film.stdin.once('drain', done); });
  }
  film.stdin.end();
  await new Promise((done) => { film.on('close', done); });
  made.push({ picture, from, seconds: count / FPS });
  console.log(`piece ${piece} done`);
}
await browser.close();
const joined = [];
for (const [k, { picture, from, seconds }] of made.entries()) {
  const sound = path.join(work, `${k}.wav`);
  execFileSync('node', ['scratch/sound/render.mjs', String(from), String(seconds), sound], { stdio: 'inherit' });
  const both = path.join(work, `${k}-both.mp4`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', picture, '-i', sound, '-af', `afade=t=in:d=0.25,afade=t=out:st=${seconds - 0.25}:d=0.25`, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', both]);
  joined.push(`file '${both}'`);
}
fs.writeFileSync(path.join(work, 'list.txt'), joined.join('\n'));
fs.mkdirSync(path.dirname(file), { recursive: true });
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(work, 'list.txt'), '-c', 'copy', '-movflags', '+faststart', file]);
console.log(file, (fs.statSync(file).size / 2 ** 20).toFixed(1), 'MB');
