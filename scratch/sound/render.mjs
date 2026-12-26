// The sound of the game as a file, computed without a loudspeaker: node scratch/sound/render.mjs <from second> <seconds> <file.wav>
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const [from, long, file] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
process.on('uncaughtException', async (error) => { console.error(error.message); await browser.close(); process.exit(1); });
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(error.message));
await page.route('**/quiet.html', (route) => route.fulfill({ contentType: 'text/html', body: '<title>sound</title>' }));
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/quiet.html`);
const base64 = await page.evaluate(async ({ from, long, list, manifest, solo }) => {
  // SOLO=river,leaves: all other sounds are silent.
  const only = (files) => (solo ? Object.fromEntries(Object.entries(files).map(([name, buffer]) => [name, solo.split(',').some((one) => name.startsWith(one)) ? buffer : new AudioBuffer({ length: buffer.length, sampleRate: buffer.sampleRate })])) : files);
  const play = (await import('/scratch/player.js')).player(list);
  const [{ AudioOut }, { makeEcho }, { Camera }, { ChaseSound, ECHOES, readSounds }, { Chase }, { chaseCar }, { heightAt, wayX }, { unpackBaked }] = await Promise.all(
    ['engine/audio/audio-out', 'engine/audio/echo', 'engine/camera/camera', 'game/sound/chase-sound', 'game/chase/chase', 'game/chase/chase-car', 'game/world/land', 'game/objects/baked-file'].map((path) => import(`/src/${path}.ts`)));
  const bones = async (id) => (await unpackBaked(new Uint8Array(await (await fetch(`/baked/${manifest[id]}`)).arrayBuffer()))).head.rig.skeleton;
  const chase = new Chase({ lion: await bones('lion'), lioness: await bones('lioness'), gazelle: await bones('gazelle'), cub: await bones('cub') }, { wayX, height: heightAt });
  const context = new OfflineAudioContext(2, long * 48000, 48000);
  const sound = new ChaseSound(new AudioOut(context, 0.62), only(await readSounds(context)), { echoes: ECHOES.map((echo) => makeEcho({ ...echo, rate: 48000 })), chase });
  const camera = new Camera();
  const frame = (t) => { play(chase.hand, from + t); chase.at(from + t); chaseCar(camera, chase); sound.at(from + t, chase, camera); };
  frame(0);
  for (let t = 1 / 60; t < long - 0.02; t += 1 / 60) void context.suspend(t).then(() => { frame(t); return context.resume(); });
  const made = await context.startRendering();
  const [left, right] = [made.getChannelData(0), made.getChannelData(1)];
  const wav = new DataView(new ArrayBuffer(44 + left.length * 4));
  const word = (at, text) => [...text].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); wav.setUint32(4, 36 + left.length * 4, true); word(8, 'WAVEfmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 2, true);
  wav.setUint32(24, 48000, true); wav.setUint32(28, 192000, true); wav.setUint16(32, 4, true); wav.setUint16(34, 16, true); word(36, 'data'); wav.setUint32(40, left.length * 4, true);
  for (let i = 0; i < left.length; i++) { wav.setInt16(44 + i * 4, Math.max(-1, Math.min(1, left[i])) * 32767, true); wav.setInt16(46 + i * 4, Math.max(-1, Math.min(1, right[i])) * 32767, true); }
  const blob = new Blob([wav]);
  return await new Promise((done) => { const reader = new FileReader(); reader.onload = () => done(reader.result.split(',')[1]); reader.readAsDataURL(blob); });
}, { from, long, list: process.env.PLAY ?? '', solo: process.env.SOLO ?? '', manifest: JSON.parse(fs.readFileSync('.baked/manifest.json', 'utf8')) });
fs.writeFileSync(file, Buffer.from(base64, 'base64'));
await browser.close();
