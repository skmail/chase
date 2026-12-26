/** From a field of distances to a closed skin with even faces. */

import { Pairs } from "./pairs.ts";

/** Says how far a point is from a form. `room` picks what matters near a place, so that each question is quick. */
export interface Field<Room = unknown> {
  box(): readonly [readonly number[], readonly number[]];
  room(x: number, y: number, z: number, reach: number, within?: Room): Room;
  far(room: Room, x: number, y: number, z: number, owner?: { part: number }): number;
}

export interface ClaySkin {
  /** Three numbers for each point. */
  at: Float32Array;
  normal: Float32Array;
  /** Three points for each face. */
  faces: Uint32Array;
  /** The part of the clay that each point belongs to. */
  part: Uint8Array;
}

/** A place where the first grid has shorter cells, so that a small opening in a large form is not lost. */
export interface Focus {
  at: { readonly x: number; readonly y: number; readonly z: number };
  /** How far it goes on all sides, in metres, or along each axis. The lines run through the whole form, so an axis without need gets none: -Infinity. */
  reach: number | { readonly x: number; readonly y: number; readonly z: number };
  /** The length of a cell there. */
  size: number;
  /** Another such place. */
  also?: Focus | undefined;
}

/** Cells of one room along an edge. */
const ROOM = 6;
const HALF = ROOM / 2;
/** Small rooms along an edge of a large one, for the points of the finished skin. */
const CORNERS = 5;

class Grid<Room> {
  readonly field: Field<Room>;
  readonly size: number;
  private readonly origin: number[];
  /** Where the points of the grid are along x, y and z. */
  readonly lines: Float64Array[];
  /** Points and rooms along x, y and z. */
  readonly n: number[];
  private readonly rooms: (Room | undefined)[] = [];
  private readonly corners = new Map<number, Room>();
  private lastAt = -1;
  private last: Room | undefined;
  private readonly count: number[];
  readonly values: Float32Array;

  constructor(field: Field<Room>, size: number, focus?: Focus) {
    [this.field, this.size] = [field, size];
    const [low, high] = field.box();
    this.origin = low.map((value) => value - size * 1.5);
    const ends = high.map((value) => value + size * 2.5);
    this.count = ends.map((end, d) => Math.ceil((end - this.origin[d]!) / size / ROOM));
    this.lines = (["x", "y", "z"] as const).map((d, i) => linesOf(this.origin[i]!, ends[i]!, size, placesOf(focus).map(({ at, reach, size: cell }) => ({ at: at[d], reach: typeof reach === "number" ? reach : reach[d], size: cell }))));
    this.n = this.lines.map((line) => line.length - 1);
    this.values = new Float32Array(this.n[0]! * this.n[1]! * this.n[2]!);
    const [a, b, c] = this.n as [number, number, number];
    for (let i = 0; i < a; i += ROOM) for (let j = 0; j < b; j += ROOM) for (let k = 0; k < c; k += ROOM) this.sample([i, j, k]);
  }

  private roomAt(i: number, j: number, k: number): Room {
    const [, b, c] = this.count as [number, number, number];
    const at = (i * b + j) * c + k;
    const half = (ROOM * this.size) / 2;
    const middle = (d: number, own: number) => this.origin[d]! + (own + 0.5) * ROOM * this.size;
    return (this.rooms[at] ??= this.field.room(middle(0, i), middle(1, j), middle(2, k), half * 1.9));
  }

  /** Works out the distances in one large room. Parts of it that the skin does not come near get one number. */
  private sample(start: readonly [number, number, number]): void {
    const { size, lines, values, n } = this;
    const [xs, ys, zs] = lines as [Float64Array, Float64Array, Float64Array];
    const [i, j, k] = start;
    const middleOf = (d: number, from: number, count: number) => (lines[d]![start[d]! + from]! + lines[d]![start[d]! + from + count]!) / 2;
    const halfOf = (from: readonly number[], count: number) => Math.max(...from.map((own, d) => lines[d]![start[d]! + own + count]! - lines[d]![start[d]! + own]!)) / 2;
    const half = halfOf([0, 0, 0], ROOM);
    const [mx, my, mz] = [middleOf(0, 0, ROOM), middleOf(1, 0, ROOM), middleOf(2, 0, ROOM)];
    const room = this.field.room(mx, my, mz, half * 1.9);
    // Where nothing is near it is still a number, or the skin could not be put between two of them.
    const far = (x: number, y: number, z: number) => Math.min(this.field.far(room, x, y, z), size * ROOM);
    const middle = far(mx, my, mz);
    const isFar = Math.abs(middle) > half * 2.2;
    for (let c = 0; c < 8; c++) {
      const from = [c & 4 ? HALF : 0, c & 2 ? HALF : 0, c & 1 ? HALF : 0] as const;
      const own = isFar ? middle : far(middleOf(0, from[0], HALF), middleOf(1, from[1], HALF), middleOf(2, from[2], HALF));
      const isNear = !isFar && Math.abs(own) < halfOf(from, HALF) * 2.5;
      for (let a = i + from[0]; a < i + from[0] + HALF; a++) {
        for (let b = j + from[1]; b < j + from[1] + HALF; b++) {
          const row = (a * n[1]! + b) * n[2]!;
          for (let d = k + from[2]; d < k + from[2] + HALF; d++) values[row + d] = isNear ? far(xs[a]!, ys[b]!, zs[d]!) : own;
        }
      }
    }
  }

  far(x: number, y: number, z: number, owner?: { part: number }): number {
    const b = this.count[1]!;
    const c = this.count[2]!;
    const by = CORNERS / (this.size * ROOM);
    const i = Math.floor((x - this.origin[0]!) * by);
    const j = Math.floor((y - this.origin[1]!) * by);
    const k = Math.floor((z - this.origin[2]!) * by);
    const at = (i * b * CORNERS + j) * c * CORNERS + k;
    // Most questions come from the room of the one before.
    let room = at === this.lastAt ? this.last : this.corners.get(at);
    if (!room) {
      const own = (value: number, d: number) => Math.min(Math.max(Math.floor(value / CORNERS), 0), this.count[d]! - 1);
      room = this.field.room(this.origin[0]! + (i + 0.5) / by, this.origin[1]! + (j + 0.5) / by, this.origin[2]! + (k + 0.5) / by, 1.1 / by, this.roomAt(own(i, 0), own(j, 1), own(k, 2)));
      this.corners.set(at, room);
    }
    this.lastAt = at;
    this.last = room;
    // Nothing near: further away than anything that matters here, but still a number.
    return Math.min(this.field.far(room, x, y, z, owner), this.size * ROOM);
  }

  /** The direction out of the form, times how fast the distance grows. */
  slope(x: number, y: number, z: number, step: number): readonly [number, number, number] {
    const a = this.far(x + step, y - step, z - step);
    const b = this.far(x - step, y - step, z + step);
    const c = this.far(x - step, y + step, z - step);
    const d = this.far(x + step, y + step, z + step);
    const by = 1 / (4 * step);
    return [(a - b - c + d) * by, (-a - b + c + d) * by, (-a + b - c + d) * by];
  }
}

const placesOf = (focus: Focus | undefined): readonly Focus[] => (focus ? [focus, ...placesOf(focus.also)] : []);
/** Lines of the grid along one axis: `size` apart, and closer around a focus. The change goes little by little. */
function linesOf(from: number, to: number, size: number, places: readonly { at: number; reach: number; size: number }[]): Float64Array {
  const lines = [from];
  while (lines.at(-1)! < to || (lines.length - 1) % ROOM !== 0) {
    const at = lines.at(-1)!;
    const step = Math.min(size, ...places.map((own) => own.size + 0.3 * Math.max(Math.abs(at - own.at) - own.reach, 0)));
    // Without a focus a line is a whole number of cells from the start, so no error adds up.
    lines.push(places.length > 0 ? at + step : from + lines.length * size);
  }
  return new Float64Array(lines);
}

/** Numbers that grow. */
function twice(old: Float32Array): Float32Array {
  const larger = new Float32Array(old.length * 2);
  larger.set(old);
  return larger;
}

class Points {
  data: Float32Array;
  /** The way out of the form at each point, divided by how fast the distance grows there. */
  out: Float32Array;
  count: number;

  constructor(room: number) {
    [this.data, this.out, this.count] = [new Float32Array(room * 3), new Float32Array(room * 3), 0];
  }
  add(x: number, y: number, z: number): number {
    if (this.count * 3 + 3 > this.data.length) {
      [this.data, this.out] = [twice(this.data), twice(this.out)];
    }
    this.data.set([x, y, z], this.count * 3);
    return this.count++;
  }
}

/** One point in each cell that the skin goes through, and a square around each edge that it cuts. */
function coarse<Room>({ values, n, lines }: Grid<Room>): { points: Points; faces: number[] } {
  const [nx, ny, nz] = n as [number, number, number];
  const points = new Points(1 << 15);
  const faces: number[] = [];
  const own = new Int32Array(values.length).fill(-1);
  const steps = [ny * nz, nz, 1];
  const v = new Float64Array(8);
  for (let i = 0; i < nx - 1; i++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let k = 0; k < nz - 1; k++) {
        const at = (i * ny + j) * nz + k;
        let inside = 0;
        for (let c = 0; c < 8; c++) {
          v[c] = values[at + (c & 4 ? steps[0]! : 0) + (c & 2 ? nz : 0) + (c & 1)]!;
          if (v[c]! < 0) inside++;
        }
        if (inside === 0 || inside === 8) continue;
        const sum = [0, 0, 0];
        let cuts = 0;
        for (let c = 0; c < 8; c++) {
          for (let d = 0; d < 3; d++) {
            const bit = 4 >> d;
            if (c & bit) continue;
            const [a, b] = [v[c]!, v[c | bit]!];
            if (a < 0 === b < 0) continue;
            const t = a / (a - b);
            for (let e = 0; e < 3; e++) sum[e]! += c & (4 >> e) ? 1 : 0;
            sum[d]! += t;
            cuts++;
          }
        }
        const on = (d: number, cell: number) => lines[d]![cell]! + (sum[d]! / cuts) * (lines[d]![cell + 1]! - lines[d]![cell]!);
        own[at] = points.add(on(0, i), on(1, j), on(2, k));
        if (i === 0 || j === 0 || k === 0) continue;
        for (let d = 0; d < 3; d++) {
          const isIn = v[0]! < 0;
          if (isIn === v[4 >> d]! < 0) continue;
          const [p, q] = [steps[(d + 1) % 3]!, steps[(d + 2) % 3]!];
          const square = [own[at]!, own[at - p]!, own[at - p - q]!, own[at - q]!] as const;
          const [a, b, c, e] = isIn ? square : ([square[0], square[3], square[2], square[1]] as const);
          faces.push(a, b, c, a, c, e);
        }
      }
    }
  }
  return { points, faces };
}

/** Puts a point on the skin. `step` is about the length of the edges there. With `isKnown` it goes along the way that it found before. */
function settle<Room>(grid: Grid<Room>, { data, out }: Points, i: number, step: number, isKnown = false): void {
  const at = i * 3;
  const x = data[at]!;
  const y = data[at + 1]!;
  const z = data[at + 2]!;
  if (!isKnown) {
    const [a, b, c] = grid.slope(x, y, z, step * 0.1);
    const by = 1 / Math.max(a * a + b * b + c * c, 0.2);
    out[at] = a * by;
    out[at + 1] = b * by;
    out[at + 2] = c * by;
  }
  const far = Math.min(Math.max(grid.far(x, y, z), -step * 0.5), step * 0.5);
  data[at] = x - out[at]! * far;
  data[at + 1] = y - out[at + 1]! * far;
  data[at + 2] = z - out[at + 2]! * far;
}

/** Halves the edges that are longer than `fine` allows, until there are `room` points. Both faces of an edge halve it in the same place, so no gap opens. */
function finer<Room>(grid: Grid<Room>, points: Points, faces: number[], fine: (x: number, y: number, z: number) => number, room: number): number[] {
  const { size } = grid;
  let now = faces;
  for (let turn = 0; turn < 5; turn++) {
    const middles = new Pairs(now.length / 2);
    const next: number[] = [];
    let made = 0;
    const halve = (a: number, b: number): number => {
      const known = middles.get(a, b);
      if (known !== undefined) return known;
      const { data } = points;
      const ax = data[a * 3]!;
      const ay = data[a * 3 + 1]!;
      const az = data[a * 3 + 2]!;
      const bx = data[b * 3]!;
      const by = data[b * 3 + 1]!;
      const bz = data[b * 3 + 2]!;
      const x = (ax + bx) / 2;
      const y = (ay + by) / 2;
      const z = (az + bz) / 2;
      const long = Math.hypot(ax - bx, ay - by, az - bz);
      const most = Math.min(fine(x, y, z), size) * 1.5;
      let middle = -1;
      if (long > most && points.count < room) {
        middle = points.add(x, y, z);
        settle(grid, points, middle, long * 0.5);
        made++;
      }
      middles.add(a, b, middle);
      return middle;
    };
    for (let f = 0; f < now.length; f += 3) {
      let [a, b, c] = [now[f]!, now[f + 1]!, now[f + 2]!];
      let [ab, bc, ca] = [halve(a, b), halve(b, c), halve(c, a)];
      const cuts = Number(ab >= 0) + Number(bc >= 0) + Number(ca >= 0);
      if (cuts === 0) next.push(a, b, c);
      else if (cuts === 3) next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else {
        // Turned, so the edge that is cut, or the one that is not, comes first.
        while (cuts === 1 ? ab < 0 : ab >= 0) [a, b, c, ab, bc, ca] = [b, c, a, bc, ca, ab];
        if (cuts === 1) next.push(a, ab, c, ab, b, c);
        else next.push(a, b, bc, a, bc, ca, ca, bc, c);
      }
    }
    now = next;
    if (made === 0) break;
  }
  return now;
}

/** Moves each point to the middle of those around it, and back on the skin, so faces get even. */
function even<Room>(grid: Grid<Room>, points: Points, faces: readonly number[], times: number): void {
  const { count } = points;
  for (let turn = 0; turn < times; turn++) {
    const { data } = points;
    const sum = new Float32Array(count * 3);
    const near = new Uint16Array(count);
    const long = new Float32Array(count);
    for (let f = 0; f < faces.length; f += 3) {
      for (let e = 0; e < 3; e++) {
        const [a, b] = [faces[f + e]!, faces[f + ((e + 1) % 3)]!];
        near[a]!++;
        long[a]! += Math.hypot(data[b * 3]! - data[a * 3]!, data[b * 3 + 1]! - data[a * 3 + 1]!, data[b * 3 + 2]! - data[a * 3 + 2]!);
        for (let d = 0; d < 3; d++) sum[a * 3 + d]! += data[b * 3 + d]!;
      }
    }
    for (let i = 0; i < count; i++) {
      if (near[i] === 0) continue;
      for (let d = 0; d < 3; d++) data[i * 3 + d] = data[i * 3 + d]! * 0.4 + (sum[i * 3 + d]! / near[i]!) * 0.6;
      settle(grid, points, i, long[i]! / near[i]!, turn < times - 1);
    }
  }
}

/** The way out at each point from the faces around it, for places where the field is flat. */
function fromFaces(at: Float32Array, faces: readonly number[]): Float32Array {
  const out = new Float32Array(at.length);
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [faces[f]! * 3, faces[f + 1]! * 3, faces[f + 2]! * 3];
    const [ux, uy, uz] = [at[b]! - at[a]!, at[b + 1]! - at[a + 1]!, at[b + 2]! - at[a + 2]!];
    const [vx, vy, vz] = [at[c]! - at[a]!, at[c + 1]! - at[a + 1]!, at[c + 2]! - at[a + 2]!];
    const way = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const i of [a, b, c]) for (let d = 0; d < 3; d++) out[i + d]! += way[d]!;
  }
  return out;
}

/** The faces up to so many steps away from marked points. */
function around(faces: readonly number[], marked: Uint8Array, steps: number): number[] {
  let isNear = marked.slice();
  let own: number[] = [];
  for (let step = 0; step < steps; step++) {
    const next = isNear.slice();
    own = [];
    for (let f = 0; f < faces.length; f += 3) {
      const [a, b, c] = [faces[f]!, faces[f + 1]!, faces[f + 2]!];
      if (!isNear[a] && !isNear[b] && !isNear[c]) continue;
      own.push(a, b, c);
      next[a] = next[b] = next[c] = 1;
    }
    isNear = next;
  }
  return own;
}

/** In a narrow furrow a face can turn over and lie on its neighbour. Its corners then go to the middle of the points around them. */
function unfold(at: Float32Array, normal: Float32Array, faces: readonly number[]): void {
  const isBad = new Uint8Array(at.length / 3);
  // Later turns look only at the neighbourhood of the faces that turned over.
  let near = faces;
  for (let turn = 0; turn < 24; turn++) {
    isBad.fill(0);
    let count = 0;
    for (let f = 0; f < near.length; f += 3) {
      const [a, b, c] = [near[f]! * 3, near[f + 1]! * 3, near[f + 2]! * 3];
      const [ux, uy, uz] = [at[b]! - at[a]!, at[b + 1]! - at[a + 1]!, at[b + 2]! - at[a + 2]!];
      const [vx, vy, vz] = [at[c]! - at[a]!, at[c + 1]! - at[a + 1]!, at[c + 2]! - at[a + 2]!];
      const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const along = x * (normal[a]! + normal[b]! + normal[c]!) + y * (normal[a + 1]! + normal[b + 1]! + normal[c + 1]!) + z * (normal[a + 2]! + normal[b + 2]! + normal[c + 2]!);
      if (along > 0.3 * Math.hypot(x, y, z)) continue;
      count++;
      isBad[a / 3] = isBad[b / 3] = isBad[c / 3] = 1;
    }
    if (count === 0) return;
    if (turn === 0) near = around(faces, isBad, 3);
    const sum = new Map<number, [number, number, number, number]>();
    for (let f = 0; f < near.length; f += 3) {
      for (let e = 0; e < 3; e++) {
        const [a, b] = [near[f + e]!, near[f + ((e + 1) % 3)]! * 3];
        if (!isBad[a]) continue;
        const own = sum.get(a) ?? [0, 0, 0, 0];
        sum.set(a, [own[0] + at[b]!, own[1] + at[b + 1]!, own[2] + at[b + 2]!, own[3] + 1]);
      }
    }
    for (const [i, [x, y, z, n]] of sum) at.set([x / n, y / n, z / n], i * 3);
  }
}

const wider = (focus: Focus, size: number): Focus => ({ ...focus, size: Math.min(focus.size * 1.7, size), also: focus.also && wider(focus.also, size) });
export function skinOf<Room>(field: Field<Room>, size: number, fine?: (x: number, y: number, z: number) => number, focus?: Focus, most = Infinity): ClaySkin {
  let grid = new Grid(field, size, focus);
  let { points, faces: first } = coarse(grid);
  // The lines of a focus go through the whole form. On a large one they alone can be more than enough.
  for (let near = focus, turn = 0; near && first.length / 3 > most && turn < 3; turn++) {
    near = wider(near, size);
    grid = new Grid(field, size, near);
    ({ points, faces: first } = coarse(grid));
  }
  for (let i = 0; i < points.count; i++) settle(grid, points, i, size);
  const faces = fine ? finer(grid, points, first, fine, most / 2) : first;
  even(grid, points, faces, 3);
  const at = points.data.slice(0, points.count * 3);
  const normal = new Float32Array(at.length);
  const part = new Uint8Array(points.count);
  const owner = { part: 0 };
  const flat = fromFaces(at, faces);
  for (let i = 0; i < points.count; i++) {
    const [x, y, z] = [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!];
    const step = Math.min(fine?.(x, y, z) ?? size, size) * 0.35;
    let [a, b, c] = grid.slope(x, y, z, step);
    if (Math.hypot(a, b, c) < 0.05) [a, b, c] = [flat[i * 3]!, flat[i * 3 + 1]!, flat[i * 3 + 2]!];
    const long = Math.hypot(a, b, c);
    if (long === 0) [a, b, c] = [0, 1, 0];
    const by = 1 / (long || 1);
    normal.set([a * by, b * by, c * by], i * 3);
    // Exactly on the skin, with the exact way out.
    const far = grid.far(x, y, z, owner);
    part[i] = owner.part;
    if (Math.abs(far) < step) at.set([x - a * by * far, y - b * by * far, z - c * by * far], i * 3);
  }
  unfold(at, normal, faces);
  return { at, normal, faces: new Uint32Array(faces), part };
}
