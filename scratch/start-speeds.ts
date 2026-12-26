// Speeds in the first seconds of the run, in metres each second: of the lion, the gazelle and the camera, and the strides of the lion each second.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Camera } from '../src/engine/camera/camera.ts';
import { chaseCar } from '../src/game/chase/chase-car.ts';
import { Chase } from '../src/game/chase/chase.ts';
import { entranceCamera } from '../src/game/chase/entrance.ts';
import { heightAt } from '../src/game/world/land.ts';
import { wayX } from '../src/game/world/way.ts';
const folder = new URL('../.baked/', import.meta.url);
const names = JSON.parse(fs.readFileSync(new URL('manifest.json', folder), 'utf8'));
const bones = (id: string) => { const b = zlib.gunzipSync(fs.readFileSync(new URL(names[id], folder))); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()).rig.skeleton; };
const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle'), cub: bones('cub') }, { wayX, height: heightAt });
const camera = new Camera();
const at = (t: number) => { chase.at(t); chaseCar(camera, chase); entranceCamera(camera, chase); return { lion: chase.lion.s, gazelle: chase.gazelle.s, camera: -camera.position[2], creeps: chase.male.creeps, fov: camera.fov }; };
console.log('  time   lion  gazelle  camera | lion ahead of camera, gap, creeps, lens');
for (let t = 5; t < 12; t += 0.2) {
  const [a, b] = [at(t), at(t + 0.05)];
  const v = (k: 'lion' | 'gazelle' | 'camera') => ((b[k] - a[k]) / 0.05).toFixed(1).padStart(6);
  console.log(t.toFixed(1).padStart(6), v('lion'), v('gazelle'), v('camera'), '|', (a.lion - a.camera).toFixed(1).padStart(5), (a.gazelle - a.lion).toFixed(1), a.creeps.toFixed(2), a.fov.toFixed(2));
}
