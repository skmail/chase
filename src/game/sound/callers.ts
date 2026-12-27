import type { SoundPlace } from '../../engine/audio/audio-out.ts';
import { Dice, mix } from '../world/noise.ts';
import { heightAt, wayX } from '../world/land.ts';
import { sharesAt, WORLDS, type WorldName } from '../world/worlds.ts';
import type { TakeName } from './takes.ts';

/** An animal that calls from its own place. beside: metres from the way, the near ones as often as the far ones. high: metres over the ground. */
interface Kind { take: TakeName; chance: number; beside: readonly [number, number]; high: readonly [number, number]; gain: number; near: number }
export interface Caller extends Omit<Kind, 'chance' | 'beside' | 'high'> { place: SoundPlace; rate: number }

const CRICKET: Kind = { take: 'cricket', chance: 0.5, beside: [3, 9], high: [0.1, 0.4], gain: 0.15, near: 3 };
/** Deer and zebras that nobody sees: they are somewhere in the land. */
const FAR_DEER: Kind = { take: 'bark', chance: 0.05, beside: [45, 130], high: [1, 1.4], gain: 0.75, near: 14 };
const HERD: Kind = { take: 'nicker', chance: 0.1, beside: [9, 60], high: [1, 1.5], gain: 0.52, near: 8 };
const CROW: Kind = { take: 'caw', chance: 0.07, beside: [18, 120], high: [6, 22], gain: 0.45, near: 14 };
const LIVES: Record<WorldName, readonly Kind[]> = {
  forest: [
    { take: 'blackbird', chance: 0.14, beside: [9, 60], high: [6, 14], gain: 0.3, near: 9 },
    { take: 'songbird', chance: 0.16, beside: [7, 45], high: [4, 12], gain: 0.2, near: 8 },
    { take: 'pigeon', chance: 0.12, beside: [14, 70], high: [9, 15], gain: 0.27, near: 11 },
    { take: 'robin', chance: 0.1, beside: [7, 40], high: [2, 8], gain: 0.24, near: 8 },
    { take: 'woodpecker', chance: 0.07, beside: [20, 90], high: [7, 14], gain: 0.6, near: 13 },
    CROW, { ...FAR_DEER, chance: 0.1 },
  ],
  grassland: [
    { ...CRICKET, chance: 0.2 }, HERD, { ...CROW, chance: 0.05 },
    { take: 'bray', chance: 0.05, beside: [60, 160], high: [1, 1.5], gain: 0.75, near: 16 },
    { take: 'songbird', chance: 0.08, beside: [8, 50], high: [0.5, 3], gain: 0.15, near: 8 },
  ],
  canyon: [
    { take: 'eagle', chance: 0.2, beside: [6, 60], high: [28, 45], gain: 0.75, near: 14 }, { take: 'stones', chance: 0.2, beside: [12, 16], high: [3, 9], gain: 0.75, near: 7 },
    { ...CROW, chance: 0.18, beside: [10, 45], high: [14, 30] },
  ],
  marsh: [
    { take: 'frog', chance: 0.18, beside: [4, 40], high: [0.05, 0.1], gain: 0.45, near: 5 }, { take: 'curlew', chance: 0.07, beside: [25, 130], high: [1, 9], gain: 0.42, near: 14 },
    { take: 'moorhen', chance: 0.12, beside: [8, 60], high: [0.1, 0.3], gain: 0.38, near: 8 }, { take: 'quack', chance: 0.1, beside: [14, 90], high: [0.2, 3], gain: 0.42, near: 9 },
  ],
  twilight: [
    { take: 'owl', chance: 0.1, beside: [12, 80], high: [7, 12], gain: 0.6, near: 11 }, { take: 'nightbird', chance: 0.13, beside: [8, 55], high: [2, 9], gain: 0.3, near: 8 },
    { ...CRICKET, chance: 0.2, gain: 0.11 }, { ...FAR_DEER, chance: 0.05 }, { ...HERD, chance: 0.06 },
  ],
};
/** Parts of the way in which no animal calls twice. */
const REST = 4;

/** Metres of the way in which at most one animal calls. */
export const CALL_STEP = 15;

/** Who calls in a part of the way, or null. A pure function of its number, like the land itself. */
export function callerOf(cell: number): Caller | null {
  const caller = pickOf(cell);
  for (let before = 1; caller && before <= REST; before++) if (pickOf(cell - before)?.take === caller.take) return null;
  return caller;
}

function pickOf(cell: number): Caller | null {
  const dice = new Dice(cell, 4211);
  const s = (cell + dice.next()) * CALL_STEP;
  let pick = dice.next();
  const world = WORLDS[sharesAt(s).findIndex((share) => (pick -= share) < 0)] ?? WORLDS[0];
  let luck = dice.next();
  const kind = LIVES[world].find(({ chance }) => (luck -= chance) < 0);
  if (!kind) return null;
  const { take, gain, near, beside, high } = kind;
  const x = wayX(s) + beside[0] * (beside[1] / beside[0]) ** dice.next() * (dice.next() < 0.5 ? -1 : 1);
  return { take, gain, near, rate: dice.between(0.9, 1.1), place: { x, y: heightAt(x, s) + mix(...high, dice.next()), s } };
}
