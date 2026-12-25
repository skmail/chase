/** Finds the single pieces of a surface: leaves, feathers, stalks, screws. */
import { CORNER, type Welded } from "./weld.ts";

/** Leaves or feathers: which one each place belongs to, and what is known of each. */
export interface Scraps {
  of: Uint32Array;
  /** Fixed for each piece, so that the same ones are left when the share changes a little. */
  rank: Float32Array;
  /** From corner to corner, in metres. */
  size: Float32Array;
  count: number;
}

export function scrapsOf({ index, place, places, corners }: Welded): Scraps {
  const parent = Uint32Array.from({ length: places }, (_, i) => i);
  const root = (at: number): number => {
    let i = at;
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (let i = 0; i < index.length; i += 3) {
    const a = root(place[index[i]!]!);
    parent[root(place[index[i + 1]!]!)] = a;
    parent[root(place[index[i + 2]!]!)] = a;
  }
  const names = new Map<number, number>();
  const of = Uint32Array.from({ length: places }, (_, at) => {
    const top = root(at);
    if (!names.has(top)) names.set(top, names.size);
    return names.get(top)!;
  });
  const count = names.size;
  const rank = Float32Array.from({ length: count }, (_, i) => {
    const mixed = Math.imul(i ^ (i >>> 7) ^ 0x3c6ef372, 0x9e3779b1);
    return (Math.imul(mixed ^ (mixed >>> 15), 0x5bd1e995) >>> 0) / 2 ** 32;
  });
  const [low, high] = [new Float32Array(count * 3).fill(Infinity), new Float32Array(count * 3).fill(-Infinity)];
  for (const corner of index) {
    const at = of[place[corner]!]! * 3;
    for (let k = 0; k < 3; k++) {
      const value = corners[corner * CORNER + k]!;
      low[at + k] = Math.min(low[at + k]!, value);
      high[at + k] = Math.max(high[at + k]!, value);
    }
  }
  const size = Float32Array.from({ length: count }, (_, i) => Math.max(0, Math.hypot(high[i * 3]! - low[i * 3]!, high[i * 3 + 1]! - low[i * 3 + 1]!, high[i * 3 + 2]! - low[i * 3 + 2]!)));
  return { of, rank, size, count };
}
