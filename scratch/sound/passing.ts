// Which trees and rocks pass the camera of the film, at how many metres, and how high the camera is: bun scratch/sound/passing.ts <until second> <metres>
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Camera } from '../../src/engine/camera/camera.ts';
import { chaseCar } from '../../src/game/chase/chase-car.ts';
import { Chase } from '../../src/game/chase/chase.ts';
import { CATALOGUE } from '../../src/game/objects/catalogue.ts';
import { makeChunk, THING_FLOATS } from '../../src/game/world/chunk-job.ts';
import { CHUNK, heightAt, wayX } from '../../src/game/world/land.ts';

const [until, reach] = process.argv.slice(2).map(Number);
const names = JSON.parse(fs.readFileSync('.baked/manifest.json', 'utf8'));
const bones = (id: string) => { const b = zlib.gunzipSync(fs.readFileSync(`.baked/${names[id]}`)); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()).rig.skeleton; };
const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle'), cub: bones('cub') }, { wayX, height: heightAt });
const camera = new Camera();
const things: { id: string; x: number; s: number; size: number; near: number; at: number }[] = [];
for (let chunk = 0; chunk < (until * 12) / CHUNK + 1; chunk++) {
  const { things: all, count } = makeChunk({ chunk, stays: [] });
  for (let i = 0; i < count; i++) { const o = i * THING_FLOATS; const { id } = CATALOGUE[Math.floor(all[o + 7])]; if (/oak|tall|young|acacia|mangrove|willow|dead-tree|rock|stack|wall|log/.test(id)) things.push({ id, x: all[o], s: chunk * CHUNK - all[o + 2], size: all[o + 3], near: 99, at: 0 }); }
}
const highs: number[] = [];
for (let t = 8; t < until; t += 0.05) {
  chase.at(t); chaseCar(camera, chase);
  const [x, y, z] = camera.position;
  if (Math.round(t * 20) % 20 === 0) highs.push(y - heightAt(x, -z));
  for (const one of things) { const far = Math.hypot(one.x - x, one.s + z); if (far < one.near) { one.near = far; one.at = t; } }
}
highs.sort((a, b) => a - b);
console.log('camera over the ground', [0.05, 0.5, 0.95].map((p) => highs[Math.floor(p * highs.length)].toFixed(1)).join(' '));
const close = things.filter(({ near }) => near < reach).sort((a, b) => a.at - b.at);
console.log(close.length, 'things', close.map(({ id, near, at, size }) => `${at.toFixed(1)}:${id}*${size.toFixed(1)} ${near.toFixed(1)}m`).join(', '));
const behind: number[] = [];
for (let t = 8; t < until; t += 0.5) { chase.at(t); chaseCar(camera, chase); behind.push(chase.s + camera.position[2]); }
behind.sort((a, b) => a - b);
console.log('camera behind the story, m', [0, 0.05, 0.5, 0.95, 1].map((p) => behind[Math.min(Math.floor(p * behind.length), behind.length - 1)].toFixed(1)).join(' '));
