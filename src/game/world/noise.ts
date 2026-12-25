/** Noise from whole numbers, so that it is the same at metre 10 and at metre 10 million. */

/** A number from 0 to 1 for a place in a grid. */
export function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
}

const soft = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Smooth, from -1 to 1. */
export function noise(x: number, y: number, seed: number): number {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [soft(x - ix), soft(y - iy)];
  const low = hash(ix, iy, seed) * (1 - u) + hash(ix + 1, iy, seed) * u;
  const high = hash(ix, iy + 1, seed) * (1 - u) + hash(ix + 1, iy + 1, seed) * u;
  return (low * (1 - v) + high * v) * 2 - 1;
}

/** Several sizes of noise in one, from about -1 to 1. */
export function layers(x: number, y: number, seed: number, count: number): number {
  let [sum, size, all] = [0, 1, 0];
  for (let i = 0; i < count; i++) {
    sum += noise(x * (1 << i), y * (1 << i), seed + i * 17) * size;
    all += size;
    size *= 0.5;
  }
  return sum / all;
}

export const clamp = (value: number, low = 0, high = 1): number => Math.min(Math.max(value, low), high);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export function smooth(from: number, to: number, value: number): number {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** A row of numbers that is the same for the same seed. */
export class Dice {
  private count = 0;
  private readonly place: number;
  private readonly seed: number;
  constructor(place: number, seed: number) {
    this.place = place;
    this.seed = seed;
  }
  next(): number { return hash(this.place, this.count++, this.seed); }
  between(low: number, high: number): number { return low + (high - low) * this.next(); }
}
