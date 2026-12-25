import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { makeEcho } from '../src/engine/audio/echo.ts';
import { CALL_STEP, callerOf } from '../src/game/sound/callers.ts';
import { ECHOES } from '../src/game/sound/chase-sound.ts';
import { BEDS, TAKES, type TakeName } from '../src/game/sound/takes.ts';
import { ROUND_LENGTH } from '../src/game/world/worlds.ts';

test('each sound of the game has its file', () => {
  for (const name of [...Object.keys(TAKES), ...BEDS]) assert.ok(existsSync(`public/sound/${name}.ogg`), name);
});

test('each world has its callers, the same ones each time, and they are sparse', () => {
  const heard = new Map<TakeName, number>();
  const cells = Math.round((ROUND_LENGTH * 10) / CALL_STEP);
  for (let cell = 0; cell < cells; cell++) {
    const caller = callerOf(cell);
    assert.deepEqual(caller, callerOf(cell));
    if (caller) heard.set(caller.take, (heard.get(caller.take) ?? 0) + 1);
  }
  for (const take of ['robin', 'pigeon', 'cricket', 'eagle', 'frog', 'owl'] as const) assert.ok((heard.get(take) ?? 0) >= 10, `${take}: ${heard.get(take)}`);
  assert.ok([...heard.values()].reduce((a, b) => a + b) < cells * 0.4);
});

test('an echo dies away and never grows', () => {
  for (const echo of ECHOES) {
    const samples = makeEcho({ ...echo, rate: 48000 });
    const long = samples.length / 2;
    const loud = (from: number, to: number) => Math.sqrt(samples.subarray(from, to).reduce((sum, x) => sum + x * x, 0) / (to - from));
    assert.ok(loud(Math.round(long * 0.8), long) < loud(0, Math.round(long * 0.2)) * 0.03);
  }
});
