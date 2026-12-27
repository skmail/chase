import { watchedAt, wayAfter } from '../src/game/chase/dive.ts';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { makeEcho } from '../src/engine/audio/echo.ts';
import { GAZELLE, LION, LIONESS } from '../src/game/chase/build.ts';
import { placeOf } from '../src/game/chase/chase.ts';
import { Rhythm } from '../src/game/chase/rhythm.ts';
import { SPEED } from '../src/game/chase/story.ts';
import { CALL_STEP, callerOf } from '../src/game/sound/callers.ts';
import { ECHOES } from '../src/game/sound/chase-sound.ts';
import { Footfalls, type Footfall } from '../src/game/sound/footfalls.ts';
import { BEDS, TAKES, type TakeName } from '../src/game/sound/takes.ts';
import { callsBetween } from '../src/game/sound/voices.ts';
import { ROUND_LENGTH } from '../src/game/world/worlds.ts';

// The public code has no sounds, see docs/sounds.md.
const withSounds = existsSync('sounds/public/sound') ? test : test.skip;
withSounds('each sound of the game has its file', () => {
  for (const name of [...Object.keys(TAKES), ...BEDS]) assert.ok(existsSync(`sounds/public/sound/${name}.ogg`), name);
});

test('each world has its callers, the same ones each time, and they are sparse', () => {
  const heard = new Map<TakeName, number>();
  const cells = Math.round((ROUND_LENGTH * 10) / CALL_STEP);
  for (let cell = 0; cell < cells; cell++) {
    const caller = callerOf(cell);
    assert.deepEqual(caller, callerOf(cell));
    if (caller) heard.set(caller.take, (heard.get(caller.take) ?? 0) + 1);
  }
  for (const take of ['blackbird', 'pigeon', 'cricket', 'eagle', 'frog', 'owl', 'stones', 'songbird', 'moorhen', 'curlew', 'nightbird', 'nicker', 'caw'] as const) assert.ok((heard.get(take) ?? 0) >= 10, `${take}: ${heard.get(take)}`);
  assert.ok([...heard.values()].reduce((a, b) => a + b) < cells * 0.65);
});

test('an echo dies away and never grows', () => {
  for (const echo of ECHOES) {
    const samples = makeEcho({ ...echo, rate: 48000 });
    const long = samples.length / 2;
    const loud = (from: number, to: number) => Math.sqrt(samples.subarray(from, to).reduce((sum, x) => sum + x * x, 0) / (to - from));
    assert.ok(loud(Math.round(long * 0.8), long) < loud(0, Math.round(long * 0.2)) * 0.03);
  }
});

test('each step is planned for the moment when the foot comes down, once, however the pictures come', () => {
  // A lion is heard while it hunts: it is not in the picture when it goes ahead to its next hiding place.
  for (const [who, build, starts, ends] of [['lion', LION, 10, 29], ['lioness', LIONESS, 36, 63], ['gazelle', GAZELLE, 20, 80]] as const) {
    const heard = (steps: readonly number[]): Footfall[] => {
      const falls = new Footfalls(who, build);
      const all: Footfall[] = [];
      let from: number = starts;
      for (let k = 0; from < ends; k++) {
        const to = from + steps[k % steps.length];
        falls.between(from, to, (fall) => all.push(fall));
        from = to;
      }
      return all.filter(({ at }) => at < ends - 1).sort((a, b) => a.at - b.at);
    };
    const [even, slow] = [heard([1 / 60]), heard([0.1, 0.033, 0.07])];
    assert.equal(even.length, slow.length);
    for (const [k, fall] of even.entries()) assert.ok(Math.abs(fall.at - slow[k].at) < 0.006, `${who} ${fall.at} and ${slow[k].at}`);
    const rhythm = new Rhythm(who === 'gazelle' ? who : 'lion', build);
    for (const { leg, at } of even) {
      const strides = rhythm.at(placeOf(who, at)).strides(placeOf(who, at));
      const near = [0, 1].map((k) => Math.abs(rhythm.step(leg, rhythm.last(leg, strides) + k).down - strides));
      assert.ok(Math.min(...near) < 0.01, `${who} ${leg} at ${at}`);
    }
    assert.ok(even.filter(({ leapt }) => leapt > 0).length >= 2, `${who} leaps`);
  }
});

test('the animals call when they flee, each call once, and never all at the same time', () => {
  const heard = new Map<TakeName, number>();
  const moments: number[] = [];
  for (let at = 8; at < (ROUND_LENGTH * 3) / SPEED; at += 0.1) for (const call of callsBetween(at * SPEED, at, at + 0.1)) {
    heard.set(call.take, (heard.get(call.take) ?? 0) + 1);
    moments.push(call.at);
    assert.ok(Math.abs(call.place.s - at * SPEED) < 130, `${call.take} is ${call.place.s - at * SPEED} m away`);
  }
  for (const take of ['bark', 'bleat', 'bray', 'caw', 'nicker', 'rumble', 'trunk'] as const) assert.ok((heard.get(take) ?? 0) >= 1, `no ${take}`);
  moments.sort((a, b) => a - b);
  for (let k = 4; k < moments.length; k++) assert.ok(moments[k] - moments[k - 4] > 0.3, `five calls at ${moments[k]}`);
});

test('a sound of the animals beside the way comes when they are seen, also after many dives', () => {
  for (const seconds of [10, 50.3, 181, 600]) assert.ok(Math.abs(watchedAt(wayAfter(seconds)) - seconds) < 1e-6);
});
