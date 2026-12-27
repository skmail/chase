import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPEED } from '../src/game/chase/story.ts';
import { flyAt, flybyIn, flybyOf, flybysNear } from '../src/game/life/flyby.ts';
import { heightAt, wayX } from '../src/game/world/land.ts';
import { Flights } from '../src/game/sound/flights.ts';

const CHUNK = 48;
const LONG = 6300;
const flocks = [...flybysNear(LONG / 2, LONG / 2)];

test('a flock flies over the watcher in the open worlds, seldom, and the same one each time', () => {
  assert.ok(flocks.length >= 6 && flocks.length <= 10, `${flocks.length} flocks`);
  for (const flock of flocks) assert.deepEqual(flock, flybyOf(flock.cell));
  for (let k = 1; k < flocks.length; k++) assert.ok(flocks[k].meets - flocks[k - 1].meets > 20, 'two flocks come together');
  const birds = Array.from({ length: Math.ceil(LONG / CHUNK) + 3 }, (_, chunk) => flybyIn(chunk * CHUNK, CHUNK)).flat();
  assert.equal(birds.length, flocks.reduce((sum, { birds: some }) => sum + some, 0), 'each bird lives in one piece of land');
});

test('they come from behind, never jump, never touch the ground, and keep away from the runners', () => {
  const [now, last] = [{ x: 0, y: 0, s: 0 }, { x: 0, y: 0, s: 0 }];
  for (const flock of flocks) for (let bird = 0; bird < flock.birds; bird++) {
    for (let since = -8; since < 18; since += 1 / 30) {
      flyAt(flock, bird, flock.meets + since, now);
      if (since > -8) assert.ok(Math.hypot(now.x - last.x, now.y - last.y, now.s - last.s) < 1.4, 'a bird jumps');
      assert.ok(now.y - heightAt(now.x, now.s) > 0.6, `${now.y - heightAt(now.x, now.s)} m over the ground`);
      const runs = now.s - (flock.meets + since) * SPEED;
      if (now.y - heightAt(now.x, now.s) < 2.2 && runs > -2 && runs < 8) assert.ok(Math.abs(now.x - wayX(now.s)) > 0.4, `${now.x - wayX(now.s)} m beside the way`);
      Object.assign(last, now);
    }
    flyAt(flock, bird, flock.meets - 4, now);
    assert.ok(now.s < (flock.meets - 4) * SPEED - 20, 'it begins behind the camera');
  }
});

test('the sound of a flock goes with its birds', () => {
  const flights = new Flights();
  const { meets } = flocks[0];
  const heard = [...flights.between(meets * SPEED, meets - 1, meets)];
  assert.ok(heard.length >= 3);
  const before = heard.map(({ place }) => place.s);
  flights.move(meets + 0.3);
  assert.ok(heard.every(({ place }, k) => place.s > before[k] + 3));
});
