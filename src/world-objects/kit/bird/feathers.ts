/** Feathers that are real pieces: single ones on a path, and the plumage that lies in rows on the body. */
import { clamp, mix, smooth, type Spine, type V3 } from "../animal/skin.ts";
import type { Hold } from "../rig.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { CELLS } from "./textures.ts";

export type Rgb = readonly [number, number, number];
export type FeatherKind = "flight" | "tail" | "contour" | "down";
export interface FeatherLook {
  kind: FeatherKind;
  width: number;
  /** How far the shaft lies over the edges, as a part of the width. */
  arch: number;
  tint: Tint;
  /** The colour of the root against that of the end. */
  root?: number;
  /** One tile of the drawing in metres, FEATHER_TILE for a hen. 0 for styles without cut-out drawings: they get a solid feather. */
  tile: number;
  /** How much of its light comes from above, for a feather that stands free: 0 on the body. */
  sky?: number;
  /** A long feather gets a shaft of its own. */
  shaft?: boolean;
  /** The width along the feather, against `width`. */
  taper?: (t: number) => number;
  /** One of the drawings without a pattern: a face has none. Only for a bird of prey. */
  plain?: boolean;
  /** Another colour over a part of its length, with a soft border before and after it. */
  ends?: { tint: Tint; from: number; to: number };
}
/** A narrow feather that ends in a point, for head and neck. */
export const pointed = (t: number) => 1 - 0.62 * smooth(0.35, 1, t);

/** The outline of a solid feather. */
const outline = (t: number, end: number) => (0.42 + 0.58 * smooth(0, 0.35, t)) * (t < end ? 1 : Math.sqrt(Math.max(1 - ((t - end) / (1.02 - end)) ** 2, 0.02)));

/** One feather along `path`, from its root to its end. `out` is the normal under each point: the light comes from there, bent a little round the shaft. */
export function feather(skin: Skin, path: readonly V3[], out: readonly V3[], { kind, width, arch, tint, root = 0.86, tile, shaft, sky = 0, plain, ends, taper = () => 1 }: FeatherLook, rng: Rng): void {
  const last = path.length - 1;
  const long = kind === "flight" || kind === "tail";
  const lit = (t: number): Tint => {
    const by = mix(root, 1, smooth(0, 0.6, t));
    const w = ends ? smooth(ends.from - 0.05, ends.from + 0.05, t) * smooth(ends.to + 0.05, ends.to - 0.03, t) : 0;
    const at = (i: 0 | 1 | 2) => (w > 0 ? mix(tint[i], ends!.tint[i], w) : tint[i]) * by;
    return [at(0), at(1), at(2)];
  };
  const sides = path.map((_, i) => {
    const along = path[Math.min(i + 1, last)]!.clone().sub(path[Math.max(i - 1, 0)]!).normalize();
    return along.clone().cross(out[i]!).normalize();
  });
  const point = (i: number, a: number, up: number) => path[i]!.clone().addScaledVector(sides[i]!, (a * width * taper(i / last)) / 2).addScaledVector(out[i]!, up * width);
  if (tile === 0) {
    const thick = 0.05;
    const tints = new Map<V3, Tint>();
    const rings = path.map((_, i) => {
      const t = i / last;
      const w = outline(t, long ? 0.8 : 0.5);
      const ring = [point(i, 0, -thick * 0.6), point(i, -w, -arch * w * w), point(i, 0, thick), point(i, w, -arch * w * w)];
      for (const p of ring) tints.set(p, lit(t));
      return ring;
    });
    skin.loft(rings, { crease: 50, tint: (p) => tints.get(p as V3) ?? tint });
    return;
  }
  const { flight, flights, wide, tall, columns, rows } = CELLS;
  const [left, top, w, h] = long
    ? [kind === "flight" ? 0 : flight, 0, flight, 1]
    : [flight * flights + rng.int(0, columns - 1) * wide, (kind === "down" ? rows : plain === undefined ? rng.int(0, rows - 1) : plain ? rows - 1 : rng.int(0, rows - 2)) * tall, wide, tall];
  const mirrored = long ? 1 : rng.chance(0.5) ? 1 : -1;
  // A small feather is one strip. Its light goes round it all the same.
  const steps = long || shaft ? [-1, 0, 1] : [-1, 1];
  const grid = path.map((_, i) => {
    const t = i / last;
    return steps.map((a) => ({
      at: point(i, a, -arch * a * a),
      normal: out[i]!.clone().multiplyScalar(1 - sky).setY(out[i]!.y * (1 - sky) + sky).addScaledVector(sides[i]!, a * 0.42 * (1 - sky)).normalize(),
      uv: [(left + (0.5 + 0.49 * a * mirrored) * w) * tile, (1 - top - mix(0.004, 0.996, t) * h) * tile] as const,
      tint: lit(t),
    }));
  });
  for (let i = 0; i < last; i++) {
    for (let c = 0; c + 1 < steps.length; c++) {
      const [p, q, r, s] = [grid[i]![c]!, grid[i]![c + 1]!, grid[i + 1]![c + 1]!, grid[i + 1]![c]!];
      for (const corners of [[p, q, r], [p, r, s]] as const) {
        skin.triangle([corners[0].at, corners[1].at, corners[2].at], [corners[0].uv, corners[1].uv, corners[2].uv], { normals: corners.map(({ normal }) => normal), tints: corners.map((one) => one.tint) });
      }
    }
  }
  if (!shaft) return;
  // The quill, a thin rod under the middle of the drawing where there is no hole.
  const middle = (left + 0.5 * w + (kind === "flight" ? -0.15 : -0.03) * w) * tile;
  const off = (kind === "flight" ? -0.29 : -0.06) * mirrored;
  const rod = path.slice(0, last).map((_, i) => {
    const r = 0.022 * (1 - (i / last) * 0.8);
    return [[off + r, 0], [off, r * 0.9], [off - r, 0]].map(([a, up]) => point(i, a!, up! - arch * off * off));
  });
  for (let i = 0; i + 1 < rod.length; i++) {
    const v = (k: number) => (1 - mix(0.05, 0.9, k / last)) * tile;
    for (let c = 0; c < 2; c++) {
      const [p, q, r, s] = [rod[i]![c]!, rod[i]![c + 1]!, rod[i + 1]![c + 1]!, rod[i + 1]![c]!];
      const [u0, u1] = [middle + c * 0.0004, middle + (c + 1) * 0.0004];
      const pale: Tint = [tint[0] * 1.12 + 0.03, tint[1] * 1.1 + 0.03, tint[2] * 1.06 + 0.03];
      skin.triangle([p, q, r], [[u0, v(i)], [u1, v(i)], [u1, v(i + 1)]], { tints: [pale, pale, pale] });
      skin.triangle([p, r, s], [[u0, v(i)], [u1, v(i + 1)], [u0, v(i + 1)]], { tints: [pale, pale, pale] });
    }
  }
}

/** The body as a table of points and normals, so that thousands of feathers can lie on it quickly. */
export class Hull {
  private readonly rows: { at: V3; normal: V3 }[][] = [];
  private readonly last: number;
  static readonly ROWS = 4;
  static readonly COLUMNS = 40;

  constructor(spine: Spine) {
    this.last = (spine.sections.length - 1) * Hull.ROWS;
    const points = Array.from({ length: this.last + 1 }, (_, r) => Array.from({ length: Hull.COLUMNS }, (_, c) => spine.at(r / Hull.ROWS, (c / Hull.COLUMNS) * Math.PI * 2)));
    points.forEach((row, r) =>
      this.rows.push(row.map((at, c) => {
        const along = points[Math.min(r + 1, this.last)]![c]!.clone().sub(points[Math.max(r - 1, 0)]![c]!);
        const over = row[(c + 1) % Hull.COLUMNS]!.clone().sub(row[(c + Hull.COLUMNS - 1) % Hull.COLUMNS]!);
        return { at, normal: along.cross(over).normalize() };
      }))
    );
  }

  /** A place on the skin. Before the first section it goes on straight. */
  on(key: number, angle: number): { at: V3; normal: V3 } {
    const r = clamp(key * Hull.ROWS, 0, this.last - 1e-6);
    const c = (((angle / (Math.PI * 2)) % 1) + 1) % 1 * Hull.COLUMNS;
    const [i, j] = [Math.floor(r), Math.floor(c) % Hull.COLUMNS];
    const next = (j + 1) % Hull.COLUMNS;
    const between = (what: "at" | "normal") => {
      const [a, b] = [this.rows[i]!, this.rows[i + 1]!];
      return a[j]![what].clone().lerp(a[next]![what], c - Math.floor(c)).lerp(b[j]![what].clone().lerp(b[next]![what], c - Math.floor(c)), r - i);
    };
    const [at, normal] = [between("at"), between("normal").normalize()];
    if (key < 0) at.add(this.rows[0]![j]!.at.clone().sub(this.rows[2]![j]!.at).multiplyScalar(-key * 2));
    return { at, normal };
  }

  /** The middle length around a section. */
  round(key: number): number {
    const row = this.rows[clamp(Math.round(key * Hull.ROWS), 0, this.last)]!;
    return row.reduce((sum, { at }, c) => sum + at.distanceTo(row[(c + 1) % row.length]!.at), 0);
  }
}

/** What a feather is like at a place of the body. No length means none. */
export interface Growth {
  length: number;
  width: number;
  /** How far its end stands off, as a part of the length. */
  lift: number;
  /** How far all of it lies over the skin, in metres. */
  rise?: number;
  tint: Tint;
  /** How far feathers go around the body on their way, as a part of their length: down along the sides. */
  drift?: number;
  kind?: FeatherKind;
  /** Without the pattern, and with a point. See `FeatherLook`. */
  plain?: boolean;
}
export interface Plumage {
  from: number;
  to: number;
  growth: (key: number, angle: number) => Growth;
  hold: (key: number) => Hold;
  /** How much of a feather shows: the way from row to row, and from neighbour to neighbour, in parts of its length and width. */
  shows: readonly [row: number, across: number];
  bends: number;
  tile: number;
  /** The angle at which the size of a row is read, for feathers that do not stand at the sides. */
  near?: number;
  /** How much the tone differs from feather to feather: 1 when nothing is given. */
  mottle?: number;
  /** Before this section the rows give way to an even cover: a skull is short at the throat and long at the crown. */
  even?: number;
}

/** The way of a feather over the skin, from its root to its end. */
function lay(hull: Hull, { from, angle, long, way, rise, stands, bends }: { from: number; angle: number; long: number; way: number; rise: number; stands: number; bends: number }): [path: V3[], out: V3[]] {
  const [path, out]: [V3[], V3[]] = [[], []];
  let [k, a] = [from, angle];
  for (let i = 0; i <= bends; i++) {
    const t = i / bends;
    const { at, normal } = hull.on(k, a);
    path.push(at.clone().addScaledVector(normal, rise * smooth(0, 0.4, t) + long * (-0.035 + 0.05 * t + stands * t ** 1.6)));
    out.push(normal);
    // The next point is one step further on the skin, however long a section is there.
    const probe = hull.on(k - 0.12, a).at.distanceTo(at) / 0.12;
    const over = Math.max(hull.on(k, a + 0.1).at.distanceTo(at) / 0.1, long * 0.2);
    k -= ((long / bends) * Math.cos(way)) / Math.max(probe, long * 0.6);
    a -= ((long / bends) * Math.sin(way)) / over;
  }
  return [path, out];
}

/** Feathers on the head: each strip around it counts how much skin has gone by, and sets one when there is enough. */
function growEven(skin: Skin, hull: Hull, { growth, hold, shows, tile }: Plumage, from: number, to: number, rng: Rng): void {
  const strips = 96;
  const due = Array.from({ length: strips }, () => rng.range(0, 1));
  const step = 0.04;
  for (let key = to; key > from; key -= step) {
    for (let c = 0; c < strips; c++) {
      const angle = ((c + 0.5) / strips) * Math.PI * 2;
      const { at } = hull.on(key, angle);
      const area = at.distanceTo(hull.on(key - step, angle).at) * at.distanceTo(hull.on(key, angle + (Math.PI * 2) / strips).at);
      const own = growth(key, angle);
      if (own.length <= 0) {
        // Behind an eye the first feathers come at once.
        due[c] = Math.min(due[c]! + 0.4, 1);
        continue;
      }
      due[c]! += area / (own.length * shows[0] * own.width * shows[1]);
      if (due[c]! < 1) continue;
      due[c]! -= 1;
      // What is over goes to the neighbour, so two never come side by side.
      const next = (c + 1) % strips;
      const half = due[next]! * 0.5;
      due[next]! -= half;
      due[(c + strips - 1) % strips]! += half * 0.5;
      const { length, width, lift, rise = 0, tint, drift = 0, plain } = own;
      const long = length * rng.range(0.88, 1.12);
      const [path, out] = lay(hull, { from: key, angle: angle + rng.range(-0.5, 0.5) * ((Math.PI * 2) / strips), long, way: rng.range(-0.12, 0.12) + drift * Math.sin(angle), rise, stands: lift * rng.range(0.7, 1.3), bends: key < 12.4 ? 3 : 2 });
      const shade = rng.range(0.93, 1.05);
      const follow = hold(key);
      skin.follow = () => follow;
      feather(skin, path, out, { kind: "contour", width: width * rng.range(0.92, 1.08), arch: 0.07, tint: [tint[0] * shade, tint[1] * shade, tint[2] * shade], tile, ...(plain !== undefined && { plain, taper: pointed }) }, rng);
    }
  }
}

/** Rows of feathers from the head to the tail. Each row lies with its ends on the row behind it, and its feathers sit in the gaps of that one. */
export function growPlumage(skin: Skin, hull: Hull, plumage: Plumage, rng: Rng): void {
  const { from, growth, hold, shows, bends, tile, even } = plumage;
  if (even !== undefined) growEven(skin, hull, plumage, even, plumage.to, rng.fork("even"));
  let isEven = false;
  for (let key = even ?? plumage.to; key > from; ) {
    const step = 0.2;
    const metres = Math.max(hull.on(key, 1.6).at.distanceTo(hull.on(Math.max(key - step, 0), 1.6).at) + hull.on(key, 0.2).at.distanceTo(hull.on(Math.max(key - step, 0), 0.2).at), 1e-4) / (2 * step);
    const middle = growth(key, plumage.near ?? 1.7);
    if (middle.length <= 0) {
      key -= 0.1;
      continue;
    }
    const count = Math.max(Math.ceil(hull.round(key) / (middle.width * shows[1])), 5);
    for (let c = 0; c < count; c++) {
      const angle = ((c + (isEven ? 0.5 : 0) + rng.range(-0.24, 0.24)) / count) * Math.PI * 2;
      const own = Math.max(key + rng.range(-0.22, 0.22) * ((middle.length * shows[0]) / metres), 0);
      const { length, width, lift, rise = 0, tint, drift = 0, kind = "contour", plain } = growth(own, angle);
      if (length <= 0) continue;
      const long = length * rng.range(0.8, 1.18);
      const way = rng.range(-0.14, 0.14) + drift * Math.sin(angle);
      const [path, out] = lay(hull, { from: own, angle, long, way, rise, stands: lift * rng.range(0.7, 1.4), bends });
      // Single feathers on a drawn coat keep to its tone.
      const shade = mix(0.98, rng.range(0.86, 1.1), plumage.mottle ?? 1);
      const follow = hold(own);
      skin.follow = () => follow;
      feather(skin, path, out, { kind, width: width * rng.range(0.9, 1.12), arch: 0.07, tint: [tint[0] * shade, tint[1] * shade, tint[2] * shade], tile, ...(plain !== undefined && { plain, ...(plain && { taper: pointed }) }) }, rng);
    }
    isEven = !isEven;
    key -= (middle.length * shows[0]) / metres;
  }
}
