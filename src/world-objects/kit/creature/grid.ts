/** Heads that are traced whole, each in the grid of its own photos: x ahead of the eyes, y up, z to the side, and the pupils 32 units apart. */
import type { HeadLines } from "../animal/head-lines.ts";
import type { FaceTraits } from "../animal/tables/heads.ts";
import { clamp } from "../animal/numbers.ts";
import type { HeadFrame } from "./frame.ts";

export type P3 = readonly [x: number, y: number, z: number];
/** From the eyes to the end of the nose and back to the poll, its height at the eyes, and half its width there. */
export type TracedHead = readonly [nose: number, back: number, tall: number, half: number];
const CAT_HEAD: TracedHead = [38.5, 56, 68, 20.55];
export const BEAR_HEAD: TracedHead = [56, 52, 75, 25];
export const GIRAFFE_HEAD: TracedHead = [117, 69, 87, 33];

/** From this part of it on, a head is that of a big cat: a face is never half of one and half of another. */
export const isBigCat = ({ traits }: { traits: FaceTraits }): boolean => traits.chin > 0.7;
export const isBear = ({ traits }: { traits: FaceTraits }): boolean => traits.bear > 0.7;
export const isElephant = ({ traits }: { traits: FaceTraits }): boolean => traits.elephant > 0.7;
export const isGiraffe = ({ traits }: { traits: FaceTraits }): boolean => traits.giraffe > 0.7;
/** The bar of bone over both eyes is that of an ape. */
export const isGorilla = ({ traits }: { traits: FaceTraits }): boolean => traits.brow > 0.7;

/** The grid of the photos on the head of this animal. */
export function gridOf(frame: HeadFrame, { nose, back, top, bottom, half }: HeadLines, traced: TracedHead = CAT_HEAD) {
  const [ahead, behind, high, wide] = [nose / traced[0], back / traced[1], (top[4]! - bottom[4]!) / traced[2], half[4]! / traced[3]];
  const axes = [frame.ahead, frame.over, frame.side] as const;
  const size = ([x, y, z]: P3) => [x * ahead * frame.cm, y * high * frame.cm, z * wide * frame.cm] as const;
  const at = (x: number, y: number, z = 0) => frame.at(x * (x > 0 ? ahead : behind), y * high, z * wide);
  /** A place on the head in the grid. */
  const of = (x: number, y: number, z: number): P3 => [x / (x > 0 ? ahead : behind), y / high, z / wide];
  return { axes, at, of, size, unit: high * frame.cm, high, wide };
}

type Row = readonly [x: number, top: number, bottom: number, half: number];
/** The rows of a table with a smooth curve between them: light shows every corner of a line as a band around the face. */
export function softened(rows: readonly Row[]): Row[] {
  const at = (i: number) => rows[clamp(i, 0, rows.length - 1)]!;
  return Array.from({ length: (rows.length - 1) * 4 + 1 }, (_, n) => {
    const [i, t] = [Math.floor(n / 4), (n % 4) / 4];
    const value = (k: 0 | 1 | 2 | 3) => {
      const [a, b, c, d] = [at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k]];
      return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    };
    return [value(0), value(1), value(2), value(3)];
  });
}
