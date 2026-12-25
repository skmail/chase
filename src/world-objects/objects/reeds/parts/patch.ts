/** Where the plants of a patch stand, and what each of them looks like. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { clamp, mix } from "./strap.ts";

const GOLDEN = 2.39996;
export interface Spot {
  at: MATHS.Vector3;
  /** 0 in the middle, 1 at the edge. */
  out: number;
  /** Direction away from the middle, in radians. */
  way: number;
}
export interface Ground {
  width: number;
  depth: number;
  /** 0 is a round patch, 1 a row that follows a bank. */
  row: number;
}

/** Even but not regular, from the middle to the edge. */
export function spotsOf(count: number, { width, depth, row }: Ground, rng: Rng, first = 0): Spot[] {
  const loose = 0.55 * Math.sqrt((width * depth) / Math.max(count, 1));
  return Array.from({ length: count }, (_, i) => {
    const out = Math.sqrt((i + 0.5) / count);
    const angle = i * GOLDEN + first;
    // A patch has bays and tongues at its edge.
    const edge = 1 + 0.12 * out * Math.sin(angle * 3 + first * 5) + 0.07 * out * Math.sin(angle * 7);
    const x = Math.cos(angle) * out * edge * (width / 2) * 0.94;
    const z = Math.sin(angle) * out * edge * (depth / 2) * 0.94;
    const bow = row * width * 0.07 * Math.sin((x / width) * 5.4 + 0.6);
    return { at: new MATHS.Vector3(x + rng.range(-0.5, 0.5) * loose, 0, z + bow + rng.range(-0.5, 0.5) * loose), out, way: Math.atan2(z / depth, x / width) };
  });
}

/** Plants at the edge are lower, and none is as high as the next. */
export const tallOf = (out: number, low: number, rng: Rng) => clamp(mix(1, low, out ** 3 * 0.75) * rng.range(Math.max(low, 0.8), 1.02), 0.4, 1.05);
