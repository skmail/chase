/**
 * Cuts the cards of leaves and grass to the outline of what is painted on them. Most of a card is empty, and the graphics card pays for each empty
 * point as for a full one. The picture on the card stays where it is, so the plant looks the same.
 */
import type { BakedTexture } from '../baked-file.ts';

type Uv = [number, number];
type Triple = [number, number, number];
interface Corner { uv: Uv; at: Triple; normal: Triple; tint: Triple }
/** corners: 16 bytes each, see pack/reader.ts. part: the numbers of the struct `Part`. */
export interface Cards { corners: Uint32Array; tints: Uint32Array; indices: ArrayLike<number>; part: Float32Array }
export interface Trimmed { corners: Uint32Array; tints: Uint32Array; indices: Uint16Array | Uint32Array }
/** near, far: the metres between which this level is shown. */
export interface Seen { near: number; far: number }
export interface Cover { texture: BakedTexture; data: readonly Uint8Array[] }

/** Points of the screen across one metre that is one metre away, on a screen of 1440 lines. */
const FOCUS = 1970;
/** One more triangle is worth so many empty points. Measured: from 80 to 400 the picture takes the same time, and with 8 the triangles cost more than the points. */
const WORTH = 250;
/** Cuts that are tried in each direction. */
const TRIES = 7;
const WAYS: readonly Uv[] = [[1, 0], [0, 1], [Math.SQRT1_2, Math.SQRT1_2], [Math.SQRT1_2, -Math.SQRT1_2]];

const cross = (o: Uv, a: Uv, b: Uv): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const areaOf = (p: readonly Uv[]): number => p.reduce((sum, a, i) => { const b = p[(i + 1) % p.length]; return sum + a[0] * b[1] - a[1] * b[0]; }, 0) / 2;

/** The one channel of a BC4 picture. */
function unpack(data: Uint8Array, bytesPerRow: number, [w, h]: readonly [number, number]): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let by = 0; by < h; by += 4) for (let bx = 0; bx < w; bx += 4) {
    const o = (by / 4) * bytesPerRow + (bx / 4) * 8;
    const [a, b] = [data[o], data[o + 1]];
    const steps = a > b ? [a, b, ...[1, 2, 3, 4, 5, 6].map((k) => (a * (7 - k) + b * k) / 7)] : [a, b, ...[1, 2, 3, 4].map((k) => (a * (5 - k) + b * k) / 5), 0, 255];
    const [low, high] = [data[o + 2] | (data[o + 3] << 8) | (data[o + 4] << 16), data[o + 5] | (data[o + 6] << 8) | (data[o + 7] << 16)];
    for (let k = 0; k < 16; k++) {
      const bits = k < 8 ? low >> (k * 3) : high >> ((k - 8) * 3);
      if (bx + (k & 3) < w && by + (k >> 2) < h) out[(by + (k >> 2)) * w + bx + (k & 3)] = steps[bits & 7];
    }
  }
  return out;
}

/** Which points of the picture show something at these distances. Far away the picture is blurred, and its leaves are wider and softer. */
class Mask {
  readonly size: number;
  private readonly bits: Uint8Array;

  constructor({ texture, data }: Cover, from: number, to: number) {
    const base = Math.min(1, texture.mips.length - 1);
    const size = texture.mips[base].size[0];
    this.size = size;
    this.bits = new Uint8Array(size * size);
    const last = texture.mips.length - 1;
    for (let copy = Math.min(Math.max(Math.floor(from), 0), last); copy <= Math.min(Math.max(Math.ceil(to), 0), last); copy++) {
      const { bytesPerRow, size: [w, h] } = texture.mips[copy];
      const map = unpack(data[copy], bytesPerRow, [w, h]);
      const least = copy < 2 ? 76 : 40;
      const at = (x: number, y: number): number => map[(((y % h) + h) % h) * w + (((x % w) + w) % w)];
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const [u, v] = [((x + 0.5) / size) * w - 0.5, ((y + 0.5) / size) * h - 0.5];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const [s, t] = [u - i, v - j];
        const value = (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
        if (value > least) this.bits[y * size + x] = 1;
      }
    }
  }

  has(x: number, y: number): boolean {
    const { size } = this;
    return this.bits[(((y % size) + size) % size) * size + (((x % size) + size) % size)] === 1;
  }
}

/** The smallest outline without a dent, against the clock like all of them here. */
function hull(points: Uv[]): Uv[] {
  const sorted = points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly Uv[]): Uv[] => {
    const out: Uv[] = [];
    for (const p of list) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.toReversed())];
}

/** The points at the ends of each row: no other point can lie on the outline. The points come row after row. */
function endsOf(points: readonly Uv[]): Uv[] {
  const out: Uv[] = [];
  for (let i = 0; i < points.length; i++) {
    const isFirst = i === 0 || points[i - 1][1] !== points[i][1];
    if (isFirst || i === points.length - 1 || points[i + 1][1] !== points[i][1]) out.push(points[i]);
  }
  return out;
}

/** The part of a form that lies inside of another one without dents. */
function clipped(form: readonly Uv[], by: readonly Uv[]): Uv[] {
  let left = [...form];
  for (let i = 0; i < by.length && left.length > 0; i++) {
    const [a, b] = [by[i], by[(i + 1) % by.length]];
    const next: Uv[] = [];
    for (let k = 0; k < left.length; k++) {
      const [p, q] = [left[k], left[(k + 1) % left.length]];
      const [m, n] = [cross(a, b, p), cross(a, b, q)];
      if (m >= 0) next.push(p);
      if ((m > 0 && n < 0) || (m < 0 && n > 0)) next.push([p[0] + ((q[0] - p[0]) * m) / (m - n), p[1] + ((q[1] - p[1]) * m) / (m - n)]);
    }
    left = next;
  }
  return left.filter((p, i) => { const q = left[(i + 1) % left.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3; });
}

/** Takes sides away while the outline grows by less than a triangle is worth. */
function simpler(form: Uv[], worth: number): Uv[] {
  let now = form;
  while (now.length > 3) {
    let best: { more: number; form: Uv[] } | null = null;
    for (let i = 0; i < now.length; i++) {
      const n = now.length;
      const [a, b, c, d] = [0, 1, 2, 3].map((k) => now[(i + k) % n]);
      // The side from b to c goes, and its two neighbours meet outside of it.
      const [e, f] = [[b[0] - a[0], b[1] - a[1]], [d[0] - c[0], d[1] - c[1]]];
      const turn = e[0] * f[1] - e[1] * f[0];
      if (turn <= 1e-9) continue;
      const t = ((c[0] - a[0]) * f[1] - (c[1] - a[1]) * f[0]) / turn;
      if (t < 1) continue;
      const tip: Uv = [a[0] + e[0] * t, a[1] + e[1] * t];
      const more = Math.abs(cross(b, c, tip)) / 2;
      if (more < worth && (!best || more < best.more)) best = { more, form: now.map((p, k) => (k === (i + 1) % n ? tip : p)).filter((_, k) => k !== (i + 2) % n) };
    }
    if (!best) break;
    now = best.form;
  }
  return now;
}

/** One card: a form in the picture. worth: the points of the picture that pay for one triangle. */
class Cutter {
  private readonly worth: number;
  private readonly whole: readonly Uv[];

  constructor(whole: readonly Uv[], worth: number) {
    this.whole = whole;
    this.worth = worth;
  }

  private outline(points: readonly Uv[]): Uv[] {
    const around = endsOf(points).flatMap(([x, y]): Uv[] => [[x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1], [x + 1, y + 1]]);
    const full = hull(around);
    const exact = clipped(full, this.whole);
    const easy = clipped(simpler(full, this.worth), this.whole);
    return this.cost(easy) < this.cost(exact) ? easy : exact;
  }

  cost(form: readonly Uv[]): number { return form.length < 3 ? 0 : areaOf(form) + this.worth * (form.length - 2); }

  /** The cheapest straight cut through the points, or null. Only the ends of each row count for an outline, so one pass in each direction is enough. */
  private bestCut(points: readonly Uv[]): { cost: number; way: Uv; at: number } | null {
    let best: { cost: number; way: Uv; at: number } | null = null;
    for (const way of WAYS) {
      const { bands, places } = bandsOf(points, way);
      for (let k = 1; k <= TRIES; k++) {
        const halves = [rowEnds(bands.slice(0, k)), rowEnds(bands.slice(k))];
        if (halves.some((half) => half.length === 0)) continue;
        const cost = halves.reduce((sum, half) => sum + this.cost(this.outline(half)), 0);
        if (!best || cost < best.cost) best = { cost, way, at: places[k - 1] };
      }
    }
    return best;
  }

  /** The forms that cover these points best. */
  cut(points: readonly Uv[]): Uv[][] {
    if (points.length === 0) return [];
    const form = this.outline(points);
    // Two forms have two triangles or more: a small one is not worth a cut.
    if (areaOf(form) < this.worth * 1.5) return [form];
    const best = this.bestCut(points);
    if (!best || best.cost >= this.cost(form)) return [form];
    const { way: [u, v], at } = best;
    return [...this.cut(points.filter(([x, y]) => x * u + y * v < at)), ...this.cut(points.filter(([x, y]) => x * u + y * v >= at))];
  }
}

/** The first and the last point of each row, by the y of the row. */
type Rows = Map<number, [low: number, high: number]>;

/** The points in bands across a direction, with the places between the bands. */
function bandsOf(points: readonly Uv[], [u, v]: Uv): { bands: Rows[]; places: number[] } {
  let [low, high] = [Infinity, -Infinity];
  for (const [x, y] of points) {
    const along = x * u + y * v;
    if (along < low) low = along;
    if (along > high) high = along;
  }
  const places = Array.from({ length: TRIES }, (_, k) => low + ((high - low) * (k + 1)) / (TRIES + 1));
  const bands = Array.from({ length: TRIES + 1 }, (): Rows => new Map());
  for (const [x, y] of points) {
    const along = x * u + y * v;
    let k = 0;
    while (k < TRIES && along >= places[k]) k++;
    widen(bands[k], y, x, x);
  }
  return { bands, places };
}
function widen(rows: Rows, y: number, low: number, high: number): void {
  const row = rows.get(y);
  if (!row) rows.set(y, [low, high]);
  else {
    if (low < row[0]) row[0] = low;
    if (high > row[1]) row[1] = high;
  }
}
function rowEnds(bands: readonly Rows[]): Uv[] {
  const all: Rows = new Map();
  for (const band of bands) for (const [y, [low, high]] of band) widen(all, y, low, high);
  return [...all].flatMap(([y, [low, high]]): Uv[] => (low === high ? [[low, y]] : [[low, y], [high, y]]));
}

function normalOf(steps: number): Triple {
  const [x, y] = [((steps & 4095) / 4095) * 2 - 1, ((steps >>> 12) / 4095) * 2 - 1];
  const up = 1 - Math.abs(x) - Math.abs(y);
  const t = Math.max(-up, 0);
  return [x - (x >= 0 ? t : -t), y - (y >= 0 ? t : -t), up];
}
function stepsOf([x, y, z]: Triple): number {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let [p, q] = [x / sum, y / sum];
  if (z < 0) [p, q] = [(1 - Math.abs(q)) * (p >= 0 ? 1 : -1), (1 - Math.abs(p)) * (q >= 0 ? 1 : -1)];
  const step = (value: number): number => Math.round((value * 0.5 + 0.5) * 4095);
  return (step(p) | (step(q) << 12)) >>> 0;
}

/** Reads and writes corners in the form of the library. The box stays the same. */
class Packer {
  private readonly cards: Cards;
  private readonly size: number;
  private readonly known = new Map<string, number>();
  private readonly tints = new Map<number, number>();
  private readonly words: number[] = [];
  private readonly list: number[] = [];

  constructor(cards: Cards, size: number) {
    this.cards = cards;
    this.size = size;
  }

  read(index: number): Corner {
    const { corners, tints, part } = this.cards;
    const [x, y, z, w] = corners.subarray(index * 4, index * 4 + 4);
    const steps = [x & 0xffff, x >>> 16, y & 0xffff, y >>> 16, z & 0xffff].map((value) => value / 65535);
    const tint = tints[w & 0xffffff];
    return {
      at: [part[20] + steps[0] * part[25], part[21] + steps[1] * part[26], part[22] + steps[2] * part[27]],
      uv: [(part[23] + steps[3] * part[28]) * this.size, (part[24] + steps[4] * part[29]) * this.size],
      normal: normalOf(((z >>> 16) | ((w >>> 24) << 16)) >>> 0), tint: [tint & 1023, (tint >>> 10) & 1023, (tint >>> 20) & 1023],
    };
  }

  private write({ at, uv, normal, tint }: Corner): number {
    const { part } = this.cards;
    const step = (value: number, low: number, long: number): number => Math.round(Math.min(Math.max((value - low) / long, 0), 1) * 65535);
    const [x, y, z] = at.map((value, k) => step(value, part[20 + k], part[25 + k]));
    const [u, v] = [step(uv[0] / this.size, part[23], part[28]), step(uv[1] / this.size, part[24], part[29])];
    const mixed = (Math.round(tint[0]) | (Math.round(tint[1]) << 10) | (Math.round(tint[2]) << 20)) >>> 0;
    const number = this.tints.get(mixed) ?? this.tints.size;
    this.tints.set(mixed, number);
    const way = stepsOf(normal);
    const words = [(x | (y << 16)) >>> 0, (z | (u << 16)) >>> 0, (v | ((way & 0xffff) << 16)) >>> 0, (number | ((way >>> 16) << 24)) >>> 0];
    const key = words.join();
    const same = this.known.get(key);
    if (same !== undefined) return same;
    const next = this.known.size;
    this.known.set(key, next);
    this.words.push(...words);
    return next;
  }

  add(corners: readonly Corner[]): void {
    const numbers = corners.map((corner) => this.write(corner));
    for (let k = 1; k + 1 < numbers.length; k++) if (numbers[0] !== numbers[k] && numbers[k] !== numbers[k + 1] && numbers[0] !== numbers[k + 1]) this.list.push(numbers[0], numbers[k], numbers[k + 1]);
  }

  finish(): Trimmed {
    return { corners: Uint32Array.from(this.words), tints: Uint32Array.from(this.tints.keys()), indices: this.known.size > 65535 ? Uint32Array.from(this.list) : Uint16Array.from(this.list) };
  }
}

/** The values of a flat triangle at a place of its picture. */
function between([a, b, c]: readonly Corner[], uv: Uv): Corner {
  const whole = cross(a.uv, b.uv, c.uv);
  const shares = [cross(b.uv, c.uv, uv) / whole, cross(c.uv, a.uv, uv) / whole, cross(a.uv, b.uv, uv) / whole];
  const mix = (of: (corner: Corner) => Triple): Triple => [0, 1, 2].map((k) => of(a)[k] * shares[0] + of(b)[k] * shares[1] + of(c)[k] * shares[2]) as Triple;
  const tint = mix((corner) => corner.tint).map((value) => Math.min(Math.max(value, 0), 1023)) as Triple;
  return { uv, at: mix((corner) => corner.at), normal: mix((corner) => corner.normal), tint };
}

const far = (a: Triple, b: Triple): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Two triangles that make one flat piece of picture are one card. The answer has the corners in the order around it. */
function joined(first: readonly number[], second: readonly number[], read: (index: number) => Corner): number[] | null {
  const shared = first.filter((index) => second.includes(index));
  if (shared.length !== 2) return null;
  const tip = second.find((index) => !shared.includes(index))!;
  const [own, other] = [first.map(read), read(tip)];
  if (Math.abs(cross(own[0].uv, own[1].uv, own[2].uv)) < 1e-3) return null;
  const guess = between(own, other.uv);
  if (far(guess.at, other.at) > 0.01 * far(own[0].at, other.at) + 1e-5 || far(guess.normal, other.normal) > 0.1 || far(guess.tint, other.tint) > 24) return null;
  const at = first.findIndex((index, k) => shared.includes(index) && shared.includes(first[(k + 1) % 3]));
  const around = [...first.slice(0, at + 1), tip, ...first.slice(at + 1)];
  const uvs = around.map((index) => read(index).uv);
  const sign = Math.sign(areaOf(uvs));
  return uvs.every((p, k) => cross(p, uvs[(k + 1) % 4], uvs[(k + 2) % 4]) * sign > 1e-3) ? around : null;
}

function cardsOf(indices: ArrayLike<number>, read: (index: number) => Corner): number[][] {
  const triangles = Array.from({ length: indices.length / 3 }, (_, t) => [indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]]);
  const out: number[][] = [];
  for (let t = 0; t < triangles.length; t++) {
    const pair = t + 1 < triangles.length ? joined(triangles[t], triangles[t + 1], read) : null;
    out.push(pair ?? triangles[t]);
    if (pair) t++;
  }
  return out;
}

/** Square metres of the world for each square point of the picture. */
function scaleOf([a, b, c]: readonly Corner[]): number {
  const [e, f] = [b, c].map((corner) => corner.at.map((value, k) => value - a.at[k]));
  return Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / Math.max(Math.abs(cross(a.uv, b.uv, c.uv)), 1e-9);
}

function pointsIn(form: readonly Uv[], mask: Mask): Uv[] {
  const points: Uv[] = [];
  const [xs, ys] = [form.map(([x]) => x), form.map(([, y]) => y)];
  const sides = form.map((a, k) => { const b = form[(k + 1) % form.length]; return { a, b, edge: -0.7 * Math.hypot(b[0] - a[0], b[1] - a[1]) }; });
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
    if (!mask.has(x, y)) continue;
    const p: Uv = [x + 0.5, y + 0.5];
    // Points at the edge count too: half of them lies inside.
    if (sides.every(({ a, b, edge }) => cross(a, b, p) >= edge)) points.push(p);
  }
  return points;
}

/** The same cards without most of their empty parts. */
export function trimmed(cards: Cards, cover: Cover, { near, far: end }: Seen): Trimmed {
  const size = cover.texture.mips[Math.min(1, cover.texture.mips.length - 1)].size[0];
  const packer = new Packer(cards, size);
  const read = (index: number): Corner => packer.read(index);
  const all = cardsOf(cards.indices, read);
  const middle = Math.sqrt(near * end);
  const scales = all.map((card) => scaleOf(card.map(read))).toSorted((a, b) => a - b);
  // Metres across one point of the largest copy: it says which copy is seen at which distance.
  const point = Math.sqrt(scales[scales.length >> 1]) * (size / cover.texture.mips[0].size[0]);
  /** Many cards show the same piece of the picture. */
  const cuts = new Map<string, Uv[][]>();
  const mask = new Mask(cover, Math.log2(near / FOCUS / point), Math.log2(end / FOCUS / point));
  for (const card of all) {
    const corners = card.map(read);
    const form = corners.map(({ uv }) => uv);
    const isTurned = areaOf(form) < 0;
    if (isTurned) form.reverse();
    if (areaOf(form) < 0.5) { packer.add(corners); continue; }
    // Cards are seen from all sides, so a bit more than half of their size is on the screen.
    const worth = 1.5 ** Math.round(Math.log((WORTH * (middle / FOCUS) ** 2) / 0.6 / scaleOf(corners)) / Math.log(1.5));
    const cutter = new Cutter(form, worth);
    const key = [worth, ...form.flatMap((p) => p.map((value) => Math.round(value * 4)))].join();
    const pieces = cuts.get(key) ?? cutter.cut(pointsIn(form, mask));
    cuts.set(key, pieces);
    const cost = pieces.reduce((sum, piece) => sum + cutter.cost(piece), 0);
    if (pieces.length > 0 && cost >= cutter.cost(form)) { packer.add(corners); continue; }
    for (const piece of pieces) if (piece.length > 2) packer.add((isTurned ? piece.toReversed() : piece).map((uv) => between(corners, uv)));
  }
  return packer.finish();
}
