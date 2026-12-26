import * as MATHS from "../../../maths/index.ts";

export interface Rest {
  /** Length between two neighbours. */
  step: number;
  /** Half the thickness of the line where it lies on itself. */
  radius: number;
  /** Lowest height of each point. */
  floor: readonly number[];
  pinned: readonly boolean[];
  /** 0 is limp, 1 keeps the bends that it has. */
  stiff: number;
  /** A round post at this place. */
  post?: { x: number; z: number; radius: number };
  rounds: number;
}

/** Lets a line sink under its weight until it lies on the ground and on itself. It slides little, as heavy chain and hemp do. */
export function settle(points: MATHS.Vector3[], { step, radius, floor, pinned, stiff, post, rounds }: Rest): void {
  const count = points.length;
  const p = new Float64Array(count * 3);
  points.forEach((point, i) => point.toArray(p, i * 3));
  const bends = points.map((point, i) => (i + 2 < count ? Math.min(Math.max(point.distanceTo(points[i + 2]!), step * 1.5), step * 2) : 0));
  const skip = Math.ceil((radius * 2.6) / step) + 1;
  const highest = Math.max(...points.map(({ y }) => y));
  const sink = Math.max(step * 0.06, (highest / rounds) * 0.6);
  let pairs: number[] = [];
  /** Moves two points along the line between them, `amount` of the way to the wanted distance. */
  const pull = (i: number, j: number, wanted: number, amount: number, onlyApart: boolean) => {
    const [a, b] = [i * 3, j * 3];
    const [x, y, z] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
    const far = Math.sqrt(x * x + y * y + z * z) || 1e-6;
    if (onlyApart && far >= wanted) return;
    const [free, other] = [pinned[i] ? 0 : 1, pinned[j] ? 0 : 1];
    if (free + other === 0) return;
    const by = (((far - wanted) / far) * amount) / (free + other);
    for (const [at, share] of [[a, free * by], [b, -other * by]] as const) {
      p[at] = p[at]! + x * share;
      p[at + 1] = p[at + 1]! + y * share;
      p[at + 2] = p[at + 2]! + z * share;
    }
  };
  for (let round = 0; round < rounds; round++) {
    if (round % 5 === 0) {
      pairs = [];
      const near = (radius * 2 + step * 0.7) ** 2;
      for (let i = 0; i < count; i++) {
        for (let j = i + skip; j < count; j++) {
          const [x, y, z] = [p[i * 3]! - p[j * 3]!, p[i * 3 + 1]! - p[j * 3 + 1]!, p[i * 3 + 2]! - p[j * 3 + 2]!];
          if (x * x + y * y + z * z < near) pairs.push(i, j);
        }
      }
    }
    const before = p.slice();
    const falls = round < rounds * 0.85;
    for (let i = 0; i < count; i++) if (!pinned[i] && falls) p[i * 3 + 1] = p[i * 3 + 1]! - sink;
    for (let turn = 0; turn < 5; turn++) {
      for (let i = 0; i + 1 < count; i++) pull(i, i + 1, step, 1, false);
      if (stiff > 0) for (let i = 0; i + 2 < count; i++) pull(i, i + 2, bends[i]!, stiff, false);
      for (let k = 0; k < pairs.length; k += 2) pull(pairs[k]!, pairs[k + 1]!, radius * 2, 0.8, true);
      for (let i = 0; i < count; i++) {
        if (pinned[i]) continue;
        const at = i * 3;
        if (post) {
          const [x, z] = [p[at]! - post.x, p[at + 2]! - post.z];
          const far = Math.hypot(x, z) || 1e-6;
          if (far < post.radius + radius) {
            p[at] = post.x + (x / far) * (post.radius + radius);
            p[at + 2] = post.z + (z / far) * (post.radius + radius);
          }
        }
        p[at + 1] = Math.max(p[at + 1]!, floor[i]!);
      }
    }
    // What touches something hardly slides.
    for (let i = 0; i < count; i++) {
      if (pinned[i]) continue;
      const hold = p[i * 3 + 1]! < floor[i]! + radius * 0.1 ? 0.55 : 0.3;
      for (const d of [0, 2]) p[i * 3 + d] = p[i * 3 + d]! + (before[i * 3 + d]! - p[i * 3 + d]!) * hold;
    }
  }
  points.forEach((point, i) => point.fromArray(p, i * 3));
}

/**
 * A tight overhand knot in a line of radius 1 that runs along y. A long rope was tied and pulled tight in a calculation, and these
 * are places along its middle.
 */
const KNOT: readonly (readonly [number, number, number])[] = [[0, -9, 0], [-0.25, -7.2, 0], [-0.85, -5.2, 0], [-1.21, -3.34, 0], [-1.15, -2.32, -0.07], [-1.17, -1.32, -0.3], [-1.12, -0.4, -0.73], [-0.87, 0.43, -1.26], [-0.35, 1.12, -1.78], [0.43, 1.69, -2.08], [1.33, 2.14, -2.09], [2.2, 2.49, -1.72], [2.86, 2.75, -1.02], [3.16, 2.91, -0.08], [3.27, 2.92, 0.92], [3.16, 2.72, 1.89], [2.8, 2.33, 2.73], [2.23, 1.81, 3.37], [1.54, 1.23, 3.8], [0.79, 0.62, 4.05], [0.01, -0.01, 4.13], [-0.77, -0.64, 4.05], [-1.52, -1.25, 3.8], [-2.21, -1.83, 3.38], [-2.78, -2.36, 2.74], [-3.15, -2.75, 1.9], [-3.26, -2.96, 0.93], [-3.17, -2.97, -0.07], [-2.87, -2.83, -1.02], [-2.2, -2.59, -1.72], [-1.33, -2.25, -2.09], [-0.43, -1.79, -2.07], [0.35, -1.23, -1.75], [0.86, -0.52, -1.24], [1.11, 0.31, -0.71], [1.16, 1.24, -0.29], [1.14, 2.25, -0.07], [1.21, 3.27, 0], [0.85, 5.2, 0], [0.25, 7.2, 0], [0, 9, 0]];
export const knotPath = (): MATHS.Vector3[] => KNOT.map(([x, y, z]) => new MATHS.Vector3(x, y, z));

/** The same curve with points at even distances of about `step`. */
export function evenly(path: readonly MATHS.Vector3[], step: number): MATHS.Vector3[] {
  const sums = [0];
  for (let i = 1; i < path.length; i++) sums.push(sums[i - 1]! + path[i]!.distanceTo(path[i - 1]!));
  const long = sums.at(-1)!;
  const count = Math.max(Math.round(long / step), 2);
  let k = 0;
  return Array.from({ length: count + 1 }, (_, i) => {
    const wanted = (i / count) * long;
    while (k < path.length - 2 && sums[k + 1]! < wanted) k++;
    const t = (wanted - sums[k]!) / (sums[k + 1]! - sums[k]! || 1);
    const at = (n: number) => path[Math.min(Math.max(n, 0), path.length - 1)]!;
    const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    const bend = (one: number, two: number, three: number, four: number) =>
      0.5 * (2 * two + (three - one) * t + (2 * one - 5 * two + 4 * three - four) * t * t + (3 * two - one - 3 * three + four) * t * t * t);
    return new MATHS.Vector3(bend(a.x, b.x, c.x, d.x), bend(a.y, b.y, c.y, d.y), bend(a.z, b.z, c.z, d.z));
  });
}
