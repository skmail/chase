// What pushes the camera along the way in the run out of the pounce: the largest change of its speed in a frame, and the parts of it.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Camera } from '../src/engine/camera/camera.ts';
import { chaseCar } from '../src/game/chase/chase-car.ts';
import { Chase } from '../src/game/chase/chase.ts';
import { BEGIN, CHARGE, POUNCE } from '../src/game/chase/entrance-times.ts';
import { entranceCamera } from '../src/game/chase/entrance.ts';
import { heightAt } from '../src/game/world/land.ts';
import { wayX } from '../src/game/world/way.ts';
const names = JSON.parse(fs.readFileSync(new URL('../.baked/manifest.json', import.meta.url), 'utf8'));
const bones = (id: string) => { const b = zlib.gunzipSync(fs.readFileSync(new URL(`../.baked/${names[id]}`, import.meta.url))); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()).rig.skeleton; };
const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle'), cub: bones('cub') }, { wayX, height: heightAt });
const camera = new Camera();
const at = (t: number) => { chase.at(t); chaseCar(camera, chase); const car = -camera.position[2]; entranceCamera(camera, chase); return [-camera.position[2], car, chase.lion.s, chase.s, Math.sin(chase.lion.yaw), Math.cos(chase.lion.yaw)]; };
const h = 1 / 60;
console.log('pounce', POUNCE, 'charge', CHARGE, 'begin', BEGIN.toFixed(2));
for (let t = POUNCE - 0.1; t < BEGIN + 1.5; t += 0.1) { const [a, b, c] = [at(t - h), at(t), at(t + h)]; console.log(t.toFixed(2), a.map((v, k) => ((c[k] - 2 * b[k] + v) * 60).toFixed(3)).join('  ')); }
