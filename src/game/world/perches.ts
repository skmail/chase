import type { ObjectId } from '../objects/catalogue.ts';
import { obstacleOf, OBSTACLE_STEP } from './obstacles.ts';
import { sharesAt } from './worlds.ts';

/** A long flat rock beside the way of the gazelle. The lion runs up on it and dives from its high end. */
export interface Perch { s: number; d: number; id: ObjectId; /** To this side it lies from the way of the gazelle: 1 is right. */ side: 1 | -1 }

/** One round in so many has a rock: about once in each world. */
export const PERCH_EVERY = 3;
const FIRST = 1;
/** Metres of the way before the obstacle that ends the round. */
const BEFORE = 30.6;
/** Metres to the side in a cut of the gazelle, and from there to the middle of the rock. */
export const SIDE = 2.5;
export const PERCH_OUT = 1.85;
const IDS: readonly ObjectId[] = ['perch-moss', 'perch-gold', 'perch-red', 'perch-moss', 'perch-moss'];
/** The rock of a world, by its place in WORLDS. */
export const perchIn = (world: number): ObjectId => IDS[world];
export const PERCH_KINDS = [...new Set(IDS)];

/** The top of the rock as it is measured by scratch/rock/top.ts: it rises along the way. Metres over the ground at its middle. */
const TOP = { middle: 1.03, rise: 0.105, half: 2.15 };
/** The rock is sunk so far into the ground. */
export const PERCH_SINK = 0.06;

export const hasPerch = (index: number): boolean => (((index - FIRST) % PERCH_EVERY) + PERCH_EVERY) % PERCH_EVERY === 0 && index > 0;
/** Metres between two rocks, as a mean, and the round of the one that is nearest to a place. */
export const PERCH_STEP = PERCH_EVERY * OBSTACLE_STEP;
export const perchNear = (s: number): number => Math.max(Math.round((s - FIRST * OBSTACLE_STEP - 62 + BEFORE) / PERCH_STEP), 0) * PERCH_EVERY + FIRST;

/** The rock of a round. Ask `hasPerch` first. */
export function perchOf(index: number, side: 1 | -1): Perch {
  const { s, d } = obstacleOf(index);
  const shares = sharesAt(s - BEFORE);
  return { s: s - BEFORE, d: d + side * (SIDE + PERCH_OUT), id: IDS[shares.indexOf(Math.max(...shares))], side };
}

/** Height of the top over the ground below its middle, at so many metres after its middle, or null beside it. */
export const topAt = (after: number): number | null => (Math.abs(after) < TOP.half ? TOP.middle + TOP.rise * after : null);
