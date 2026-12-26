import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import type { Bone } from '../src/engine/animation/skeleton.ts';
import { Camera } from '../src/engine/camera/camera.ts';
import { LEGS } from '../src/game/chase/build.ts';
import { Chase } from '../src/game/chase/chase.ts';
import { chaseCar } from '../src/game/chase/chase-car.ts';
import { wayX } from '../src/game/world/land.ts';

const manifest = JSON.parse(readFileSync('.baked/manifest.json', 'utf8')) as Record<string, string>;
function bonesOf(id: string): Bone[] {
  const file = gunzipSync(readFileSync(`.baked/${manifest[id]}`));
  return JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString()).rig.skeleton;
}
const bones = { lion: bonesOf('lion'), lioness: bonesOf('lioness'), gazelle: bonesOf('gazelle'), cub: bonesOf('cub') };
const made = (): Chase => new Chase(bones, { wayX, height: () => 0 });
const STEP = 1 / 60;
const FROM = 9;
const TO = 100;
/** Metres that a paw may skid to the side in a hard turn: `skid` in build.ts. */
const SKID = 0.15;

/** Somebody who changes their mind often: always the same way. */
function plays(chase: Chase, t: number): void {
  const { wish } = chase.hand;
  wish.aside = Math.round(Math.sin(t * 1.7) + Math.sin(t * 0.61) * 0.8);
  wish.ahead = Math.round(Math.sin(t * 0.9) + Math.sin(t * 0.37) * 0.7);
  if (Math.floor(t / 1.3) !== Math.floor((t - STEP) / 1.3)) wish.leap = true;
}

test('a lion that is led keeps its feet on the ground, never catches, and stays between the trees', () => {
  const chase = made();
  const { lion, lioness } = chase;
  const stood = new Map<string, { step: number; x: number; s: number }>();
  let [nearest, widest, moved, missed, leaps] = [Infinity, 0, 0, 0, 0];
  let last = 0;
  for (let t = FROM; t < TO; t += STEP) {
    plays(chase, t);
    chase.at(t);
    nearest = Math.min(nearest, chase.gap);
    const { run, creeps } = chase.hunter;
    widest = Math.max(widest, Math.abs(chase.hand.beside(run.s)));
    if (run === lion && run.added.length > 0 && run.added.at(-1)!.s !== last) { last = run.added.at(-1)!.s; leaps++; }
    if (creeps > 0) { stood.clear(); continue; }
    for (const [name, one] of [['lion', lion], ['lioness', lioness]] as const) for (const leg of LEGS) {
      if ((name === 'lion' ? chase.male : chase.female).creeps > 0) { stood.delete(name + leg); continue; }
      const foot = one.feet[leg];
      if (foot.through > 1) { stood.delete(name + leg); continue; }
      missed = Math.max(missed, foot.missed);
      const before = stood.get(name + leg);
      if (before) moved = Math.max(moved, Math.abs(foot.s - before.s), Math.abs(foot.x - before.x) - SKID);
      else stood.set(name + leg, { step: foot.step, x: foot.x, s: foot.s });
    }
  }
  console.log(`nearest ${nearest.toFixed(2)} m, to the side ${widest.toFixed(2)} m, a foot moved ${(moved * 100).toFixed(2)} cm, a leg was short ${(missed * 100).toFixed(1)} cm, ${leaps} leaps`);
  assert.ok(nearest > 0.3);
  assert.ok(widest > 2 && widest < 7);
  assert.ok(moved < 0.002);
  assert.ok(missed < 0.17);
  assert.ok(leaps > 8);
});

test('without a wish the film is the same as if nobody was there, and it comes back to it after somebody played', () => {
  const [film, chase] = [made(), made()];
  const [a, b] = [new Camera(), new Camera()];
  for (let t = FROM; t < 60; t += STEP) {
    if (t > 20 && t < 30) plays(chase, t);
    else Object.assign(chase.hand.wish, { aside: 0, ahead: 0, leap: false });
    chase.at(t);
    if (t > 20 && t < 50) continue;
    film.at(t);
    chaseCar(a, film);
    chaseCar(b, chase);
    const apart = Math.hypot(...a.position.map((x, k) => x - b.position[k]));
    assert.ok(apart < (t < 20 ? 1e-9 : 0.05), `the camera is ${apart} m away at ${t}`);
    assert.ok(Math.abs(film.lion.s - chase.lion.s) < (t < 20 ? 1e-9 : 0.05));
  }
});

test('the camera follows a player without a jolt', () => {
  const chase = made();
  const camera = new Camera();
  const places: number[][] = [];
  let worst = 0;
  for (let t = FROM; t < 60; t += STEP) {
    plays(chase, t);
    chase.at(t);
    chaseCar(camera, chase);
    places.push([camera.position[0], camera.yaw * 5]);
    if (places.length < 4) continue;
    const [p, q, r, u] = places.slice(-4);
    for (let k = 0; k < 2; k++) worst = Math.max(worst, Math.abs(u[k] - 3 * r[k] + 3 * q[k] - p[k]) / STEP ** 3);
  }
  console.log(`the hardest jolt is ${worst.toFixed(0)} m/s³`);
  assert.ok(worst < 400);
});
