/**
 * The mesh of a part in a small form: 16 bytes for each corner, and corners that look the same are one. A part with a pattern has one record for each
 * triangle, with its three corners and its square in the pattern, so its corners can be shared too. The reader is in reader.ts.
 */
import type { RawObject, RawPart } from "../kit/raw.ts";

export interface PackedMesh {
  corners: Uint32Array<ArrayBuffer>;
  /** Corner numbers for each triangle, or null when `records` has them. */
  indices: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer> | null;
  records: Uint32Array<ArrayBuffer> | null;
  /** The records have 16 bytes and not 8, because there are too many corners. */
  isWide: boolean;
  /** The different ways to hang on bones: four numbers and four weights. */
  holds: Uint32Array<ArrayBuffer> | null;
  /** The different tints: the square roots of red, green and blue with 10 bits each. */
  tints: Uint32Array<ArrayBuffer>;
  /** The box of the corners and of their places in the picture: five low ends, then five sizes. */
  box: Float32Array<ArrayBuffer>;
}

const folded = (a: number, b: number) => (1 - Math.abs(b)) * (a < 0 ? -1 : 1);
/** A direction as a point on a square, with so many steps on each side. */
function direction(x: number, y: number, z: number, most: number): [number, number] {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  const [a, b] = [x / sum, y / sum];
  const [u, v] = z < 0 ? [folded(a, b), folded(b, a)] : [a, b];
  return [Math.round((u * 0.5 + 0.5) * most), Math.round((v * 0.5 + 0.5) * most)];
}

/** A corner has 11 bits for the number of its hold. */
const MOST_HOLDS = 2048;
/** Fewer steps of the weights until there are few enough ways to hang. With one step each corner hangs on one bone, and there are less than 256. */
function holdsOf(holds: Uint8Array): { table: number[]; which: Uint16Array } {
  const count = holds.length / 8;
  for (let steps = 64; ; steps /= 2) {
    const known = new Map<string, number>();
    const [table, which] = [[] as number[], new Uint16Array(count)];
    for (let i = 0; i < count; i++) {
      const four = [0, 1, 2, 3].map((k) => ({ bone: holds[i * 8 + k]!, weight: Math.round((holds[i * 8 + 4 + k]! / 255) * steps) })).toSorted((a, b) => b.weight - a.weight);
      four[0]!.weight += steps - four.reduce((sum, { weight }) => sum + weight, 0);
      const bones = four.reduce((sum, { bone, weight }, k) => sum | (weight > 0 ? bone << (k * 8) : 0), 0) >>> 0;
      const bytes = four.map(({ weight }) => Math.round((weight / steps) * 255));
      bytes[0]! += 255 - bytes.reduce((sum, value) => sum + value, 0);
      const weights = (bytes[0]! | (bytes[1]! << 8) | (bytes[2]! << 16) | (bytes[3]! << 24)) >>> 0;
      const key = `${bones} ${weights}`;
      if (!known.has(key)) {
        known.set(key, known.size);
        table.push(bones, weights);
      }
      which[i] = known.get(key)!;
    }
    if (known.size <= MOST_HOLDS) return { table, which };
  }
}

/** Position and place in the picture, among the nine numbers of a raw corner. */
const PLACES = [0, 1, 2, 6, 7];
function boxOf(floats: Float32Array): Float32Array<ArrayBuffer> {
  const box = new Float32Array(10);
  PLACES.forEach((from, k) => {
    let [low, high] = [Infinity, -Infinity];
    for (let i = from; i < floats.length; i += 9) {
      low = Math.min(low, floats[i]!);
      high = Math.max(high, floats[i]!);
    }
    box[k] = low;
    box[k + 5] = Math.max(high - low, 1e-6);
  });
  return box;
}

/** A record of 8 bytes has 13 bits for each corner. */
const NARROW = 8192;

export function packMesh({ vertices, indices, holds, spots, tints: exact }: Pick<RawPart, "vertices" | "indices" | "holds" | "spots" | "tints">): PackedMesh {
  const floats = new Float32Array(vertices.buffer, vertices.byteOffset, vertices.length / 4);
  const box = boxOf(floats);
  const held = holds && holdsOf(holds);
  const known = new Map<string, number>();
  const tints = new Map<number, number>();
  const corners: number[] = [];
  const number = Uint32Array.from({ length: vertices.length / 36 }, (_, i) => {
    const [x, y, z, u, v] = PLACES.map((place, k) => Math.round(((floats[i * 9 + place]! - box[k]!) / box[k + 5]!) * 65535)) as [number, number, number, number, number];
    const [r, g, b] = [0, 1, 2].map((k) => Math.round(Math.sqrt(exact ? exact[i * 3 + k]! : vertices[i * 36 + 32 + k]! / 255) * 1023)) as [number, number, number];
    const mixed = (r | (g << 10) | (b << 20)) >>> 0;
    const tint = tints.get(mixed) ?? tints.size;
    tints.set(mixed, tint);
    const [p, q] = direction(floats[i * 9 + 3]!, floats[i * 9 + 4]!, floats[i * 9 + 5]!, held ? 1023 : 4095);
    const words = [(x | (y << 16)) >>> 0, (z | (u << 16)) >>> 0];
    // With bones: the last bit of the tint comes after the direction (10 bits for each side) and the hold (11 bits).
    if (held) words.push((v | ((tint & 0xffff) << 16)) >>> 0, (p | (q << 10) | (held.which[i]! << 20) | ((tint >> 16) << 31)) >>> 0);
    else {
      const way = p | (q << 12);
      words.push((v | ((way & 0xffff) << 16)) >>> 0, (tint | ((way >>> 16) << 24)) >>> 0);
    }
    const key = words.join();
    const same = known.get(key);
    if (same !== undefined) return same;
    known.set(key, known.size);
    corners.push(...words);
    return known.size - 1;
  });
  const wanted = Uint32Array.from(indices, (i) => number[i]!);
  const isWide = spots !== null && known.size > NARROW;
  return {
    corners: Uint32Array.from(corners), box, isWide, records: spots && recordsOf(wanted, indices, spots, isWide), holds: held && Uint32Array.from(held.table), tints: Uint32Array.from(tints.keys()),
    indices: spots ? null : known.size > 65535 ? wanted : Uint16Array.from(wanted),
  };
}

/** Three corners (13 bits, or 32 in a wide record), then the square in the pattern: the point of the first corner (9 bits each), its side (6 bits), and whether it is the turned one. */
function recordsOf(corners: Uint32Array, indices: Uint32Array, spots: Uint16Array, isWide: boolean): Uint32Array<ArrayBuffer> {
  const [count, each] = [corners.length / 3, isWide ? 4 : 2];
  const records = new Uint32Array(count * each);
  for (let t = 0; t < count; t++) {
    const [a, b, c] = [corners[t * 3]!, corners[t * 3 + 1]!, corners[t * 3 + 2]!];
    const point = (corner: number, side: number) => Math.round((spots[indices[t * 3 + corner]! * 2 + side]! / 65535) * 512 - 0.5);
    const [x, y, far] = [point(0, 0), point(0, 1), point(1, 0)];
    const square = ((x << 7) | (y << 16) | (Math.abs(far - x) << 25) | ((far < x ? 1 : 0) << 31)) >>> 0;
    records.set(isWide ? [square, a, b, c] : [(a | (b << 13) | ((c & 63) << 26)) >>> 0, ((c >> 6) | square) >>> 0], t * each);
  }
  return records;
}

/** The four numbers of a turn. `m` has the three rows of a matrix, with a shift at the end of each. */
function turnOf(m: ArrayLike<number>): [number, number, number, number] {
  const [xx, yy, zz] = [m[0]!, m[5]!, m[10]!];
  const parts = [1 + xx - yy - zz, 1 - xx + yy - zz, 1 - xx - yy + zz, 1 + xx + yy + zz];
  // The largest one is far from 0, so it is safe to divide by it.
  const most = parts.indexOf(Math.max(...parts));
  const s = 0.5 / Math.sqrt(parts[most]!);
  const [xy, xz, yz] = [m[1]! + m[4]!, m[2]! + m[8]!, m[6]! + m[9]!];
  const [wx, wy, wz] = [m[9]! - m[6]!, m[2]! - m[8]!, m[4]! - m[1]!];
  const own = parts[most]! * s;
  return ([[own, xy * s, xz * s, wx * s], [xy * s, own, yz * s, wy * s], [xz * s, yz * s, own, wz * s], [wx * s, wy * s, wz * s, own]] as const)[most]!.slice() as [number, number, number, number];
}

/** Bones that only turn and move have columns of length 1 that stand upright on each other. */
function onlyTurns(matrices: Float32Array): boolean {
  for (let i = 0; i < matrices.length; i += 12) {
    for (let a = 0; a < 3; a++) for (let b = a; b < 3; b++) {
      const dot = matrices[i + a]! * matrices[i + b]! + matrices[i + 4 + a]! * matrices[i + 4 + b]! + matrices[i + 8 + a]! * matrices[i + 8 + b]!;
      if (Math.abs(dot - (a === b ? 1 : 0)) > 0.002) return false;
    }
  }
  return true;
}

/** First 16 bytes: how far a full step of a shift is, and 1 when the matrices are whole. Then 16 bytes for each bone: its turn (four numbers) and its shift (three), or 48 bytes with whole matrices. */
export function packBones({ matrices }: Pick<NonNullable<RawObject["rig"]>, "matrices">): Uint8Array<ArrayBuffer> {
  if (!onlyTurns(matrices)) {
    const data = new Float32Array(4 + matrices.length);
    data.set([1, 1]);
    data.set(matrices, 4);
    return new Uint8Array(data.buffer);
  }
  let reach = 1e-6;
  for (let i = 0; i < matrices.length; i += 12) for (const k of [3, 7, 11]) reach = Math.max(reach, Math.abs(matrices[i + k]!));
  const count = matrices.length / 12;
  const data = new Int16Array(8 + count * 8);
  new Float32Array(data.buffer, 0, 4).set([reach, 0]);
  for (let i = 0; i < count; i++) {
    const m = matrices.subarray(i * 12, i * 12 + 12);
    data.set([...turnOf(m), m[3]! / reach, m[7]! / reach, m[11]! / reach, 0].map((value) => Math.round(Math.min(Math.max(value, -1), 1) * 32767)), 8 + i * 8);
  }
  return new Uint8Array(data.buffer);
}
