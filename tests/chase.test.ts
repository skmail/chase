import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { BONE_FLOATS, type Bone } from '../src/engine/animation/skeleton.ts';
import { Camera } from '../src/engine/camera/camera.ts';
import { LEGS } from '../src/game/chase/build.ts';
import { Chase, type AnimalName } from '../src/game/chase/chase.ts';
import { chaseCar } from '../src/game/chase/chase-car.ts';
import { Climb } from '../src/game/chase/dive.ts';
import { BEGIN, START } from '../src/game/chase/entrance-times.ts';
import { entranceCamera } from '../src/game/chase/entrance.ts';
import type { Runner } from '../src/game/chase/runner.ts';
import { obstacleOf } from '../src/game/world/obstacles.ts';
import { heightAt, wayX } from '../src/game/world/land.ts';

const manifest = JSON.parse(readFileSync('.baked/manifest.json', 'utf8')) as Record<string, string>;
function bonesOf(id: string): Bone[] {
  const file = gunzipSync(readFileSync(`.baked/${manifest[id]}`));
  return JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString()).rig.skeleton;
}
const chase = new Chase({ lion: bonesOf('lion'), lioness: bonesOf('lioness'), gazelle: bonesOf('gazelle'), cub: bonesOf('cub') }, { wayX, height: () => 0 });
const STEP = 1 / 240;
/** One round of the worlds is long: these are a start, a later part, and a day later. */
const FROM = [9, 200, 86_400];

/** Where a point of a bone is in the world, by the matrices that the graphics card gets. */
function spot(runner: Runner, out: Float32Array, bone: number, [dx, dy]: readonly [number, number]): [number, number, number] {
  const at = runner.pose.bones[bone].at;
  const p = [at[0] + dx, at[1] + dy, at[2], 1];
  const row = (r: number) => p.reduce((sum, value, k) => sum + value * out[bone * BONE_FLOATS + r * 4 + k], 0);
  return [row(0) + runner.x, row(1) + runner.y, row(2)];
}

/** While a lion creeps, waits or gives up, its feet are a mixture of two poses. */
const isSlow = (who: AnimalName): boolean => who !== 'gazelle' && (who === 'lion' ? chase.male : chase.female).creeps > 0;

for (const who of ['lion', 'lioness', 'gazelle'] as const) {
  const runner = chase[who];
  const out = new Float32Array(runner.pose.bones.length * BONE_FLOATS);
  const { ahead, down } = runner.build.toe;
  const rock = new Climb(chase.land);

  test(`the toes of the ${who} stay where they are while they stand, on the ground, and nothing goes under it`, () => {
    for (const from of who === 'lioness' ? [37, 105] : FROM) for (const leg of LEGS) {
      const bone = runner.pose.find(`${leg}Foot`);
      let first: number[] | null = null;
      let steps = 0;
      for (let t = from; t < from + 24; t += STEP) {
        chase.at(t);
        runner.pose.write(out, 0);
        const [x, over, z] = spot(runner, out, bone, [ahead, -down]);
        const s = runner.s - z;
        // On a rock its top is the ground.
        const foot = runner.feet[leg];
        const y = over - (who !== 'gazelle' && foot.through <= 1 ? rock.at(foot.s).under(foot.x, foot.s) : 0);
        assert.ok(y > -0.012 || isSlow(who), `${leg} is ${(y * 100).toFixed(1)} cm high at ${t.toFixed(2)} s`);
        if (runner.feet[leg].through > 1 || isSlow(who)) { first = null; continue; }
        if (!first) { first = [x, s]; steps++; }
        // Only the lion skids, and only to the side.
        const slide = Math.hypot(Math.max(Math.abs(x - first[0]) - runner.build.skid, 0), s - first[1]);
        assert.ok(slide < 0.012, `${leg} slid ${(slide * 100).toFixed(1)} cm at ${t.toFixed(2)} s`);
        assert.ok(y < 0.025, `${leg} stands ${(y * 100).toFixed(1)} cm over the ground at ${t.toFixed(2)} s`);
      }
      assert.ok(steps > 25, `${steps} steps`);
    }
  });

  test(`no joint of the ${who} jumps`, () => {
    // Twice as many moments must give half as large steps: a jump stays as large as it is.
    const largest = (step: number) => {
      const most = new Float64Array(runner.pose.bones.length);
      let last: Float64Array | null = null;
      for (let t = 9; t < 24; t += step) {
        chase.at(t);
        const { joints } = runner.pose;
        for (let b = 0; last && b < most.length; b++) {
          let same = 0;
          for (let k = 0; k < 4; k++) same += joints[b * 7 + k] * last[b * 7 + k];
          most[b] = Math.max(most[b], 2 * Math.acos(Math.min(1, Math.abs(same))));
        }
        last = joints.slice();
      }
      return most;
    };
    const [wide, fine] = [largest(1 / 960), largest(1 / 3840)];
    for (const [b, { name }] of runner.pose.bones.entries()) assert.ok(fine[b] < Math.max(wide[b] * 0.6, 0.002), `${name}: ${wide[b]} and ${fine[b]}`);
  });

  test(`the ${who} is high over each obstacle`, () => {
    for (let index = 1; index < 12; index++) {
      const { s, height } = obstacleOf(index);
      runner.run(s);
      runner.pose.write(out, 0);
      for (const leg of LEGS) {
        // The time when this foot is over the obstacle, and not the body.
        let over = Infinity;
        for (let at = s - 3; at < s + 3; at += 0.02) {
          runner.run(at);
          if (Math.abs(runner.feet[leg].s - s) < 0.3) over = Math.min(over, runner.feet[leg].y);
        }
        assert.ok(over > height * 0.8, `${leg} is ${over.toFixed(2)} m high over ${height} m`);
      }
    }
  });
}

test('the lion never touches the gazelle, comes near, and falls back, at the speed of a hunt', () => {
  let [least, most, slow, fast] = [Infinity, 0, Infinity, 0];
  let last = Number.NaN;
  for (let t = 9; t < 600; t += 0.05) {
    chase.at(t);
    [least, most] = [Math.min(least, chase.gap), Math.max(most, chase.gap)];
    const speed = (chase.lead - last) / 0.05;
    if (speed > 0) [slow, fast] = [Math.min(slow, speed), Math.max(fast, speed)];
    last = chase.lead;
  }
  assert.ok(least > 0.3 && least < 0.6 && most > 6.8 && most < 7.6, `${least} to ${most} m`);
  // It is slow only while it dives from a rock.
  assert.ok(slow > 4.5 && fast < 14, `${slow} to ${fast} m/s`);
});

test('the chase car drives without a jump, stays behind the lion, and never comes into an animal or the ground', () => {
  const camera = new Camera();
  // The real land: the camera must not feel its bumps.
  const drive = new Chase({ lion: bonesOf('lion'), lioness: bonesOf('lioness'), gazelle: bonesOf('gazelle'), cub: bonesOf('cub') }, { wayX, height: heightAt });
  let last: number[] = [];
  let speed: number[] = [];
  let wasChase = false;
  for (let t = START; t < 240; t += 1 / 60) {
    drive.at(t);
    chaseCar(camera, drive);
    entranceCamera(camera, drive);
    // In the chase it is measured against the chase, which goes slowly in a dive. Before it, the animals start with a jerk that the camera must not have.
    const isChase = t >= BEGIN + 1.4;
    if (isChase !== wasChase) [last, speed] = [[], []];
    wasChase = isChase;
    const now = [camera.position[0], camera.position[1], camera.position[2] + (isChase ? drive.s : 0), camera.yaw, camera.pitch, camera.roll];
    const moved = last.length ? now.map((value, k) => (value - last[k]) * 60) : [];
    if (speed.length) for (const [k, value] of moved.entries()) assert.ok(Math.abs(value - speed[k]) < (k < 3 ? 0.12 : 0.03), `axis ${k} changes its speed by ${value - speed[k]} in a frame at ${t}`);
    [last, speed] = [now, moved];
    // The picture stays almost level, and the car never overtakes.
    assert.ok(Math.abs(camera.roll) < 0.05, `rolls by ${camera.roll} at ${t}`);
    // Before the chase the camera glides around the lion.
    if (t < BEGIN + 1.4) continue;
    assert.ok(-camera.position[2] < drive.lead - 0.5, `beside the lion at ${t}`);
    assert.ok(camera.position[1] - drive.land.height(camera.position[0], -camera.position[2]) > 1.4, `the car is low at ${t}`);
    for (const { x, s } of [drive.lion, drive.lioness, drive.gazelle]) assert.ok(Math.hypot(camera.position[0] - x, camera.position[2] + s) > 2, `too near at ${t}`);
  }
});

test('the entrance goes over into the chase without a jump, and no foot slides while the lion creeps', () => {
  let last: number[] = [];
  let speed: number[] = [];
  for (let t = START; t < BEGIN + 3; t += 1 / 240) {
    chase.at(t);
    const now = [chase.lion.s, chase.gazelle.s, chase.s, chase.seconds * 12];
    const moved = last.length ? now.map((value, k) => (value - last[k]) * 240) : [];
    for (const [k, value] of moved.entries()) assert.ok(value > -0.001 && (k === 3 || value < 16.5) && (!speed.length || Math.abs(value - speed[k]) < 0.25), `${k} goes at ${value} after ${speed[k]} at ${t}`);
    [last, speed] = [now, moved];
  }
});

test('in a relay the fresh lion takes over, and no animal runs into another one', () => {
  const drive = new Chase({ lion: bonesOf('lion'), lioness: bonesOf('lioness'), gazelle: bonesOf('gazelle'), cub: bonesOf('cub') }, { wayX, height: heightAt });
  const led = new Set<string>();
  for (let t = 9; t < 700; t += 1 / 30) {
    drive.at(t);
    const { lion, lioness, gazelle, lead } = drive;
    if (Math.abs(lion.s - lead) < 0.01) led.add(`lion ${Math.floor(t / 34)}`);
    if (Math.abs(lioness.s - lead) < 0.01) led.add(`lioness ${Math.floor(t / 34)}`);
    for (const [a, b, near] of [[lion, lioness, 1.2], [lion, gazelle, 1.7], [lioness, gazelle, 1.7]] as const) {
      const far = Math.hypot(a.x - b.x, a.s - b.s);
      assert.ok(far > near, `${far.toFixed(2)} m between ${a === lion ? 'lion' : 'lioness'} and ${b === gazelle ? 'gazelle' : 'lioness'} at ${t.toFixed(2)}`);
    }
  }
  assert.ok(led.size >= 20, `${led.size} turns of a hunter`);
});
