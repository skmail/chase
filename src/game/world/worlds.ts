import { smooth } from './noise.ts';

/** All worlds, in the order of `Shares`. */
export const WORLDS = ['forest', 'grassland', 'canyon', 'marsh', 'twilight'] as const;
export type WorldName = (typeof WORLDS)[number];
/** The share of each world, in the order of WORLDS. The sum is 1. */
export type Shares = [forest: number, grassland: number, canyon: number, marsh: number, twilight: number];

/** The worlds that the chase comes through, one after the other. After the last one comes the first one again. */
export const ROUND: readonly WorldName[] = ['forest'];

/** Metres of one world, and of the change into the next one: about 30 and 8 seconds of the chase. */
export const WORLD_LENGTH = 420;
export const CHANGE_LENGTH = 110;
export const ROUND_LENGTH = WORLD_LENGTH * ROUND.length;

/** The worlds at `s` metres of the way. */
export function sharesAt(s: number, out: Shares = [0, 0, 0, 0, 0]): Shares {
  out.fill(0);
  const place = s / WORLD_LENGTH;
  const index = Math.floor(place);
  const into = (place - index) * WORLD_LENGTH;
  const half = CHANGE_LENGTH / 2;
  const count = ROUND.length;
  const at = (step: number) => WORLDS.indexOf(ROUND[(((index + step) % count) + count) % count]);
  const next = smooth(WORLD_LENGTH - half, WORLD_LENGTH + half, into);
  const before = 1 - smooth(-half, half, into);
  out[at(0)] = 1 - next - before;
  out[at(1)] += next;
  out[at(-1)] += before;
  return out;
}

/** How far the change from one world into the next is, 0 to 1 and 0 again: the camera rises with it. */
export function changeAt(s: number): number {
  const into = ((s % WORLD_LENGTH) + WORLD_LENGTH) % WORLD_LENGTH;
  const from = Math.min(into, WORLD_LENGTH - into);
  return 1 - smooth(CHANGE_LENGTH * 0.2, CHANGE_LENGTH * 0.75, from);
}
