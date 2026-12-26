import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ELEPHANTS, familyIn } from '../src/game/life/family.ts';
import { State, stateOf, type Moves } from '../src/game/life/herds.ts';
import { heightAt, waterAt, wayX } from '../src/game/world/land.ts';

const CHUNK = 48;
const families = Array.from({ length: 180 }, (_, chunk) => familyIn(chunk * CHUNK, CHUNK, [])).filter((family) => family.length > 0);
const move = (seconds: number, speed: number) => ({ seconds, speed, frames: 30, first: 0 });
const MOVES: Moves = { Walk: move(2.7, 0.8), Drink: move(14, 0), 'Raise trunk': move(8, 0) };

test('the whole family of elephants is at the lake of each round, away from the chase', () => {
  assert.ok(families.length >= 3, `${families.length} families`);
  for (const family of families) {
    assert.deepEqual(family.map(({ kind }) => kind.id), ELEPHANTS);
    for (const { x, s } of family) assert.ok(Math.abs(x - wayX(s)) > 11, `${Math.abs(x - wayX(s))} m beside the way`);
  }
});

test('elephants never flee, never jump and never go under water', () => {
  const [state, last] = [new State(), new State()];
  for (const member of families[0]) for (let seconds = member.s / 12 - 20; seconds < member.s / 12 + 10; seconds += 1 / 30) {
    stateOf(member, MOVES, seconds, state);
    if (last.now !== '') assert.ok(Math.hypot(state.x - last.x, state.s - last.s) < 0.05 && Math.abs(state.weight - last.weight) < 0.06, `${member.kind.id} jumps`);
    assert.ok(waterAt(state.x, state.s) - heightAt(state.x, state.s) < 0.7, `${member.kind.id} is in deep water`);
    Object.assign(last, state);
    if (seconds + 1 / 30 >= member.s / 12 + 10) last.now = '';
  }
});
