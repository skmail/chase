/** Triangle lists with shared corners. A generator gives every triangle its own three corners, and most of them are the same. */
import type { Part } from "./mesh.ts";

/** One corner takes 11 numbers: its place, its normal, u and v, and its tint. */
export const CORNER = 11;

export interface Welded {
  /** Three corners for each triangle. */
  index: Uint32Array;
  /** `CORNER` numbers for each corner. Corners at one place have exactly the same first three numbers. */
  corners: Float32Array;
  /** The number of the place of each corner. Hard edges and seams have several corners at one place. */
  place: Uint32Array;
  places: number;
  /** One of the corners of the part that became this corner. */
  source: Uint32Array;
}

/** Numbers closer together than this are the same: metres, parts of a unit normal, metres on the texture, tint. */
const SAME = [2e-5, 2e-5, 2e-5, 4e-3, 4e-3, 4e-3, 1e-4, 1e-4, 4e-3, 4e-3, 4e-3].map((size) => 1 / size);

/** Gives each row of whole numbers a number of its own, in the order in which they come. */
class Names {
  private readonly table: Int32Array;
  private readonly rows: Int32Array;
  private readonly width: number;
  count = 0;

  constructor(most: number, width: number) {
    this.table = new Int32Array(2 ** Math.ceil(Math.log2(most * 2 + 2))).fill(-1);
    this.rows = new Int32Array(most * width);
    this.width = width;
  }

  of(row: Int32Array): number {
    const { table, rows, width } = this;
    let hash = 0;
    for (let k = 0; k < width; k++) hash = Math.imul(hash ^ row[k]!, 0x5bd1e995) ^ (hash >>> 15);
    const mask = table.length - 1;
    for (let slot = (hash ^ (hash >>> 13)) & mask; ; slot = (slot + 1) & mask) {
      const found = table[slot]!;
      if (found < 0) {
        table[slot] = this.count;
        rows.set(row, this.count * width);
        return this.count++;
      }
      let k = 0;
      while (k < width && rows[found * width + k] === row[k]) k++;
      if (k === width) return found;
    }
  }
}

/** Triangles without an area are left out. */
export function weld({ position, normal, uv, color }: Part): Welded {
  const count = position.length / 3;
  const [places, names] = [new Names(count, 3), new Names(count, 1 + CORNER - 3)];
  const [at, look] = [new Int32Array(3), new Int32Array(1 + CORNER - 3)];
  const all = new Float32Array(count * CORNER);
  const [placeOf, source] = [new Uint32Array(count), new Uint32Array(count)];
  const home = new Float32Array(count * 3);
  const index = new Uint32Array(count);
  let used = 0;
  const cornerOf = (i: number): number => {
    for (let k = 0; k < 3; k++) at[k] = Math.round(position[i * 3 + k]! * SAME[k]!);
    const before = places.count;
    const place = places.of(at);
    if (places.count > before) for (let k = 0; k < 3; k++) home[place * 3 + k] = position[i * 3 + k]!;
    look[0] = place;
    for (let k = 0; k < 3; k++) {
      look[1 + k] = Math.round(normal[i * 3 + k]! * SAME[3 + k]!);
      look[6 + k] = Math.round(color[i * 3 + k]! * SAME[8 + k]!);
    }
    look[4] = Math.round(uv[i * 2]! * SAME[6]!);
    look[5] = Math.round(uv[i * 2 + 1]! * SAME[7]!);
    const known = names.count;
    const corner = names.of(look);
    if (names.count > known) {
      placeOf[corner] = place;
      source[corner] = i;
      const to = corner * CORNER;
      for (let k = 0; k < 3; k++) {
        all[to + k] = home[place * 3 + k]!;
        all[to + 3 + k] = normal[i * 3 + k]!;
        all[to + 8 + k] = color[i * 3 + k]!;
      }
      all[to + 6] = uv[i * 2]!;
      all[to + 7] = uv[i * 2 + 1]!;
    }
    return corner;
  };
  for (let i = 0; i < count; i += 3) {
    const [a, b, c] = [cornerOf(i), cornerOf(i + 1), cornerOf(i + 2)];
    if (placeOf[a] === placeOf[b] || placeOf[b] === placeOf[c] || placeOf[c] === placeOf[a]) continue;
    index[used++] = a;
    index[used++] = b;
    index[used++] = c;
  }
  return { index: index.slice(0, used), corners: all.slice(0, names.count * CORNER), place: placeOf.slice(0, names.count), places: places.count, source: source.slice(0, names.count) };
}

/** Back to three corners for each triangle, as the rest of the kit works with it. */
export function unweld({ index, corners }: Pick<Welded, "index" | "corners">): Pick<Part, "position" | "normal" | "uv" | "color"> {
  const count = index.length;
  const [position, normal, uv, color] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 2), new Float32Array(count * 3)];
  for (let i = 0; i < count; i++) {
    const from = index[i]! * CORNER;
    for (let k = 0; k < 3; k++) {
      position[i * 3 + k] = corners[from + k]!;
      normal[i * 3 + k] = corners[from + 3 + k]!;
      color[i * 3 + k] = corners[from + 8 + k]!;
    }
    uv[i * 2] = corners[from + 6]!;
    uv[i * 2 + 1] = corners[from + 7]!;
  }
  return { position, normal, uv, color };
}
