// The way of one foot joint over the ground, in cm, and its height in mm, through one step.
import { readFileSync } from 'node:fs';
import { BONE_FLOATS, Pose } from '../../src/engine/animation/skeleton.ts';
import { Chase } from '../../src/game/chase/chase.ts';
import { gaitOf } from '../../src/game/chase/gaits.ts';
import { readAnimal } from '../../src/game/objects/read-animal.ts';
const manifest = JSON.parse(readFileSync('public/world/manifest.json', 'utf8'));
const read = (id: string) => readAnimal(`data:application/octet-stream;base64,${readFileSync(`public/world/${manifest[id]}`).toString('base64')}`);
const [lion, gazelle] = await Promise.all([read('lion'), read('gazelle')]);
const chase = new Chase({ lion: gaitOf(lion, 'Run'), gazelle: gaitOf(gazelle, 'Leap') });
for (const [animal, runner, wanted] of [[lion, chase.lion, 'rightFrontFoot'], [gazelle, chase.gazelle, 'leftHindFoot'], [gazelle, chase.gazelle, 'leftFrontFoot']] as const) {
  const { skeleton } = animal.rig;
  const pose = new Pose(skeleton, animal.tracks), out = new Float32Array(skeleton.length * BONE_FLOATS);
  const b = skeleton.findIndex(({ name }) => name === wanted), { at } = skeleton[b];
  const line = [];
  for (let t = 0; t < 0.6; t += 1 / 120) {
    chase.at(t);
    pose.play(runner.gait, runner.phase);
    pose.write(out, 0, { x: 0, y: 0, z: 0, yaw: Math.PI / 2 });
    const row = (r: number) => out[b * BONE_FLOATS + r] * at[0] + out[b * BONE_FLOATS + r + 1] * at[1] + out[b * BONE_FLOATS + r + 2] * at[2] + out[b * BONE_FLOATS + r + 3];
    line.push(`${((runner.s - row(8)) * 100).toFixed(1)}/${(row(4) * 1000).toFixed(1)}`);
  }
  console.log(animal.head.id, wanted, line.join('  '));
}
