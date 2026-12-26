// How smooth the camera is: the most that its speed (m/s) and its turn (radians in a second) change in one frame of 1/60 s, and how often the turn goes to and fro in a second.
import { Camera } from '../../src/engine/camera/camera.ts';
import { chaseCar } from '../../src/game/chase/chase-car.ts';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Chase } from '../../src/game/chase/chase.ts';
import { heightAt, wayX } from '../../src/game/world/land.ts';

const manifest = JSON.parse(readFileSync('public/world/manifest.json', 'utf8'));
const bones = (id: string) => { const file = gunzipSync(readFileSync(`public/world/${manifest[id]}`)); return JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString()).rig.skeleton; };
const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle') }, { wayX, height: heightAt });
const camera = new Camera();
let [last, speed]: number[][] = [[], []];
const names = ['x', 'height', 'way', 'yaw', 'pitch', 'roll'];
const most = names.map(() => [0, 0]);
const turns = names.map(() => 0);
let before: number[] = [];
const long = Number(process.argv[2] ?? 70);
for (let t = 0; t < long; t += 1 / 60) {
  chase.at(t);
  chaseCar(camera, chase);
  const now = [camera.position[0], camera.position[1], camera.position[2] + chase.s, camera.yaw, camera.pitch, camera.roll];
  const moved = last.length ? now.map((value, k) => (value - last[k]) * 60) : [];
  const push = speed.length ? moved.map((value, k) => value - speed[k]) : [];
  for (const [k, value] of push.entries()) {
    if (Math.abs(value) > most[k][0]) most[k] = [Math.abs(value), t];
    if (before.length && value * before[k] < 0) turns[k]++;
  }
  [last, speed, before] = [now, moved, push];
}
for (const [k, name] of names.entries()) console.log(`${name.padEnd(7)} most ${most[k][0].toFixed(4)} at ${most[k][1].toFixed(2)} s, changes direction ${(turns[k] / long).toFixed(2)} times in a second`);
