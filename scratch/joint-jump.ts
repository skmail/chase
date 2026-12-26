// Is a fast joint of an animal a jump? The largest turn in a step of time, for shorter and shorter steps: it must become half each time.
//   bun scratch/joint-jump.ts lioness rightHindShoulder 9 24
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Chase } from '../src/game/chase/chase.ts';
import { heightAt } from '../src/game/world/land.ts';
import { wayX } from '../src/game/world/way.ts';
const [who, joint, from, to] = [process.argv[2] as 'lion' | 'lioness' | 'gazelle' | 'cub', process.argv[3], Number(process.argv[4]), Number(process.argv[5])];
const names = JSON.parse(fs.readFileSync(new URL('../.baked/manifest.json', import.meta.url), 'utf8'));
const bones = (id: string) => { const b = zlib.gunzipSync(fs.readFileSync(new URL(`../.baked/${names[id]}`, import.meta.url))); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()).rig.skeleton; };
const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle'), cub: bones('cub') }, { wayX, height: heightAt });
const { pose } = chase[who];
const b = pose.find(joint);
let [a, z] = [from, to];
for (let step = 1 / Number(process.argv[6] ?? 240); step > 1 / 20000; step /= 2) {
  let [most, at, last] = [0, 0, null as Float64Array | null];
  for (let t = a; t < z; t += step) {
    chase.at(t);
    const now = Float64Array.from(pose.joints.slice(b * 7, b * 7 + 4));
    if (last) { let same = 0; for (let k = 0; k < 4; k++) same += now[k] * last[k]; const turn = 2 * Math.acos(Math.min(1, Math.abs(same))); if (turn > most) [most, at] = [turn, t]; }
    last = now;
  }
  console.log(`1/${Math.round(1 / step)}: ${most.toFixed(5)} at ${at.toFixed(4)}`);
  if (step < 1 / 900) [a, z] = [at - 0.05, at + 0.05];
}
