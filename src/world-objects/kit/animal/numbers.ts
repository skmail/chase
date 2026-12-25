/** Small calculations that every part of an animal needs. */
import * as MATHS from "../../maths/index.ts";

export type V3 = MATHS.Vector3;
export const vec = (x: number, y: number, z = 0): V3 => new MATHS.Vector3(x, y, z);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);
export const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
