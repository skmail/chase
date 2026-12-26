/**
 * The pattern of a fine mesh in a picture, for a light mesh to wear: stripes, spots and shade that were in the tint of thousands of
 * corners. Each triangle of the light mesh has a patch of its own, so no form must be unwrapped, and it takes its tint from the nearest
 * corners of the fine one.
 */
import type { Part } from "./mesh.ts";
import { CORNER, type Welded } from "./weld.ts";

/** Points along a side of the picture. The tint of 100,000 triangles is not finer than this. */
export const PATCH_SIZE = 512;
/** A tint can be lighter than white. The picture holds the square root, so that dark tints keep their steps. */
export const PATCH_RANGE = 2;

export interface Patches {
  /** Two numbers for each corner. */
  uv: Float32Array;
  /** Red, green, blue and nothing. */
  pixels: Uint8Array;
  /** How much stronger the tint is than the picture says. White feathers on a brown base need ten times its colour. */
  gain: number;
  /** The picture is still empty, and this is what it needs. See `paintLater`. */
  later?: Later;
}
/** A picture that waits for the graphics card. */
export interface Later {
  pattern: Pattern;
  pixels: Uint8Array;
  /** 32 numbers for each triangle: its places, normals and tints, the corner of its tile, by how much it is turned there, and how long its sides are. */
  faces: Float32Array<ArrayBuffer>;
  /** Which triangle a point belongs to, from 1. */
  owners: Uint32Array<ArrayBuffer>;
  /** Paints it on the processor. */
  now: () => void;
}

/** What the tints of a part are divided by, so that the strongest one fits into bytes. */
export function gainOf(tints: Float32Array, first = 0, step = 3): number {
  let high = PATCH_RANGE;
  for (let i = first; i < tints.length; i += step) high = Math.max(high, tints[i]!, tints[i + 1]!, tints[i + 2]!);
  return high / PATCH_RANGE;
}

/** Less than this between the tints of a part, and its corners are enough. */
const PLAIN = 0.12;
/** Something that only a picture can keep when most corners go. */
export function hasPattern({ corners }: Welded): boolean {
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 8; i < corners.length; i += CORNER) {
    for (let k = 0; k < 3; k++) {
      low[k] = Math.min(low[k]!, corners[i + k]!);
      high[k] = Math.max(high[k]!, corners[i + k]!);
    }
  }
  return high.some((value, k) => value - low[k]! > PLAIN);
}

/** Art that is cut out: nearly every triangle has one flat tint, and the edges of the colours are edges of the mesh. The light mesh keeps those edges, and a picture would blur them. */
export function isCut({ corners, index }: Welded): boolean {
  let mixed = 0;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t]! * CORNER, index[t + 1]! * CORNER, index[t + 2]! * CORNER];
    for (let k = 8; k < 11; k++) if (Math.max(corners[a + k]!, corners[b + k]!, corners[c + k]!) - Math.min(corners[a + k]!, corners[b + k]!, corners[c + k]!) > PLAIN / 4) {
      mixed++;
      break;
    }
  }
  return mixed / (index.length / 3) < 0.02;
}

/** So many points know the tint of the whole surface. */
const SAMPLES = 70_000;
/** Numbers for each point: its place, its normal and its tint. */
const SAMPLE = 9;

/** Even points on the fine mesh. Its corners are not even: an eye has as many as a whole leg. */
function samplesOf({ corners, index }: Welded): { samples: Float32Array; apart: number } {
  const areas = new Float32Array(index.length / 3);
  let whole = 0;
  for (let t = 0; t < areas.length; t++) {
    const [a, b, c] = [index[t * 3]! * CORNER, index[t * 3 + 1]! * CORNER, index[t * 3 + 2]! * CORNER];
    const [ux, uy, uz] = [corners[b]! - corners[a]!, corners[b + 1]! - corners[a + 1]!, corners[b + 2]! - corners[a + 2]!];
    const [vx, vy, vz] = [corners[c]! - corners[a]!, corners[c + 1]! - corners[a + 1]!, corners[c + 2]! - corners[a + 2]!];
    areas[t] = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    whole += areas[t]!;
  }
  const each = whole / SAMPLES;
  const samples = new Float32Array((SAMPLES + 1) * SAMPLE);
  let [count, due] = [0, each / 2];
  for (let t = 0; t < areas.length; t++) {
    due += areas[t]!;
    for (; due >= each && count <= SAMPLES; due -= each, count++) {
      // Two numbers that spread evenly over a triangle, whatever comes before.
      let [u, v] = [(count * 0.7548776662) % 1, (count * 0.5698402909) % 1];
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const [a, b, c] = [index[t * 3]! * CORNER, index[t * 3 + 1]! * CORNER, index[t * 3 + 2]! * CORNER];
      for (let k = 0; k < SAMPLE; k++) {
        // Between the normal and the tint of a corner lies its place on the texture.
        const from = k < 6 ? k : k + 2;
        samples[count * SAMPLE + k] = corners[a + from]! * (1 - u - v) + corners[b + from]! * u + corners[c + from]! * v;
      }
    }
  }
  return { samples: samples.subarray(0, count * SAMPLE), apart: Math.sqrt(each) };
}

/** Knows the tint of a fine mesh at any point near it. */
export class Pattern {
  readonly samples: Float32Array<ArrayBuffer>;
  readonly cell: number;
  /** Where the points of each cell begin. */
  readonly starts: Uint32Array<ArrayBuffer>;
  readonly soft: number;
  readonly gain: number;

  constructor(fine: Welded) {
    const { samples, apart } = samplesOf(fine);
    const count = samples.length / SAMPLE;
    this.cell = Math.max(apart, 1e-5) * 1.9;
    this.soft = (apart * 0.35) ** 2;
    this.gain = gainOf(samples, 6, SAMPLE);
    const size = 2 ** Math.ceil(Math.log2(count + 1));
    this.starts = new Uint32Array(size + 1);
    const cells = new Uint32Array(count);
    for (let i = 0; i < count; i++) {
      const at = i * SAMPLE;
      cells[i] = this.slot(Math.floor(samples[at]! / this.cell), Math.floor(samples[at + 1]! / this.cell), Math.floor(samples[at + 2]! / this.cell), size);
      this.starts[cells[i]! + 1]!++;
    }
    for (let i = 0; i < size; i++) this.starts[i + 1]! += this.starts[i]!;
    // Points of one cell lie next to each other, so they are read together.
    this.samples = new Float32Array(samples.length);
    const next = this.starts.slice();
    for (let i = 0; i < count; i++) this.samples.set(samples.subarray(i * SAMPLE, (i + 1) * SAMPLE), next[cells[i]!]!++ * SAMPLE);
  }

  private slot(x: number, y: number, z: number, size = this.starts.length - 1): number {
    const mixed = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
    return (mixed ^ (mixed >>> 15)) & (size - 1);
  }

  /** The tint at `at`, a place and a normal, into `tint`. False when nothing is near. */
  tint(at: Float32Array, tint: Float32Array): boolean {
    // This runs some hundred thousand times for each picture, so it makes no lists.
    const { samples, cell, starts, soft } = this;
    const px = at[0]!;
    const py = at[1]!;
    const pz = at[2]!;
    const nx = at[3]!;
    const ny = at[4]!;
    const nz = at[5]!;
    // The eight cells around the nearest crossing hold everything within half a cell.
    const fx = Math.floor(px / cell - 0.5);
    const fy = Math.floor(py / cell - 0.5);
    const fz = Math.floor(pz / cell - 0.5);
    let r = 0;
    let g = 0;
    let b = 0;
    let sum = 0;
    for (let k = 0; k < 8; k++) {
      const slot = this.slot(fx + (k & 1), fy + ((k >> 1) & 1), fz + (k >> 2));
      const end = starts[slot + 1]!;
      for (let i = starts[slot]!; i < end; i++) {
        const c = i * SAMPLE;
        const dx = samples[c]! - px;
        const dy = samples[c + 1]! - py;
        const dz = samples[c + 2]! - pz;
        const far = dx * dx + dy * dy + dz * dz + soft;
        // The other side of an ear is near too, but it looks the other way.
        const same = samples[c + 3]! * nx + samples[c + 4]! * ny + samples[c + 5]! * nz;
        const weight = (same > 0.2 ? 1 : 0.002) / (far * far);
        r += samples[c + 6]! * weight;
        g += samples[c + 7]! * weight;
        b += samples[c + 8]! * weight;
        sum += weight;
      }
    }
    if (sum === 0) return false;
    tint[0] = r / sum;
    tint[1] = g / sum;
    tint[2] = b / sum;
    return true;
  }
}

/** The two triangles of a tile need this many points between them. */
const GAP = 3;
const LEAST = 5;
const MOST = 64;

/** A square for each two triangles, as large as they are. A point of the picture is `point` metres wide, or more when it is too small for that. */
function tilesOf(sides: Float32Array, point: number): { order: Uint32Array; size: Uint16Array; at: Uint32Array } {
  const order = Uint32Array.from({ length: sides.length }, (_, i) => i).sort((a, b) => sides[b]! - sides[a]!);
  const tiles = Math.ceil(order.length / 2);
  const [size, at] = [new Uint16Array(tiles), new Uint32Array(tiles)];
  const pack = (scale: number): boolean => {
    let [x, y, row] = [0, 0, 0];
    for (let i = 0; i < tiles; i++) {
      const n = Math.min(Math.max(Math.round(sides[order[i * 2]!]! * scale) + GAP, LEAST), MOST);
      if (x + n > PATCH_SIZE) [x, y, row] = [0, y + row, 0];
      if (row === 0) row = n;
      if (y + n > PATCH_SIZE) return false;
      size[i] = n;
      at[i] = y * PATCH_SIZE + x;
      x += n;
    }
    return true;
  };
  let [low, high] = [0, 1 / point];
  if (pack(high)) return { order, size, at };
  for (let i = 0; i < 14; i++) {
    const middle = (low + high) / 2;
    if (pack(middle)) low = middle;
    else high = middle;
  }
  pack(low);
  return { order, size, at };
}

/** So many triangles still have a patch each. */
export const MOST_PATCHED = 2 * Math.floor(PATCH_SIZE / LEAST) ** 2;

/** Gives the tint at a place and a normal, which is so far on the way to the second and the third corner of a triangle. */
export interface Tinter {
  gain: number;
  tint(at: Float32Array, tint: Float32Array, triangle: number, second: number, third: number): unknown;
}
type Form = Pick<Part, "position" | "normal" | "color">;
/** The place of a triangle on the picture. */
interface Lot {
  triangle: number;
  x0: number;
  y0: number;
  /** The points along its short sides, and where its rows end. */
  long: number;
  last: number;
  side: number;
  isSecond: boolean;
}
/** Lays all triangles on the picture, and gives their corners there. */
function layOut({ position }: Form, point: number): { uv: Float32Array; lots: Lot[] } {
  const count = position.length / 9;
  const sides = new Float32Array(count);
  for (let t = 0; t < count; t++) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [t * 9 + k * 3, t * 9 + ((k + 1) % 3) * 3];
      sides[t] = Math.max(sides[t]!, Math.hypot(position[a]! - position[b]!, position[a + 1]! - position[b + 1]!, position[a + 2]! - position[b + 2]!));
    }
  }
  const { order, size, at } = tilesOf(sides, point);
  const uv = new Float32Array(count * 6);
  const lots = Array.from(order, (t, i): Lot => {
    const tile = i >> 1;
    const [n, isSecond] = [size[tile]!, i % 2 === 1];
    const [x0, y0, long] = [at[tile]! % PATCH_SIZE, Math.floor(at[tile]! / PATCH_SIZE), n - GAP];
    // The first one lies at the lower left corner of the square, and the second one turned at the other.
    for (const [corner, x, y] of [[0, 0, 0], [1, long, 0], [2, 0, long]] as const) {
      uv[t * 6 + corner * 2] = (x0 + 0.5 + (isSecond ? n - 1 - x : x)) / PATCH_SIZE;
      uv[t * 6 + corner * 2 + 1] = (y0 + 0.5 + (isSecond ? n - 1 - y : y)) / PATCH_SIZE;
    }
    // One without a partner fills the whole square.
    return { triangle: t, x0, y0, long, last: !isSecond && i === count - 1 ? n * 2 : n, side: n, isSecond };
  });
  return { uv, lots };
}
/** Goes over the points of a triangle: how far on its sides, and where on the picture. */
function eachPoint({ x0, y0, last, side: n, isSecond }: Lot, visit: (x: number, y: number, at: number) => void): void {
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < Math.min(n, last - y); x++) visit(x, y, (y0 + (isSecond ? n - 1 - y : y)) * PATCH_SIZE + x0 + (isSecond ? n - 1 - x : x));
  }
}

function fill({ position, normal, color }: Form, pattern: Tinter, lots: readonly Lot[], pixels: Uint8Array): void {
  const [spot, tint] = [new Float32Array(6), new Float32Array(3)];
  for (const lot of lots) {
    const { triangle: t, long } = lot;
    eachPoint(lot, (x, y, at) => {
      const [b, c] = [x / long, y / long];
      const a = 1 - b - c;
      for (let k = 0; k < 3; k++) {
        const from = t * 9 + k;
        spot[k] = position[from]! * a + position[from + 3]! * b + position[from + 6]! * c;
        spot[k + 3] = normal[from]! * a + normal[from + 3]! * b + normal[from + 6]! * c;
        tint[k] = Math.max(color[from]! * a + color[from + 3]! * b + color[from + 6]! * c, 0);
      }
      pattern.tint(spot, tint, t, b, c);
      for (let k = 0; k < 3; k++) pixels[at * 4 + k] = Math.min(Math.sqrt(tint[k]! / PATCH_RANGE / pattern.gain), 1) * 255 + 0.5;
    });
  }
}
const emptyPicture = () => new Uint8Array(PATCH_SIZE * PATCH_SIZE * 4);

/** The picture for a light mesh, with points of this many metres. */
export function patchesOf(form: Form, pattern: Tinter, point: number): Patches {
  const [{ uv, lots }, pixels] = [layOut(form, point), emptyPicture()];
  fill(form, pattern, lots, pixels);
  return { uv, pixels, gain: pattern.gain };
}

/** The same, but its picture stays empty until `paintLater` of drawing/tints.ts, or until somebody asks for it with `settled`. */
export function patchesFor(form: Form, pattern: Pattern, point: number): Patches {
  const [{ uv, lots }, pixels] = [layOut(form, point), emptyPicture()];
  const [faces, owners] = [new Float32Array(lots.length * 32), new Uint32Array(PATCH_SIZE * PATCH_SIZE)];
  for (const [i, lot] of lots.entries()) {
    const from = lot.triangle * 9;
    [form.position, form.normal, form.color].forEach((list, k) => faces.set(list.subarray(from, from + 9), i * 32 + k * 9));
    faces.set([lot.x0, lot.y0, lot.isSecond ? lot.side - 1 : 0, lot.long], i * 32 + 27);
    eachPoint(lot, (_x, _y, at) => void (owners[at] = i + 1));
  }
  return { uv, pixels, gain: pattern.gain, later: { pattern, pixels, faces, owners, now: () => fill(form, pattern, lots, pixels) } };
}
/** The same patches with their picture. */
export function settled(patches: Patches): Patches {
  patches.later?.now();
  delete patches.later;
  return patches;
}
