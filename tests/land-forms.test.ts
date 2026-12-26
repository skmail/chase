import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fallOf, mirrorAt } from '../src/game/world/forms.ts';
import { heightAt, heightBeside, waterAt, wayX } from '../src/game/world/land.ts';
import { obstacleOf } from '../src/game/world/obstacles.ts';
import { hasPerch, perchOf } from '../src/game/world/perches.ts';
import { ROUND_LENGTH, sharesAt } from '../src/game/world/worlds.ts';

const ROUNDS = 3;
/** The land without its small bumps. */
function calm(s: number, d: number): number {
  let sum = 0;
  for (let k = -3; k <= 3; k++) sum += heightBeside(s + k, d);
  return sum / 7;
}

test('the way climbs and falls softly, at most 12 percent', () => {
  for (let s = 0; s < ROUND_LENGTH * ROUNDS; s++) for (const d of [-3, 0, 3]) {
    const [before, here, after] = [calm(s - 4, d), calm(s, d), calm(s + 4, d)];
    assert.ok(Math.abs(after - before) / 8 < 0.12, `slope at ${s}, ${d}`);
    assert.ok(Math.abs(after + before - 2 * here) / 16 < 0.03, `bend at ${s}, ${d}`);
  }
});

test('each round has two rivers to run through outside the marsh, never deep and never at an obstacle or a rock', () => {
  for (let round = 0; round < ROUNDS; round++) {
    let fords = 0;
    let isIn = false;
    for (let s = round * ROUND_LENGTH; s < (round + 1) * ROUND_LENGTH; s++) {
      if (sharesAt(s)[3] > 0) continue;
      const deep = waterAt(wayX(s), s) - heightAt(wayX(s), s);
      assert.ok(deep < 0.24, `${deep} m deep at ${s}`);
      if (deep > 0.03 && !isIn) fords++;
      isIn = deep > 0.03;
    }
    assert.equal(fords, 2);
  }
  for (let index = 1; index < 44; index++) {
    const { s, d } = obstacleOf(index);
    const places = hasPerch(index) ? [{ s, d }, perchOf(index, 1), perchOf(index, -1)] : [{ s, d }];
    for (const place of places) if (sharesAt(place.s)[3] === 0) assert.ok(waterAt(wayX(place.s) + place.d, place.s) < heightBeside(place.s, place.d), `water at ${place.s}`);
  }
});

test('the waterfall falls into water, and the mirror lies on the water that comes next', () => {
  const { s, d, foot, top } = fallOf(250);
  assert.ok(top - foot > 10);
  assert.ok(Math.abs(waterAt(wayX(s) + d, s) - foot) < 0.2);
  assert.ok(Math.abs(mirrorAt(262) - waterAt(wayX(270), 270)) < 0.01);
});
