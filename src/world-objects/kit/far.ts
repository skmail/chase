/**
 * The form that one only sees from far away. There the limit counts more than the form of a single leaf: large leaves go too, and those
 * that stay become wider, so that together they cover as much as before.
 */

/** With fewer triangles than this an object is only for far away. */
export const FAR = 2000;
/** So much wider a blade may become, and so much larger a leaf that is nearly as wide as long. */
const [WIDER, LARGER] = [7, 2.2];
/** A piece that is narrower than this share of its length is a blade or a frond: it keeps its length. */
const NARROW = 0.42;
/** A piece whose foot is this near to the ground, in parts of its length, stands on it: larger, it would go into the ground. */
const STANDS = 0.15;

/** The corners of so many triangles, in whole pieces. The same pieces stay when the number changes a little. */
export function fewestPieces(index: Uint32Array, pieceOf: (at: number) => number, rank: Float32Array, triangles: number): Uint32Array {
  const own = new Uint32Array(rank.length);
  for (let i = 0; i < index.length; i += 3) own[pieceOf(i)]!++;
  const stays = new Uint8Array(rank.length);
  let left = triangles;
  for (const piece of [...rank.keys()].filter((name) => own[name]! > 0).toSorted((a, b) => rank[a]! - rank[b]!)) {
    // One leaf at least, or a plant is bare.
    if (own[piece]! > left && left < triangles) continue;
    left -= own[piece]!;
    stays[piece] = 1;
  }
  return index.filter((_, i) => stays[pieceOf(i - (i % 3))] === 1);
}

type Point = readonly [number, number, number];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The place of a piece: its middle, how far it goes from there, and the directions of its length and of its width. */
interface Lie {
  middle: Point;
  far: number;
  across: number;
  width: Point;
}

function lieOf(points: readonly Point[]): Lie {
  const middle = [0, 1, 2].map((k) => points.reduce((sum, point) => sum + point[k]!, 0) / points.length) as unknown as Point;
  const away = points.map((point): Point => [point[0] - middle[0], point[1] - middle[1], point[2] - middle[2]]);
  const long = away.reduce((best, one) => (dot(one, one) > dot(best, best) ? one : best));
  // Also a leaf that is bent like a bow has one width, square to its length and to each of its faces.
  let sum: Point = [0, 0, 0];
  for (let i = 0; i < away.length; i += 3) {
    const [a, b, c] = [away[i]!, away[i + 1]!, away[i + 2]!];
    const side = cross(long, cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    const way = dot(side, sum) < 0 ? -1 : 1;
    sum = [sum[0] + side[0] * way, sum[1] + side[1] * way, sum[2] + side[2] * way];
  }
  const size = Math.hypot(...sum) || 1;
  const width: Point = [sum[0] / size, sum[1] / size, sum[2] / size];
  return { middle, far: Math.hypot(...long), across: Math.max(...away.map((one) => Math.abs(dot(one, width)))), width };
}

/** Makes each piece so large that all together cover `more` times what they do. `names` has the piece of each corner. */
export function spread(position: Float32Array, names: readonly number[], more: number): void {
  const pieces = new Map<number, number[]>();
  for (const [i, name] of names.entries()) {
    if (!pieces.has(name)) pieces.set(name, []);
    pieces.get(name)!.push(i * 3);
  }
  for (const corners of pieces.values()) {
    const points = corners.map((at): Point => [position[at]!, position[at + 1]!, position[at + 2]!]);
    const { middle, far, across, width } = lieOf(points);
    const isStanding = Math.min(...points.map(([, y]) => y)) < far * STANDS;
    const keepsLength = across < far * NARROW || isStanding;
    // A blade never gets wider than a leaf that is nearly round.
    const wide = Math.min(more, WIDER, Math.max((far * NARROW) / (across || 1), isStanding ? LARGER : 1)) - 1;
    const larger = Math.min(Math.sqrt(more), LARGER);
    for (const [n, at] of corners.entries()) {
      const away: Point = [points[n]![0] - middle[0], points[n]![1] - middle[1], points[n]![2] - middle[2]];
      const out = dot(away, width) * wide;
      for (let k = 0; k < 3; k++) position[at + k] = keepsLength ? points[n]![k]! + width[k]! * out : middle[k]! + away[k]! * larger;
    }
  }
}
