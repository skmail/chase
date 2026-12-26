import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPEED } from '../src/game/chase/story.ts';
import { sunAt } from '../src/game/look.ts';
import { makeChunk, MOST_THINGS, THING_FLOATS } from '../src/game/world/chunk-job.ts';
import { COLUMNS, distanceOf, heightBeside } from '../src/game/world/land.ts';
import { nextObstacle, obstacleOf } from '../src/game/world/obstacles.ts';
import { ROUND_LENGTH, sharesAt, WORLD_LENGTH, staysNow } from '../src/game/world/worlds.ts';

test('the shares of the worlds always add up to 1, also far away', () => {
  for (const from of [0, 1e7]) for (let s = from; s < from + ROUND_LENGTH; s += 7) {
    const shares = sharesAt(s);
    assert.ok(Math.abs(shares.reduce((a, b) => a + b) - 1) < 1e-9, `at ${s}: ${shares}`);
    assert.ok(shares.every((share) => share >= 0));
  }
});

test('no step in the land: neighbours along the way differ by less than half a metre near the way', () => {
  for (let s = 0; s < ROUND_LENGTH; s += 0.5) for (const d of [-3, 0, 3]) assert.ok(Math.abs(heightBeside(s + 0.5, d) - heightBeside(s, d)) < 0.25, `step at ${s}, ${d}`);
});

test('a chunk is the same each time, joins its neighbour, and has room for all its things', () => {
  const wide = COLUMNS + 1;
  for (let world = 0; world < 5; world++) {
    const number = Math.floor(((world + 0.5) * WORLD_LENGTH) / 48);
    const [a, again, b] = [makeChunk({ chunk: number, stays: staysNow() }), makeChunk({ chunk: number, stays: staysNow() }), makeChunk({ chunk: number + 1, stays: staysNow() })];
    assert.deepEqual(a, again);
    for (let u = 0; u < wide; u++) assert.equal(a.land[(48 * wide + u) * 4], b.land[u * 4]);
    assert.ok(a.count > 20 && a.count < MOST_THINGS, `${a.count} things in world ${world}`);
    assert.equal(a.things.length, a.count * THING_FLOATS);
  }
  assert.ok(distanceOf(COLUMNS) > 350);
});

test('the next obstacle is ahead, and none lies between', () => {
  for (let s = 0; s < 3000; s += 13) {
    const index = nextObstacle(s);
    assert.ok(obstacleOf(index).s >= s && obstacleOf(index - 1).s < s);
  }
});

test('the sun goes slowly over the whole round: no light is switched where two worlds meet', () => {
  const towards = (s: number) => {
    const { yaw, pitch } = sunAt(s);
    return [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  };
  for (let s = 0; s < ROUND_LENGTH * 2; s += SPEED) {
    const [a, b] = [towards(s), towards(s + SPEED)];
    const turns = (Math.acos(Math.min(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], 1)) * 180) / Math.PI;
    assert.ok(turns < 2, `${turns} degrees in a second at ${s} m`);
  }
});
