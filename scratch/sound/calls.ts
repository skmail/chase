// What calls in one round, when, and how far from the way: node scratch/sound/calls.ts
import { SPEED } from '../../src/game/chase/story.ts';
import { CALL_STEP, callerOf } from '../../src/game/sound/callers.ts';
import { callsBetween } from '../../src/game/sound/voices.ts';
import { wayX } from '../../src/game/world/land.ts';
import { ROUND_LENGTH } from '../../src/game/world/worlds.ts';
const all: { at: number; take: string; beside: number }[] = [];
for (let cell = 0; cell < ROUND_LENGTH / CALL_STEP; cell++) { const one = callerOf(cell); if (one) all.push({ at: one.place.s / SPEED, take: one.take, beside: Math.abs(one.place.x - wayX(one.place.s)) }); }
for (let at = 6; at < ROUND_LENGTH / SPEED; at += 0.1) for (const one of callsBetween(at * SPEED, at, at + 0.1)) all.push({ at: one.at, take: `${one.take}!`, beside: Math.abs(one.place.x - wayX(one.place.s)) });
console.log(all.sort((a, b) => a.at - b.at).map(({ at, take, beside }) => `${at.toFixed(0)} s ${take} ${beside.toFixed(0)} m`).join(', '), `\n${all.length} calls in ${(ROUND_LENGTH / SPEED).toFixed(0)} s`);
