import { mix, smooth, type V3, vec } from "../../../kit/animal.ts";

/** The middle line of a neck. Its way ahead turns from the breast to the head: forward, back over itself, and forward again. */
export interface NeckShape {
  /** The mean direction, in radians over the ground: a quarter turn is upright. */
  up: number;
  /** How far it swings from that to both sides, in radians. 0 is straight, 2 is folded in flight. */
  swing: number;
  /** In parts of the height unit. */
  long: number;
  /** Where the bill points, in radians. The last joints bend over to it. */
  bill: number;
}
/** So much steeper than the bill the neck may come to the skull. */
const [STEEP, SOFT] = [0.85, 0.25] as const;
/** Where the kink sits: the long bones of a heron are over its middle. */
const KINK = 1.12;

/** The way ahead at a place from 0 (breast) to 1 (skull). */
export function wayAt({ up, swing, bill }: NeckShape, s: number): number {
  const t = Math.min(Math.max(s, 0), 1);
  const way = up - swing * Math.cos(Math.PI * 2 * t ** KINK) * mix(1, 0.55, smooth(0.62, 1, t));
  // Softly down to the steepest way that the skull allows.
  const over = (way - bill - STEEP) / SOFT;
  return way - (over > 20 ? over : Math.log1p(Math.exp(over))) * SOFT * smooth(0.66, 1.02, t);
}

/** A thick short neck cannot fold as tightly as a long slim one, or it would go through itself. */
export const mostSwing = (long: number, thick: number) => long / (0.44 * thick);
export const mixNeck = (a: NeckShape, b: NeckShape, t: number): NeckShape => ({ up: mix(a.up, b.up, t), swing: mix(a.swing, b.swing, t), long: mix(a.long, b.long, t), bill: mix(a.bill, b.bill, t) });
/** In the air herons fold the neck to an S on the shoulders (0), and storks, cranes and flamingos stretch it ahead (1). */
export function neckInAir(long: number, thick: number, stretch: number): NeckShape {
  const folded: NeckShape = { up: 1.18, swing: Math.min(2.02, mostSwing(long, thick)), long: long * 0.94, bill: -0.03 };
  return mixNeck(folded, { up: 0.1, swing: 0.13, long, bill: -0.06 }, stretch);
}

const STEPS = 60;
/** The line itself, from its root at 0, 0. */
export function lineOf(shape: NeckShape): (s: number) => V3 {
  const points = [vec(0, 0)];
  for (let i = 0; i < STEPS; i++) {
    const way = wayAt(shape, (i + 0.5) / STEPS);
    points.push(points[i]!.clone().add(vec(Math.cos(way), Math.sin(way)).multiplyScalar(shape.long / STEPS)));
  }
  return (s) => {
    const at = Math.min(Math.max(s, 0), 1) * STEPS;
    const i = Math.min(Math.floor(at), STEPS - 1);
    return points[i]!.clone().lerp(points[i + 1]!, at - i);
  };
}

/** Sections 7 to 14 of the body along the neck. */
export const PLACES = [0, 0.1, 0.24, 0.4, 0.56, 0.73, 0.88, 1] as const;
export const ROOT = 7;
/** From this section on everything hangs on the head. */
export const HEAD_FROM = 13.9;
/** The place on the neck of a section. Below 0 it is in the trunk. */
export function placeOf(key: number): number {
  const at = key - ROOT;
  if (at <= 0) return at * 0.1;
  const i = Math.min(Math.floor(at), PLACES.length - 2);
  return mix(PLACES[i]!, PLACES[i + 1]!, Math.min(at - i, 1));
}
