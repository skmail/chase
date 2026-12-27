import { BEGIN } from '../src/game/chase/entrance-times.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fleeSpeedOf, groupOf, GROUP_STEP, isClear, membersOf, skyGroupOf, State, stateOf, type Member, type Moves } from '../src/game/life/herds.ts';
import { Roster } from '../src/game/life/roster.ts';
import { makeChunk } from '../src/game/world/chunk-job.ts';
import { heightAt, waterAt, wayX } from '../src/game/world/land.ts';
import { ROUND_LENGTH, WORLDS, staysNow } from '../src/game/world/worlds.ts';

const move = (seconds: number, speed: number) => ({ seconds, speed, frames: 24, first: 0 });
const MOVES: Moves = Object.fromEntries(Object.entries({
  Graze: move(11, 0), 'Look around': move(7, 0), Walk: move(1, 0.8), Leap: move(0.57, 4.9), Gallop: move(0.45, 6.9), Run: move(0.42, 1.7), Alert: move(6, 0), Hop: move(0.95, 0.4),
  Idle: move(5, 0), Peck: move(2.6, 0), Fly: move(0.18, 9.8), Swim: move(4, 0), Dabble: move(3.4, 0), Flap: move(2.4, 0), Soar: move(8, 9.7),
}));
const cells = Array.from({ length: Math.floor(ROUND_LENGTH / GROUP_STEP) }, (_, i) => i);

function membersOfRound(): { members: Member[]; roster: Roster } {
  const roster = new Roster();
  const members: Member[] = [];
  for (let chunk = -1; chunk <= 20; chunk++) {
    roster.learn(makeChunk({ chunk, stays: staysNow() }));
    // Without the elephants, which never flee: see family.test.ts.
    if (chunk > 0) members.push(...roster.of(chunk - 1)!.filter(({ stays }) => !stays));
  }
  return { members, roster };
}
const { members } = membersOfRound();

test('each world has groups close enough to each other that one is nearly always in view', () => {
  const groups = cells.map(groupOf).filter((group) => group !== null);
  for (const world of WORLDS) assert.ok(groups.filter((group) => group.world === world).length > 5);
  for (const { s, fleeS, alertS, d } of groups) {
    assert.ok(alertS < fleeS);
    assert.ok(fleeS < s);
    assert.ok(Math.abs(d) < 45);
  }
  assert.equal(skyGroupOf(0), null);
  assert.ok(members.length > 120);
});

test('the same group is the same each time', () => {
  const group = cells.map(groupOf).find((one) => one !== null)!;
  assert.deepEqual(membersOf(group, []), membersOf(group, []));
});

test('nobody crosses the way or stands in rock, and ducks float', () => {
  const state = new State();
  for (const member of members) {
    // The flock of the entrance bursts up on all sides, also over the way: the story does not run yet.
    if (member.on === 'air' || (member.kind.climb > 0 && member.fleesAt < BEGIN)) continue;
    if (!member.lane) assert.equal(isClear(member, member.flight, { long: 20, body: 0, blocks: [] }), true);
    if (member.on === 'water') assert.ok(heightAt(member.x, member.s) < waterAt(member.x, member.s));
    const side = Math.sign(member.x - wayX(member.s));
    for (let t = -12; t < 12; t += 0.25) {
      stateOf(member, MOVES, member.fleesAt + t, state);
      assert.ok((state.x - wayX(state.s)) * side > 3);
    }
  }
});

/** The most that a herd goes: its speed along the way, longer where the way itself goes across, and 0.05 for its own weaving. */
const alongAt = (s: number, speed: number): number => speed * Math.hypot(1, Math.abs(wayX(s + 0.5) - wayX(s - 0.5)) + 0.05) + 0.02;

test('no jump at any moment, and the feet go with the ground', () => {
  const [a, b] = [new State(), new State()];
  const step = 1 / 240;
  for (const member of members) for (let t = -4; t < 5; t += 0.05) {
    stateOf(member, MOVES, member.fleesAt + t, a);
    stateOf(member, MOVES, member.fleesAt + t + step, b);
    const gone = Math.hypot(b.x - a.x, b.s - a.s);
    assert.ok(gone < (member.lane ? alongAt(a.s, member.lane.speed) : member.on === 'air' ? 20 : fleeSpeedOf(member, MOVES) * 1.05 + 1) * step);
    if (a.now !== b.now || member.kind.climb > 0 || member.on === 'air' || t < 0) continue;
    const { speed, seconds } = MOVES[a.now];
    assert.ok(Math.abs((b.nowTurns - a.nowTurns) * speed * seconds * member.size - gone) < (member.lane ? gone * 0.01 + 1e-6 : 1e-6));
  }
});
