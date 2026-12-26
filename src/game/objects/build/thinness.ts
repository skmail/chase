/**
 * How thin a body is at each corner: a ray goes in against the normal until it meets the other side. The sun shines through an ear and not through a leg.
 * The corners are read from the packed lists, in the order in which the shader counts them.
 */
interface Packed { corners: Uint32Array; records: Uint32Array | null; indices: ArrayLike<number> | null; part: Float32Array; count: number }

/** Metres. A body that is thicker lets no light through. */
const DEEP = 0.022;
const CELL = 0.03;

/** The number of the corner in the list, as `packedAt` in pack/reader.ts finds it. */
function cornerOf({ records }: Packed, isWide: boolean, index: number): number {
  if (!records) return index;
  const which = index % 3;
  const triangle = (index - which) / 3;
  if (isWide) return [records[triangle * 4 + 1], records[triangle * 4 + 2], records[triangle * 4 + 3]][which];
  const [x, y] = [records[triangle * 2], records[triangle * 2 + 1]];
  return [x & 8191, (x >>> 13) & 8191, (x >>> 26) | ((y & 127) << 6)][which];
}

function normalOf(steps: number, moves: boolean, z: number): [number, number, number] {
  const most = moves ? 1023 : 4095;
  const [a, b] = moves ? [steps & 1023, (steps >>> 10) & 1023] : [(z >>> 16) & 4095, (z >>> 28) | ((steps >>> 24) << 4)];
  const [x, y] = [(a / most) * 2 - 1, (b / most) * 2 - 1];
  const up = 1 - Math.abs(x) - Math.abs(y);
  const t = Math.max(-up, 0);
  const n: [number, number, number] = [x - Math.sign(x || 1) * t, y - Math.sign(y || 1) * t, up];
  const long = Math.hypot(...n);
  return [n[0] / long, n[1] / long, n[2] / long];
}

function hit(p: Float32Array, [a, b, c]: readonly number[], from: readonly number[], way: readonly number[]): number {
  const e1 = [0, 1, 2].map((k) => p[b * 3 + k] - p[a * 3 + k]);
  const e2 = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]);
  const h = [way[1] * e2[2] - way[2] * e2[1], way[2] * e2[0] - way[0] * e2[2], way[0] * e2[1] - way[1] * e2[0]];
  const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
  if (Math.abs(det) < 1e-12) return Infinity;
  const s = [0, 1, 2].map((k) => from[k] - p[a * 3 + k]);
  const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const v = (way[0] * q[0] + way[1] * q[1] + way[2] * q[2]) / det;
  if (u < 0 || v < 0 || u + v > 1) return Infinity;
  const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
  return t > 0.0004 ? t : Infinity;
}

export function thinnessOf(mesh: Packed): Uint8Array {
  const { corners, part, count, indices } = mesh;
  const total = corners.length / 4;
  // Offsets in the struct `Part` of the reader: 20 numbers of the surface, then the box.
  const [low, more, has] = [part.subarray(20, 24), part.subarray(24, 28), part.subarray(32, 36)];
  const places = new Float32Array(total * 3);
  const normals: [number, number, number][] = [];
  for (let i = 0; i < total; i++) {
    const [x, y, z, w] = corners.subarray(i * 4, i * 4 + 4);
    places.set([low[0] + ((x & 0xffff) / 65535) * more[1], low[1] + ((x >>> 16) / 65535) * more[2], low[2] + ((y & 0xffff) / 65535) * more[3]], i * 3);
    normals.push(normalOf(w, has[2] > 0, z));
  }
  const numbers = Array.from({ length: count }, (_, i) => cornerOf(mesh, has[0] > 1, indices ? indices[i] : i));
  const cells = new Map<string, number[]>();
  const cellAt = (x: number, y: number, z: number) => `${Math.floor(x / CELL)} ${Math.floor(y / CELL)} ${Math.floor(z / CELL)}`;
  for (let t = 0; t < count; t += 3) {
    const own = new Set<string>();
    for (const c of [numbers[t], numbers[t + 1], numbers[t + 2]]) own.add(cellAt(places[c * 3], places[c * 3 + 1], places[c * 3 + 2]));
    for (const key of own) {
      const cell = cells.get(key);
      if (cell) cell.push(t);
      else cells.set(key, [t]);
    }
  }
  const thinAt = (corner: number): number => {
    const way = normals[corner].map((value) => -value);
    const from = [0, 1, 2].map((k) => places[corner * 3 + k]);
    const seen = new Set<number>();
    for (const reach of [0, DEEP / 2, DEEP]) for (const t of cells.get(cellAt(from[0] + way[0] * reach, from[1] + way[1] * reach, from[2] + way[2] * reach)) ?? []) seen.add(t);
    let near = Infinity;
    for (const t of seen) near = Math.min(near, hit(places, [numbers[t], numbers[t + 1], numbers[t + 2]], from, way));
    return Math.round(Math.max(1 - near / DEEP, 0) * 255);
  };
  const thin = Uint8Array.from({ length: total }, (_, i) => thinAt(i));
  // With a pattern the shader counts the corners of all triangles, and without one the corners of the list.
  return mesh.records ? Uint8Array.from(numbers, (corner) => thin[corner]) : thin;
}
