import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { CATALOGUE } from '../src/game/objects/catalogue.ts';
import { groupsAtStart } from '../src/game/life/herds.ts';
import { Roster } from '../src/game/life/roster.ts';
import { makeChunk, THING_FLOATS } from '../src/game/world/chunk-job.ts';
import { CHUNK, heightAt } from '../src/game/world/land.ts';
import { FIRST_OBJECTS, needsOf } from '../src/game/world/needs.ts';
import { openDoor, ROUND, setStays, sharesAt, staysNow, WAITS } from '../src/game/world/worlds.ts';

/** The end of the land that is there, and how far after it a world may begin: as in the scene. */
const LOOKS_AHEAD = 260;
const kindsIn = (things: Float32Array, count: number): string[] => [...new Set(Array.from({ length: count }, (_, i) => CATALOGUE[Math.floor(things[i * THING_FLOATS + 7])].id))];

// The other tests need the plain rounds, also when this one fails.
after(() => { setStays([0, 0, 0, 0]); });

test('on a first visit a world that is not built never shows, and the land that is there does not change when it opens', () => {
  setStays([WAITS, WAITS, WAITS, WAITS]);
  const have = new Set<string>(needsOf('forest'));
  let first = 0;
  for (let world = 1; world < ROUND.length; world++) {
    // The chase goes on for a while before the next world is ready.
    const end = first + 14 + world * 3;
    const roster = new Roster();
    const chunks = Array.from({ length: end - first }, (_, k) => makeChunk({ chunk: first + k, stays: staysNow() }));
    for (const chunk of chunks) {
      for (const kind of kindsIn(chunk.things, chunk.count)) assert.ok(have.has(kind), `${kind} stands in piece ${chunk.chunk} before ${ROUND[world]} is ready`);
      roster.learn(chunk);
      for (const { kind } of chunk.chunk > first + 1 ? roster.of(chunk.chunk - 1)! : []) assert.ok(have.has(kind.id), `${kind.id} lives in piece ${chunk.chunk - 1} before ${ROUND[world]} is ready`);
    }
    const before = chunks.map(({ chunk }) => heightAt(3, chunk * CHUNK));
    openDoor(world - 1, end * CHUNK + LOOKS_AHEAD);
    for (const [k, old] of chunks.entries()) {
      assert.equal(heightAt(3, old.chunk * CHUNK), before[k]);
      const now = makeChunk({ chunk: old.chunk, stays: staysNow() });
      assert.deepEqual(now.land, old.land, `the land of piece ${old.chunk} changed when ${ROUND[world]} opened`);
      assert.deepEqual(now.things, old.things, `the things of piece ${old.chunk} changed when ${ROUND[world]} opened`);
    }
    for (const id of needsOf(ROUND[world])) have.add(id);
    first = end;
    while (sharesAt(first * CHUNK)[world] < 0.9) first++;
  }
});

test('the herd that the lion sneaks up on is there on a first visit', () => {
  const kinds = Array.from({ length: 6 }, (_, chunk) => groupsAtStart(chunk, CHUNK)).flat().flatMap(({ band }) => band.who.map(([id]) => id));
  assert.ok(kinds.length >= 5, `${kinds.length} kinds`);
  for (const id of [...kinds, 'crow'] as const) assert.ok(FIRST_OBJECTS.includes(id), `${id} is built too late`);
});
