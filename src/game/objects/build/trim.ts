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
/** near, far: the metres between which this level is shown. isTree: its crown is high over the camera. */
export interface Seen { near: number; far: number; isTree: boolean }
export interface Cover { texture: BakedTexture; data: readonly Uint8Array[] }

/** Points of the screen across one metre that is one metre away, on a screen of 1440 lines. */
const FOCUS = 1970;
/**
 * One more triangle is worth so many empty points. Measured: with 8 the triangles cost more than the points. For the crown of a tree the picture takes the
 * same time from 80 to 900, so few triangles are right. Grass and ferns fill the picture in many layers, and with 900 their empty points cost time.
 */
const WORTH = { tree: 900, plant: 250 };
/** Cuts that are tried in each direction. */
const TRIES = 7;
/** So many of all cuts are worked out in full. */
const EXACT = 3;
/** Farther than any point: nothing is there. */
const NONE = 1e9;
const WAYS: readonly Uv[] = [[1, 0], [0, 1], [Math.SQRT1_2, Math.SQRT1_2], [Math.SQRT1_2, -Math.SQRT1_2]];

const cross = (o: Uv, a: Uv, b: Uv): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function areaOf(p: readonly Uv[]): number {
  let sum = 0;
  for (let i = 0; i < p.length; i++) { const [a, b] = [p[i], p[i + 1 < p.length ? i + 1 : 0]]; sum += a[0] * b[1] - a[1] * b[0]; }
  return sum / 2;
}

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

  /** Adds the runs of points that show something in a part of a row. The picture repeats. */
  addRuns(runs: number[], y: number, left: number, right: number): void {
    const { size, bits } = this;
    const row = (((y % size) + size) % size) * size;
    let from = NONE;
    for (let x = left; x <= right; x++) {
      const isFull = bits[row + (((x % size) + size) % size)] === 1;
      if (isFull && from === NONE) from = x;
      if (!isFull && from !== NONE) { runs.push(y, from, x - 1); from = NONE; }
    }
    if (from !== NONE) runs.push(y, from, right);
  }
}

/** Points of the picture that lie side by side, row after row from the top down: three numbers for each run of them, its row and its first and last point. */
type Runs = readonly number[];
/** The lowest and the highest point of each row. An empty row has them the wrong way round. */
interface Rows { low: Float64Array; high: Float64Array }
const emptyRows = (count: number): Rows => ({ low: new Float64Array(count).fill(NONE), high: new Float64Array(count).fill(-NONE) });

/** The outline that was made last. It has room for every form, so that a trial makes no lists. */
const last = { xs: new Float64Array(8192), ys: new Float64Array(8192), count: 0 };

/** Walks along one side of the rows and adds its corners to the outline: down along the highest ends, or up along the lowest. A point widens the rows above and below its own one. */
function walk(ends: Float64Array, top: number, sign: 1 | -1): void {
  const { xs, ys } = last;
  const first = last.count;
  let count = first;
  for (let k = 0; k <= ends.length + 1; k++) {
    const row = sign > 0 ? k : ends.length + 1 - k;
    const above = row >= 2 ? ends[row - 2] * sign : -NONE;
    const below = row < ends.length ? ends[row] * sign : -NONE;
    const out = above > below ? above : below;
    if (out === -NONE) continue;
    const [x, y] = [out * sign + 0.5 + sign, top + row - 0.5];
    while (count > first + 1 && (xs[count - 1] - xs[count - 2]) * (y - ys[count - 2]) - (ys[count - 1] - ys[count - 2]) * (x - xs[count - 2]) <= 0) count--;
    xs[count] = x;
    ys[count++] = y;
  }
  last.count = count;
}

/**
 * The smallest outline without a dent around all points and one more point on each side of them, against the clock like all of them here, as `last`.
 * The answer is its area. The rows are in order already, so nothing is sorted.
 */
function surround({ low, high }: Rows, top: number): number {
  last.count = 0;
  walk(high, top, 1);
  walk(low, top, -1);
  const { xs, ys, count } = last;
  let sum = 0;
  for (let i = 0, j = count - 1; i < count; j = i++) sum += xs[j] * ys[i] - ys[j] * xs[i];
  return sum / 2;
}
function outlineOf(rows: Rows, top: number): Uv[] {
  surround(rows, top);
  return Array.from({ length: last.count }, (_, i): Uv => [last.xs[i], last.ys[i]]);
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

  private outline(rows: Rows, top: number): Uv[] {
    const full = outlineOf(rows, top);
    if (full.length < 3) return [];
    const exact = clipped(full, this.whole);
    const easy = clipped(simpler(full, this.worth), this.whole);
    return this.cost(easy) < this.cost(exact) ? easy : exact;
  }

  cost(form: readonly Uv[]): number { return form.length < 3 ? 0 : areaOf(form) + this.worth * (form.length - 2); }

  /** The cheapest straight cut through the points, or null. Only the ends of each row count for an outline, so one pass in each direction is enough. */
  private bestCut(points: Runs): { cost: number; way: Uv; at: number } | null {
    const top = points[0];
    const cuts: { area: number; halves: [Rows, Rows]; way: Uv; at: number }[] = [];
    for (const way of WAYS) {
      const { bands, places } = bandsOf(points, way);
      const [before, after] = [sums(bands), sums(bands.toReversed()).reverse()];
      for (let k = 1; k <= TRIES; k++) {
        const [one, two] = [surround(before[k - 1], top), surround(after[k], top)];
        if (one > 0 && two > 0) cuts.push({ area: one + two, halves: [before[k - 1], after[k]], way, at: places[k - 1] });
      }
    }
    // The area without the corners says which cuts can be the best: only for those the exact forms are made.
    let best: { cost: number; way: Uv; at: number } | null = null;
    for (const { halves, way, at } of cuts.sort((x, y) => x.area - y.area).slice(0, EXACT)) {
      const cost = halves.reduce((sum, half) => sum + this.cost(this.outline(half, top)), 0);
      if (!best || cost < best.cost) best = { cost, way, at };
    }
    return best;
  }

  /** The forms that cover these points best. */
  cut(points: Runs): Uv[][] {
    if (points.length === 0) return [];
    const form = this.outline(bandsOf(points, [1, 0], 0).bands[0], points[0]);
    // Two forms have two triangles or more: a small one is not worth a cut.
    if (areaOf(form) < this.worth * 1.5) return [form];
    const best = this.bestCut(points);
    if (!best || best.cost >= this.cost(form)) return [form];
    return halvesOf(points, best.way, best.at).flatMap((half) => this.cut(half));
  }
}

/** The first point of a row that lies behind a line across a direction. */
const firstBehind = (y: number, [u, v]: Uv, at: number): number => (u === 0 ? (y * v >= at ? -NONE : NONE) : Math.ceil((at - y * v) / u - 1e-9));

function halvesOf(points: Runs, way: Uv, at: number): [number[], number[]] {
  const [before, after]: [number[], number[]] = [[], []];
  for (let i = 0; i < points.length; i += 3) {
    const [y, from, to] = [points[i], points[i + 1], points[i + 2]];
    const line = firstBehind(y, way, at);
    if (from < line) before.push(y, from, Math.min(to, line - 1));
    if (to >= line) after.push(y, Math.max(from, line), to);
  }
  return [before, after];
}

/** The rows of the points in bands across a direction, with the places between the bands. */
function bandsOf(points: Runs, way: Uv, tries = TRIES): { bands: Rows[]; places: number[] } {
  const [u, v] = way;
  const top = points[0];
  const rows = points[points.length - 3] - top + 1;
  let [least, most] = [Infinity, -Infinity];
  for (let i = 0; i < points.length; i += 3) {
    least = Math.min(least, points[i + 1] * u + points[i] * v);
    most = Math.max(most, points[i + 2] * u + points[i] * v);
  }
  const places = Array.from({ length: tries }, (_, k) => least + ((most - least) * (k + 1)) / (tries + 1));
  const bands = Array.from({ length: tries + 1 }, () => emptyRows(rows));
  for (let i = 0; i < points.length; i += 3) {
    const y = points[i];
    let from = points[i + 1];
    for (let k = 0; k <= tries && from <= points[i + 2]; k++) {
      const line = k < tries ? firstBehind(y, way, places[k]) : NONE;
      if (from >= line) continue;
      const { low, high } = bands[k];
      low[y - top] = Math.min(low[y - top], from);
      high[y - top] = Math.max(high[y - top], Math.min(points[i + 2], line - 1));
      from = line;
    }
  }
  return { bands, places };
}

/** The first band, the first two together, the first three, and so on. */
function sums(bands: readonly Rows[]): Rows[] {
  const out: Rows[] = [];
  for (const { low, high } of bands) {
    const sum: Rows = { low: low.slice(), high: high.slice() };
    const before = out.at(-1);
    for (let row = 0; before && row < low.length; row++) {
      if (before.low[row] < sum.low[row]) sum.low[row] = before.low[row];
      if (before.high[row] > sum.high[row]) sum.high[row] = before.high[row];
    }
    out.push(sum);
  }
  return out;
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

/** The points of the mask in a form. Points at its edge count too: half of them lies inside. */
function pointsIn(form: readonly Uv[], mask: Mask): Runs {
  const ys = form.map(([, y]) => y);
  const xs = form.map(([x]) => x);
  const [least, most] = [Math.floor(Math.min(...xs)), Math.floor(Math.max(...xs))];
  const runs: number[] = [];
  for (let y = Math.floor(Math.min(...ys)); y <= Math.floor(Math.max(...ys)); y++) {
    let [left, right] = [least, most];
    for (let k = 0; k < form.length; k++) {
      const [[ax, ay], [bx, by]] = [form[k], form[(k + 1) % form.length]];
      const [dx, dy] = [bx - ax, by - ay];
      // dx * (y + 0.5 - ay) - dy * (x + 0.5 - ax) must not be under the edge.
      const room = dx * (y + 0.5 - ay) + 0.7 * Math.hypot(dx, dy) - dy * (0.5 - ax);
      if (dy > 0) right = Math.min(right, Math.floor(room / dy));
      else if (dy < 0) left = Math.max(left, Math.ceil(room / dy));
      else if (room < 0) right = left - 1;
    }
    mask.addRuns(runs, y, left, right);
  }
  return runs;
}

/** The same cards without most of their empty parts. */
export function trimmed(cards: Cards, cover: Cover, { near, far: end, isTree }: Seen): Trimmed {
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
    const worth = 1.5 ** Math.round(Math.log(((isTree ? WORTH.tree : WORTH.plant) * (middle / FOCUS) ** 2) / 0.6 / scaleOf(corners)) / Math.log(1.5));
    const cutter = new Cutter(form, worth);
    // The same piece can begin at another corner.
    const key = [worth, ...form.map((p) => p.map((value) => Math.round(value * 4)).join()).toSorted()].join(' ');
    const pieces = cuts.get(key) ?? cutter.cut(pointsIn(form, mask));
    cuts.set(key, pieces);
    const cost = pieces.reduce((sum, piece) => sum + cutter.cost(piece), 0);
    if (pieces.length > 0 && cost >= cutter.cost(form)) { packer.add(corners); continue; }
    for (const piece of pieces) if (piece.length > 2) packer.add((isTurned ? piece.toReversed() : piece).map((uv) => between(corners, uv)));
  }
  return packer.finish();
}
