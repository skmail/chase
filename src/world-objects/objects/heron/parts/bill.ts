import { mix, smooth } from "../../../kit/animal.ts";
import type { BirdSpecies } from "../../../kit/bird.ts";

type Row = BirdSpecies["head"]["upper"][number];
type XY = readonly [number, number];
export interface BillShape {
  /** In parts of the height unit. */
  long: number;
  deep: number;
  wide: number;
  /** How far it turns down to its end, in radians, and if it does so all along (0) or in one place (1). */
  bend: number;
  knee: number;
  /** The plate at its end. */
  spoon: number;
  hook: number;
}
/** Where the horn begins on the head. */
export const BILL_ROOT: XY = [0.16, -0.004];
const [ROWS, STEPS] = [11, 48];
const [GAP, INSIDE] = [0.0036, 0.009];

const turnAt = ({ bend, knee, hook }: BillShape, t: number) => -bend * mix(t, smooth(0.3, 0.62, t), knee) - hook * 1.5 * smooth(0.86, 1, t);

/** The line between both halves of the bill: a place on it, and which way it goes there. */
export function mouthLine(shape: BillShape): (t: number) => { at: XY; way: number } {
  const points: XY[] = [BILL_ROOT];
  for (let i = 0; i < STEPS; i++) {
    const way = turnAt(shape, (i + 0.5) / STEPS);
    const [x, y] = points[i]!;
    points.push([x + (Math.cos(way) * shape.long) / STEPS, y + (Math.sin(way) * shape.long) / STEPS]);
  }
  return (t) => {
    const at = Math.min(Math.max(t, 0), 1) * STEPS;
    const i = Math.min(Math.floor(at), STEPS - 1);
    const [a, b] = [points[i]!, points[i + 1]!];
    return { at: [mix(a[0], b[0], at - i), mix(a[1], b[1], at - i)], way: turnAt(shape, t) };
  };
}

/** Both halves of the bill as the kit takes them: ridge, edge of the mouth and half the width, from the root to the end. */
export function billOf(shape: BillShape, count = ROWS): Pick<BirdSpecies["head"], "upper" | "lower"> {
  const line = mouthLine(shape);
  const { deep, wide, spoon, knee, bend } = shape;
  const rows = (isUpper: boolean) => Array.from({ length: count }, (_, i): Row => {
    // The lower half ends a little before the upper one.
    const t = (i / (count - 1)) ** 0.92 * (isUpper ? 1 : 0.975);
    const { at: [x, y], way } = line(t);
    const plate = spoon * smooth(0.6, 0.86, t) * Math.sqrt(Math.max(1 - Math.max((t - 0.86) / 0.145, 0) ** 2, 0));
    // A bill that bends in one place is a trough: as deep there as at its root.
    const full = knee * Math.min(bend, 1.2) * 0.55 * smooth(0.1, 0.45, t) * smooth(1, 0.6, t);
    const thin = Math.max(1 - t ** 1.15 + full, 0) * (1 - 0.45 * Math.min(spoon, 1) * smooth(0.25, 0.7, t));
    const high = (isUpper ? 0.0225 : 0.0175) * deep * thin + 0.0014;
    const half = 0.0165 * wide * Math.max(1 - t ** 1.05 + full * 0.5, 0) + 0.036 * plate + 0.0012;
    const off = (by: number): XY => [x - Math.sin(way) * by, y + Math.cos(way) * by];
    // Between both halves there is a line of shade, or their edges would lie in each other.
    if (isUpper) return [off(high), [x, y], half];
    // Inside the head it begins further back, so the ends of both never lie in one plane.
    const [edge, keel] = [off(-GAP * mix(1, 0.6, t)), off(-high - GAP * mix(1, 0.3, t))];
    return i > 0 ? [edge, keel, half * 0.93] : [[edge[0] - INSIDE, edge[1]], [keel[0] - INSIDE, keel[1]], half * 0.93];
  });
  return { upper: rows(true), lower: rows(false) };
}
/** The slit of the nose. The kit looks for it along the ridge and then straight up, also when the bill points down. */
export function nostrilOf(upper: readonly Row[]): XY {
  const share = 0.62;
  const [from, to] = [upper[0]![0], upper[2]![0]];
  const [near, far] = [upper[1]!, upper[2]!];
  const t = share * 2 - 1;
  return [mix(from[0], to[0], share), mix(mix(near[1][1], far[1][1], t), mix(near[0][1], far[0][1], t), 0.5)];
}
