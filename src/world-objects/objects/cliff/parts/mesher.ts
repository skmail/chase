/**
 * Turns the rock into a closed mesh that keeps its edges. Every small cell of a grid that the surface runs through gets one
 * point, where the planes that cross the cell meet (dual contouring).
 */
import { clamp } from "./noise.ts";
import type { Rock } from "./rock.ts";

export interface Grid {
  /** Size of a cell along s, y and z. */
  cell: readonly [number, number, number];
  low: readonly [number, number, number];
  high: readonly [number, number, number];
}
export interface Shell {
  /** s, y, z of each point in the straight cliff. */
  points: Float32Array;
  index: Uint32Array;
  /** 1 for points on the edge of an end that joins the next piece. They must not move. */
  fixed: Uint8Array;
}
const FAR = 9;

/** The rock with its flat back and foot. */
function bodyOf({ settings: { depth, foot, joins, length, height }, solid, rough, reach, run }: Rock) {
  const top = run?.top ?? height * 1.12;
  const flat = (s: number, y: number, z: number) => Math.max(-z - (run ? run.back(s) : depth), -foot - y, y - top, joins ? -FAR : Math.abs(s) - length / 2);
  return {
    at: (s: number, y: number, z: number) => {
      const planes = flat(s, y, z);
      return planes > 0.02 ? planes : Math.max(planes, solid(s, y, z));
    },
    /** 0 where the surface can be near. */
    side(s: number, y: number, z: number, radius: number, loose: number): number {
      const planes = flat(s, y, z);
      if (planes > radius) return 1;
      const near = rough(s, y, z);
      if (Math.min(near - reach, loose) > radius * 1.25) return 1;
      return planes < -radius && Math.min(near + reach, loose) < -radius * 1.25 ? -1 : 0;
    },
  };
}

/** Sums of the planes in one cell: what is needed to find the point where they meet. */
const SUMS = 13;
interface Box {
  low: readonly number[];
  size: readonly number[];
  /** The point may only move along the end of the piece. */
  onEnd: boolean;
}
/** The point of one cell where its planes meet. */
function solve(sums: Float64Array, o: number, { low, size, onEnd }: Box): number[] {
  const n = sums[o + 12]!;
  const middle = [sums[o + 9]! / n, sums[o + 10]! / n, sums[o + 11]! / n] as const;
  // Weak springs hold the point near the middle of the crossings where the planes leave it free.
  const hold = 0.06 * n;
  const [a, b, c, d, e, f] = [sums[o]! + hold, sums[o + 1]!, sums[o + 2]!, sums[o + 3]! + hold, sums[o + 4]!, sums[o + 5]! + hold];
  const r0 = sums[o + 6]! - (a - hold) * middle[0] - b * middle[1] - c * middle[2];
  const r1 = sums[o + 7]! - b * middle[0] - (d - hold) * middle[1] - e * middle[2];
  const r2 = sums[o + 8]! - c * middle[0] - e * middle[1] - (f - hold) * middle[2];
  const det = a * (d * f - e * e) - b * (b * f - c * e) + c * (b * e - c * d);
  const move = [
    (r0 * (d * f - e * e) - b * (r1 * f - e * r2) + c * (r1 * e - d * r2)) / det,
    (a * (r1 * f - e * r2) - r0 * (b * f - c * e) + c * (b * r2 - r1 * c)) / det,
    (a * (d * r2 - r1 * e) - b * (b * r2 - r1 * c) + r0 * (b * e - c * d)) / det,
  ];
  return middle.map((value, k) => (onEnd && k === 0 ? value : clamp(value + move[k]!, low[k]! + size[k]! * 0.03, low[k]! + size[k]! * 0.97)));
}

const same = ([a, b, c]: readonly [number, number, number], [x, y, z]: readonly [number, number, number]) => a * x + b * y + c * z;
/** Cuts each square along the diagonal that folds it less. */
function halved(points: Float32Array, quads: readonly number[]): Uint32Array {
  const index = new Uint32Array((quads.length / 4) * 6);
  const normal = (a: number, b: number, c: number) => {
    const [ux, uy, uz] = [points[b * 3]! - points[a * 3]!, points[b * 3 + 1]! - points[a * 3 + 1]!, points[b * 3 + 2]! - points[a * 3 + 2]!];
    const [vx, vy, vz] = [points[c * 3]! - points[a * 3]!, points[c * 3 + 1]! - points[a * 3 + 1]!, points[c * 3 + 2]! - points[a * 3 + 2]!];
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const long = Math.hypot(x, y, z) || 1;
    return [x / long, y / long, z / long] as const;
  };
  for (let i = 0; i < quads.length; i += 4) {
    const [a, b, c, d] = [quads[i]!, quads[i + 1]!, quads[i + 2]!, quads[i + 3]!];
    const isFirst = same(normal(a, b, c), normal(a, c, d)) >= same(normal(a, b, d), normal(b, c, d));
    index.set(isFirst ? [a, b, c, a, c, d] : [a, b, d, b, c, d], (i / 4) * 6);
  }
  return index;
}

/** All points of a flat net of `wide` columns that can be reached from the first ones through others of the same side. */
function reached(values: Float32Array, wide: number, from: readonly number[]): Uint8Array {
  const found = new Uint8Array(values.length);
  const queue = [...from];
  for (const i of queue) found[i] = 1;
  while (queue.length > 0) {
    const at = queue.pop()!;
    for (const next of [at - wide, at + wide, at % wide > 0 ? at - 1 : -1, at % wide < wide - 1 ? at + 1 : -1]) {
      if (next < 0 || next >= values.length || found[next] || values[next]! < 0 !== values[at]! < 0) continue;
      found[next] = 1;
      queue.push(next);
    }
  }
  return found;
}
/**
 * Leaves one closed outline on the flat end of a piece: what hangs in the air there goes, and hollows are filled. Behind the end they could
 * be open in one piece and closed in the next one, and then only one of them would have a border there. The lowest row of points comes first.
 */
function groundEnd(values: Float32Array, wide: number): void {
  // The second row lies in the foot of the rock, and the last one in the air.
  const held = reached(values, wide, Array.from({ length: wide * 3 }, (_, i) => i).filter((i) => values[i]! < 0));
  for (let i = 0; i < values.length; i++) if (values[i]! < 0 && !held[i]) values[i] = 1e-3;
  const open = reached(values, wide, [values.length - 1]);
  for (let i = 0; i < values.length; i++) if (values[i]! >= 0 && !open[i]) values[i] = -1e-3;
}

interface Points {
  counts: readonly [number, number, number];
  size: readonly [number, number, number];
  place: readonly [(i: number) => number, (j: number) => number, (k: number) => number];
  extra: number;
}
/** How far each point of the grid is from the surface. Large blocks of points that are far from it get only their side. */
function valuesOf(rock: Rock, body: ReturnType<typeof bodyOf>, { counts: [nx, ny, nz], size, place, extra }: Points): Float32Array {
  const { joins, length } = rock.settings;
  const values = new Float32Array(nx * ny * nz).fill(FAR);
  const block = 4;
  const radius = Math.hypot(...size) * block * 0.5;
  for (let i0 = extra; i0 < nx - extra; i0 += block) {
    for (let j0 = 0; j0 < ny; j0 += block) {
      for (let k0 = 0; k0 < nz; k0 += block) {
        const [s, y, z] = [place[0](i0 + 1.5), place[1](j0 + 1.5), place[2](k0 + 1.5)];
        // Both ends are worked out in full, or a wrong guess would make them different.
        const isEnd = joins && (i0 === extra || i0 + block >= nx - extra);
        const side = isEnd ? 0 : body.side(clamp(s, -length / 2, length / 2), y, z, radius, rock.loose(s, y, z));
        for (let i = i0; i < Math.min(i0 + block, nx - extra); i++) {
          for (let j = j0; j < Math.min(j0 + block, ny); j++) {
            for (let k = k0; k < Math.min(k0 + block, nz); k++) values[(i * ny + j) * nz + k] = side === 0 ? body.at(place[0](i), place[1](j), place[2](k)) || 1e-6 : side * FAR;
          }
        }
      }
    }
  }
  if (rock.run) for (const i of [extra, nx - 1 - extra]) groundEnd(values.subarray(i * ny * nz, (i + 1) * ny * nz), nz);
  return values;
}

export function meshOf(rock: Rock, { cell, low, high }: Grid): Shell {
  const { joins } = rock.settings;
  const body = bodyOf(rock);
  const counts = [0, 1, 2].map((k) => Math.max(Math.round((high[k]! - low[k]!) / cell[k]!), 2)) as [number, number, number];
  const size = counts.map((n, k) => (high[k]! - low[k]!) / n) as [number, number, number];
  // One more row of points outside each end. With `joins` the first and the last row in between lie exactly on the ends.
  const extra = joins ? 1 : 0;
  const [nx, ny, nz] = [counts[0] + 1 + extra * 2, counts[1] + 1, counts[2] + 1];
  const place = [(i: number) => low[0] + (i - extra) * size[0], (j: number) => low[1] + j * size[1], (k: number) => low[2] + k * size[2]] as const;
  const id = (i: number, j: number, k: number) => (i * ny + j) * nz + k;
  const values = valuesOf(rock, body, { counts: [nx, ny, nz], size, place, extra });

  const cells = new Int32Array(nx * ny * nz).fill(-1);
  const found: number[] = [];
  let sums = new Float64Array(SUMS * 4096);
  const cellAt = (i: number, j: number, k: number): number => {
    const key = id(i, j, k);
    if (cells[key]! < 0) {
      cells[key] = found.length;
      found.push(key);
      if (found.length * SUMS > sums.length) {
        const more = new Float64Array(sums.length * 2);
        more.set(sums);
        sums = more;
      }
    }
    return cells[key]!;
  };
  const quads: number[] = [];
  const rim = new Set<number>();
  const steps = [ny * nz, nz, 1];
  const eps = 0.012;
  /** Where the surface runs through the side of a cell, and which way it looks there. */
  const crossing = (p: [number, number, number], axis: 0 | 1 | 2, a: number, b: number): number[] => {
    const start = p[axis];
    let [from, to, va, vb] = [0, 1, a, b];
    for (let turn = 0; turn < 6; turn++) {
      // A straight guess first, then halves, because the rock jumps at its joints.
      const isNear = turn < 2 && Math.abs(va) < FAR && Math.abs(vb) < FAR;
      const t = isNear ? from + (to - from) * clamp(va / (va - vb), 0.05, 0.95) : (from + to) / 2;
      p[axis] = start + t * size[axis];
      const value = body.at(...p);
      if (value < 0 === a < 0) [from, va] = [t, value];
      else [to, vb] = [t, value];
    }
    p[axis] = start + ((from + to) / 2) * size[axis];
    const n = [0, 1, 2].map((m) => {
      const was = p[m]!;
      p[m] = was + eps;
      const more = body.at(...p);
      p[m] = was - eps;
      const less = body.at(...p);
      p[m] = was;
      return more - less;
    });
    const long = Math.hypot(...n);
    return long < 1e-9 ? [0, 1, 2].map((m) => (m === axis ? (a < 0 ? 1 : -1) : 0)) : n.map((value) => value / long);
  };
  /** Adds a crossing to a cell. The last cells before an end are special. */
  const collect = (vertex: number, p: readonly number[], n: readonly number[], inEnd: boolean, onEnd: boolean) => {
    const o = vertex * SUMS;
    if (inEnd && onEnd) {
      if (!rim.has(vertex)) {
        // Only what lies on the end itself decides, so the next piece gets the same point.
        sums.fill(0, o, o + SUMS);
        rim.add(vertex);
      }
    } else if (inEnd && rim.has(vertex)) return;
    const m = inEnd && onEnd ? [0, n[1]!, n[2]!] : n;
    const long = Math.hypot(...m) || 1;
    const [x, y, z] = [m[0]! / long, m[1]! / long, m[2]! / long];
    const d = x * p[0]! + y * p[1]! + z * p[2]!;
    [x * x, x * y, x * z, y * y, y * z, z * z, x * d, y * d, z * d, p[0]!, p[1]!, p[2]!, 1].forEach((value, slot) => (sums[o + slot]! += value));
  };
  const cross = (i: number, j: number, k: number, axis: 0 | 1 | 2) => {
    const key = id(i, j, k);
    const [a, b] = [values[key]!, values[key + steps[axis]!]!];
    const [other, third] = [(axis + 1) % 3, (axis + 2) % 3] as [0 | 1 | 2, 0 | 1 | 2];
    const at = [i, j, k];
    const isCap = joins && axis === 0 && (i === 0 || i === nx - 2);
    const p: [number, number, number] = [place[0](i), place[1](j), place[2](k)];
    if (isCap) p[0] = i === 0 ? low[0] : high[0];
    const n = isCap ? [i === 0 ? -1 : 1, 0, 0] : crossing(p, axis, a, b);
    const onEnd = joins && axis !== 0 && (i === 1 || i === nx - 2);
    const four: number[] = [];
    for (const [da, db] of [[-1, -1], [0, -1], [0, 0], [-1, 0]] as const) {
      const c = [...at];
      c[other]! += da;
      c[third]! += db;
      if (c[0]! < 0 || c[1]! < 0 || c[2]! < 0 || c[0]! >= nx - 1 || c[1]! >= ny - 1 || c[2]! >= nz - 1) return;
      const vertex = cellAt(c[0]!, c[1]!, c[2]!);
      four.push(vertex);
      collect(vertex, p, n, joins && (c[0] === 0 || c[0] === nx - 2), onEnd);
    }
    if (a >= 0) four.reverse();
    quads.push(...four);
  };
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      for (let k = 0; k < nz; k++) {
        const inside = values[id(i, j, k)]! < 0;
        if (i < nx - 1 && inside !== values[id(i + 1, j, k)]! < 0) cross(i, j, k, 0);
        if (j < ny - 1 && inside !== values[id(i, j + 1, k)]! < 0) cross(i, j, k, 1);
        if (k < nz - 1 && inside !== values[id(i, j, k + 1)]! < 0) cross(i, j, k, 2);
      }
    }
  }

  const points = new Float32Array(found.length * 3);
  const fixed = new Uint8Array(found.length);
  found.forEach((key, vertex) => {
    const [i, j, k] = [Math.floor(key / (ny * nz)), Math.floor(key / nz) % ny, key % nz];
    const corner = [place[0](i), place[1](j), place[2](k)];
    const isEnd = joins && (i === 0 || i === nx - 2);
    points.set(solve(sums, vertex * SUMS, { low: corner, size, onEnd: isEnd }), vertex * 3);
    if (isEnd) points[vertex * 3] = i === 0 ? low[0] : high[0];
    if (rim.has(vertex)) fixed[vertex] = 1;
  });
  return { points, index: halved(points, quads), fixed };
}

/** Pieces of rock that would hang in the air, and hollows that nobody sees, go. */
export function largestOf({ points, index, fixed }: Shell): Shell {
  const root = Int32Array.from({ length: fixed.length }, (_, i) => i);
  const find = (i: number): number => {
    let at = i;
    while (root[at] !== at) at = root[at] = root[root[at]!]!;
    return at;
  };
  for (let i = 0; i < index.length; i += 3) {
    root[find(index[i]!)] = find(index[i + 1]!);
    root[find(index[i + 2]!)] = find(index[i + 1]!);
  }
  const count = new Map<number, number>();
  for (const i of index) count.set(find(i), (count.get(find(i)) ?? 0) + 1);
  // It stands on the ground.
  const low = new Set<number>();
  for (const i of index) if (points[i * 3 + 1]! < 0) low.add(find(i));
  const [largest] = [...count].filter(([part]) => low.has(part) || low.size === 0).reduce((best, next) => (next[1] > best[1] ? next : best));
  return { points, index: index.filter((_, i) => find(index[i - (i % 3)]!) === largest), fixed };
}

/** Two faces that share an edge must not lie on each other. Where they do, the point between them moves to its neighbours. */
export function unfold({ points, index, fixed }: Shell): void {
  const normal = (t: number) => {
    const [a, b, c] = [index[t * 3]! * 3, index[t * 3 + 1]! * 3, index[t * 3 + 2]! * 3];
    const [ux, uy, uz] = [points[b]! - points[a]!, points[b + 1]! - points[a + 1]!, points[b + 2]! - points[a + 2]!];
    const [vx, vy, vz] = [points[c]! - points[a]!, points[c + 1]! - points[a + 1]!, points[c + 2]! - points[a + 2]!];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
    const long = Math.hypot(...n) || 1;
    return [n[0] / long, n[1] / long, n[2] / long] as const;
  };
  for (let pass = 0; pass < 5; pass++) {
    const edges = new Map<number, number>();
    const normals = Array.from({ length: index.length / 3 }, (_, t) => normal(t));
    const bad = new Set<number>();
    for (let i = 0; i < index.length; i++) {
      const [a, b] = [index[i]!, index[i % 3 === 2 ? i - 2 : i + 1]!];
      const other = edges.get(b * fixed.length + a);
      edges.set(a * fixed.length + b, i);
      if (other === undefined) continue;
      const [m, n] = [normals[Math.floor(i / 3)]!, normals[Math.floor(other / 3)]!];
      if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > -0.55) continue;
      for (const at of [i, other]) bad.add(index[at - (at % 3) + ((at + 2) % 3)]!);
    }
    if (bad.size === 0) return;
    const near = new Map([...bad].filter((vertex) => !fixed[vertex]).map((vertex) => [vertex, [0, 0, 0, 0]]));
    for (let i = 0; i < index.length; i++) {
      const sum = near.get(index[i]!);
      if (!sum) continue;
      for (const step of [1, 2]) {
        const other = index[i - (i % 3) + ((i + step) % 3)]! * 3;
        for (let k = 0; k < 3; k++) sum[k]! += points[other + k]!;
        sum[3]!++;
      }
    }
    for (const [vertex, sum] of near) for (let k = 0; k < 3; k++) points[vertex * 3 + k]! += (sum[k]! / sum[3]! - points[vertex * 3 + k]!) * 0.6;
  }
}

type Way = readonly [number, number, number];
const minus = (p: Way, q: Way): Way => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const over = (p: Way, q: Way): Way => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const TIGHT = 0.006;
/** Presses a face in by a centimetre where another one lies over it in the same plane, because two such faces flicker. */
export function part({ points, index, fixed }: Shell): void {
  const at = (i: number): Way => [points[index[i]! * 3]!, points[index[i]! * 3 + 1]!, points[index[i]! * 3 + 2]!];
  for (let pass = 0; pass < 3; pass++) {
    const planes = new Map<string, number[]>();
    const faces = Array.from({ length: index.length / 3 }, (_, t) => {
      const corners = [at(t * 3), at(t * 3 + 1), at(t * 3 + 2)] as const;
      const out = over(minus(corners[1], corners[0]), minus(corners[2], corners[0]));
      const area = Math.hypot(...out) || 1e-9;
      const normal: Way = [out[0] / area, out[1] / area, out[2] / area];
      return { corners, normal, area, far: same(normal, corners[0]) };
    });
    const isApart = (one: (typeof faces)[number], two: (typeof faces)[number]) => {
      for (const { corners, normal } of [one, two]) {
        for (let k = 0; k < 3; k++) {
          // Seen along the plane, does the other face lie outside this side?
          const side = over(minus(corners[(k + 1) % 3]!, corners[k]!), normal);
          const edge = same(side, corners[k]!);
          const long = Math.hypot(...side);
          if ((corners === one.corners ? two : one).corners.every((p) => same(side, p) - edge > -1e-4 * long)) return true;
        }
      }
      return false;
    };
    const pressed = new Map<number, Way>();
    faces.forEach((face, t) => {
      const [x, y, z] = face.normal.map((value) => Math.round(value * 8));
      const near = Math.floor(face.far / 0.02);
      for (const slot of [near - 1, near, near + 1]) {
        for (const other of planes.get(`${x} ${y} ${z} ${slot}`) ?? []) {
          const two = faces[other]!;
          if (Math.abs(two.far - face.far) > TIGHT * 2 || same(two.normal, face.normal) < 0.9998 || isApart(face, two)) continue;
          const small = face.area < two.area ? t : other;
          // Points that both have would take the other one along.
          const large = index.subarray((small === t ? other : t) * 3, (small === t ? other : t) * 3 + 3);
          for (const vertex of index.subarray(small * 3, small * 3 + 3)) if (!fixed[vertex] && !large.includes(vertex)) pressed.set(vertex, face.normal);
        }
      }
      const key = `${x} ${y} ${z} ${near}`;
      if (!planes.has(key)) planes.set(key, []);
      planes.get(key)!.push(t);
    });
    if (pressed.size === 0) return;
    for (const [vertex, normal] of pressed) for (let k = 0; k < 3; k++) points[vertex * 3 + k]! -= normal[k]! * (0.014 + 0.006 * (vertex % 3));
  }
}

/** Rubs edges and corners round. Points on the flat back, the foot and the ends stay. */
export function rub({ points, index, fixed }: Shell, amount: number, passes: number, stays: (s: number, y: number, z: number) => boolean): void {
  const count = fixed.length;
  for (let pass = 0; pass < passes; pass++) {
    const [sum, weight] = [new Float32Array(count * 3), new Uint16Array(count)];
    for (let i = 0; i < index.length; i++) {
      const [a, b] = [index[i]!, index[i % 3 === 2 ? i - 2 : i + 1]!];
      for (let k = 0; k < 3; k++) sum[a * 3 + k]! += points[b * 3 + k]!;
      weight[a]!++;
    }
    for (let i = 0; i < count; i++) {
      if (fixed[i] || weight[i] === 0 || stays(points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!)) continue;
      for (let k = 0; k < 3; k++) points[i * 3 + k]! += (sum[i * 3 + k]! / weight[i]! - points[i * 3 + k]!) * amount;
    }
  }
}
