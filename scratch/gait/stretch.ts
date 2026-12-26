// How long the body is in the chase, against its length at rest: bone to bone, and as a whole from rump to head.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { JOINT } from '../../src/engine/animation/skeleton.ts';
import { Chase } from '../../src/game/chase/chase.ts';
import { heightAt, wayX } from '../../src/game/world/land.ts';
const manifest = JSON.parse(readFileSync('public/world/manifest.json', 'utf8'));
const bones = (id: string) => { const file = gunzipSync(readFileSync(`public/world/${manifest[id]}`)); return JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString()).rig.skeleton; };
const chase = new Chase({ lion: bones('lion'), lioness: bones('lioness'), gazelle: bones('gazelle') }, { wayX, height: heightAt });
for (const who of ['lion', 'gazelle'] as const) {
  const { pose } = chase[who];
  const spine = pose.bones.map(({ name }, i) => ({ name, i })).filter(({ name }) => /pelvis|spine|loin|back|chest|neck|head$/i.test(name) && !/mane/i.test(name));
  console.log(who, spine.map(({ name }) => name).join(' '));
  const rest = (a: number, b: number) => Math.hypot(...[0, 1, 2].map((k) => pose.bones[a].at[k] - pose.bones[b].at[k]));
  const now = (a: number, b: number) => Math.hypot(...[0, 1, 2].map((k) => pose.solved[a * JOINT + 4 + k] - pose.solved[b * JOINT + 4 + k]));
  const pairs = [...spine.slice(1).map(({ i }) => [pose.bones[i].parent, i]), [pose.find('pelvis'), pose.find('chest')], [pose.find('pelvis'), pose.find('head')]].filter(([a]) => a >= 0);
  for (const [a, b] of pairs) {
    let [least, most, at, sum, n] = [9, 0, 0, 0, 0];
    for (let t = 0; t < 70; t += 1 / 60) { chase.at(t); const share = now(a, b) / rest(a, b); sum += share; n++; if (share > most) [most, at] = [share, t]; least = Math.min(least, share); }
    console.log(`  ${pose.bones[a].name} - ${pose.bones[b].name}: rest ${rest(a, b).toFixed(2)} m, ${least.toFixed(2)} to ${most.toFixed(2)} (at ${at.toFixed(2)} s), middle ${(sum / n).toFixed(2)}`);
  }
}
