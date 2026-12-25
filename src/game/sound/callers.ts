import type { SoundPlace } from '../../engine/audio/audio-out.ts';
import { Dice, mix } from '../world/noise.ts';
import { heightAt, wayX } from '../world/land.ts';
import { sharesAt, WORLDS, type WorldName } from '../world/worlds.ts';
import type { TakeName } from './takes.ts';

/** An animal that calls from its own place. beside: metres from the way. high: metres over the ground. */
interface Kind { take: TakeName; chance: number; beside: readonly [number, number]; high: readonly [number, number]; gain: number; near: number }
export interface Caller extends Omit<Kind, 'chance' | 'beside' | 'high'> { place: SoundPlace; rate: number }

const CRICKET: Kind = { take: 'cricket', chance: 0.5, beside: [3, 9], high: [0.1, 0.4], gain: 0.1, near: 3 };
const WINGS: Kind = { take: 'wings', chance: 0.12, beside: [4, 10], high: [0.8, 3], gain: 0.4, near: 5 };
const LIVES: Record<WorldName, readonly Kind[]> = {
  forest: [
    { take: 'robin', chance: 0.16, beside: [10, 22], high: [6, 11], gain: 0.13, near: 8 },
    { take: 'pigeon', chance: 0.14, beside: [16, 34], high: [9, 15], gain: 0.17, near: 9 },
    WINGS,
  ],
  grassland: [CRICKET, WINGS],
  canyon: [{ take: 'eagle', chance: 0.18, beside: [6, 24], high: [28, 45], gain: 0.5, near: 14 }, { take: 'stones', chance: 0.25, beside: [12, 16], high: [3, 9], gain: 0.5, near: 7 }],
  marsh: [{ take: 'frog', chance: 0.4, beside: [5, 14], high: [0.05, 0.1], gain: 0.3, near: 5 }, WINGS],
  twilight: [
    { take: 'owl', chance: 0.2, beside: [12, 26], high: [7, 12], gain: 0.4, near: 10 },
    { ...CRICKET, chance: 0.3, gain: 0.07 },
  ],
};

/** Metres of the way in which at most one animal calls. */
export const CALL_STEP = 15;

/** Who calls in a part of the way, or null. A pure function of its number, like the land itself. */
export function callerOf(cell: number): Caller | null {
  const dice = new Dice(cell, 4211);
  const s = (cell + dice.next()) * CALL_STEP;
  let pick = dice.next();
  const world = WORLDS[sharesAt(s).findIndex((share) => (pick -= share) < 0)] ?? WORLDS[0];
  let luck = dice.next();
  const kind = LIVES[world].find(({ chance }) => (luck -= chance) < 0);
  if (!kind) return null;
  const { take, gain, near, beside, high } = kind;
  const x = wayX(s) + mix(...beside, dice.next()) * (dice.next() < 0.5 ? -1 : 1);
  return { take, gain, near, rate: dice.between(0.94, 1.06), place: { x, y: heightAt(x, s) + mix(...high, dice.next()), s } };
}
