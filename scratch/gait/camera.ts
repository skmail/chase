// The hardest change of speed of the camera in the entrance, in metres a second in one picture (the limit of the test is 0.12):   bun scratch/gait/camera.ts
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Camera } from '../../src/engine/camera/camera.ts';
import { chaseCar } from '../../src/game/chase/chase-car.ts';
import { Chase } from '../../src/game/chase/chase.ts';
import { entranceCamera } from '../../src/game/chase/entrance.ts';
import { heightAt, wayX } from '../../src/game/world/land.ts';
import type { BakedHead } from '../../src/game/objects/baked-file.ts';
const manifest = JSON.parse(readFileSync('public/world/manifest.json', 'utf8')) as Record<string, string>;
const bones = (id: string) => { const file = gunzipSync(readFileSync(`public/world/${manifest[id]}`)); return (JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString()) as BakedHead).rig!.skeleton; };
const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle') }, { wayX, height: heightAt });
const camera = new Camera();
let [last, speed]: number[][] = [[], []];
const worst = [0, 1, 2].map(() => ({ by: 0, at: 0 }));
for (let t = -22; t < 13; t += 1 / 60) {
  chase.at(t); chaseCar(camera, chase); entranceCamera(camera, chase);
  const now = [...camera.position];
  const moved = last.length ? now.map((v, k) => (v - last[k]) * 60) : [];
  if (speed.length) moved.forEach((v, k) => { if (Math.abs(v - speed[k]) > worst[k].by) worst[k] = { by: Math.abs(v - speed[k]), at: t }; });
  [last, speed] = [now, moved];
}
console.log(worst.map(({ by, at }) => `${by.toFixed(4)} at ${at.toFixed(2)}`).join('   '));
