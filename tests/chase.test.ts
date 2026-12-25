import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BONE_FLOATS, Pose } from '../src/engine/animation/skeleton.ts';
import { Chase } from '../src/game/chase/chase.ts';
import { gaitOf } from '../src/game/chase/gaits.ts';
import type { Animal } from '../src/game/objects/read-animal.ts';
import { readAnimal } from '../src/game/objects/read-animal.ts';

const manifest = JSON.parse(readFileSync('public/world/manifest.json', 'utf8')) as Record<string, string>;
const read = (id: string) => readAnimal(`data:application/octet-stream;base64,${readFileSync(`public/world/${manifest[id]}`).toString('base64')}`);
const [lion, gazelle] = await Promise.all([read('lion'), read('gazelle')]);
const chase = new Chase({ lion: gaitOf(lion, 'Run'), gazelle: gaitOf(gazelle, 'Leap') });

/** Where the foot joints are in the world. Forward is -z. */
function feetAt(animal: Animal, runner: Chase['lion']): { name: string; way: number; high: number }[] {
  const { skeleton } = animal.rig;
  const pose = new Pose(skeleton, animal.tracks);
  const out = new Float32Array(skeleton.length * BONE_FLOATS);
  pose.play(runner.gait, runner.phase);
  pose.write(out, 0, { x: 0, y: 0, z: 0, yaw: Math.PI / 2 });
  return skeleton.flatMap(({ name, at }, b) => {
    const row = (r: number) => out[b * BONE_FLOATS + r] * at[0] + out[b * BONE_FLOATS + r + 1] * at[1] + out[b * BONE_FLOATS + r + 2] * at[2] + out[b * BONE_FLOATS + r + 3];
    return name.endsWith('Foot') ? [{ name, way: runner.s - row(8), high: row(4) }] : [];
  });
}

test('a pose at a frame is the matrix that the library made for it', () => {
  const { skeleton, moves, matrices: [start, length] } = lion.rig;
  const made = new Float32Array(lion.bytes.slice(start, start + length).buffer);
  const pose = new Pose(skeleton, lion.tracks);
  const out = new Float32Array(skeleton.length * BONE_FLOATS);
  for (const { first, frames } of Object.values(moves)) for (let f = 0; f < frames; f++) {
    pose.play({ first, frames }, f / frames);
    pose.write(out, 0, { x: 0, y: 0, z: 0, yaw: 0 });
    const from = (first + f) * out.length;
    for (let i = 0; i < out.length; i++) assert.ok(Math.abs(out[i] - made[from + i]) < 2e-4, `frame ${f}, number ${i}: ${out[i]} and ${made[from + i]}`);
  }
});

for (const [name, animal, runner] of [['lion', lion, chase.lion], ['gazelle', gazelle, chase.gazelle]] as const) {
  test(`the feet of the ${name} do not slide, also when the speed changes and after a day`, () => {
    // The height where a foot spends most of its time is the one where it stands.
    const heights = new Map<string, Map<number, number>>();
    for (let t = 0; t < 4; t += 0.004) {
      chase.at(t);
      for (const { name: foot, high } of feetAt(animal, runner)) {
        const own = heights.get(foot) ?? new Map<number, number>();
        heights.set(foot, own.set(Math.round(high * 1000), (own.get(Math.round(high * 1000)) ?? 0) + 1));
      }
    }
    const standing = new Map([...heights].map(([foot, own]) => [foot, [...own].sort((a, b) => b[1] - a[1])[0][0] / 1000]));
    for (const from of [0, 11, 86_400]) {
      const runs = new Map<string, number[]>();
      let steps = 0;
      for (let t = from; t < from + 6; t += 1 / 240) {
        chase.at(t);
        for (const { name: foot, way, high } of feetAt(animal, runner)) {
          const run = runs.get(foot) ?? [];
          runs.set(foot, run);
          if (Math.abs(high - standing.get(foot)!) < 0.0015) { run.push(way); continue; }
          // One frame of the movement at both ends is landing and leaving. A foot in the air only passes this height.
          const stood = run.splice(0).slice(6, -6);
          if (stood.length < 6) continue;
          steps++;
          const slide = Math.max(...stood) - Math.min(...stood);
          assert.ok(slide < 0.005, `${foot} slid ${(slide * 100).toFixed(1)} cm before ${t.toFixed(2)} s`);
        }
      }
      assert.ok(steps > 30, `${steps} steps`);
    }
  });
}

test('the lion never touches the gazelle, comes near, and falls back', () => {
  let [least, most] = [Infinity, 0];
  for (let t = 0; t < 600; t += 0.05) { chase.at(t); least = Math.min(least, chase.gap); most = Math.max(most, chase.gap); }
  assert.ok(least > 0.3 && least < 0.9 && most > 4 && most < 5, `${least} to ${most} m`);
});
