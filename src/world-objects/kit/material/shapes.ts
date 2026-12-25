/** Small helpers for materials: soft steps, places that repeat with the tile, and fixed chances. */
import { UNITS } from "../draw.ts";

export const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);
/** 0 below `from`, 1 above `to`, soft between them. */
export function step(from: number, to: number, value: number): number {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}
/** The shortest way between two places, also over the side of the tile. */
export const across = (a: number, b: number) => a - b - UNITS * Math.round((a - b) / UNITS);
/** A fixed number from 0 to 1 for a whole number. */
export function chance(id: number, salt = 0): number {
  const h = Math.imul(id ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(salt + 1, 0x165667b1);
  const mixed = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((mixed ^ (mixed >>> 13)) >>> 0) / 4294967296;
}
/** A setting of a texture, or its usual value. */
export const setting = (value: unknown, usual: number) => (value === undefined ? usual : Number(value));
/**
 * How many of a thing go across the tile, from how many there are in a metre, so that crystals and rings have their real size on every object.
 * `metres` comes from `madeOf`.
 */
export const count = (perMetre: number, metres: unknown, most = 400) => clamp(Math.round(perMetre * setting(metres, 0.5)), 1, most);
/** Cells smaller than this would flicker. */
export const MOST_CELLS = 128;
