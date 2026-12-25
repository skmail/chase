/**
 * The form of a cartoon, for any object: thin things get thick, edges get round, uprights get heavy feet, and the whole gets a waist and a slight bend.
 * It works on finished triangles, so no generator has to know it. The outer measures stay, and what lies flat keeps its top, so a seat or a table has its height.
 */
import { shapeOf } from "./areas.ts";
import type { Part } from "./mesh.ts";
import type { Style } from "./styles.ts";

type Point = [number, number, number];
/** All numbers of one corner behind each other: position, normal, and the rest. */
type Corners = number[];
export interface Piece {
  corners: Corners;
  stride: number;
}
/** A box around a body, turned as its largest faces are. */
export interface Box {
  axes: [Point, Point, Point];
  middle: Point;
  half: Point;
}

const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Point): Point => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};
const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};
const pointAt = (list: ArrayLike<number>, i: number): Point => [list[i]!, list[i + 1]!, list[i + 2]!];

const MORE = [["uv", 2], ["color", 3], ["run", 4], ["place", 4]] as const;
function toCorners(part: Part): Piece {
  const more = MORE.filter(([name]) => part[name]);
  const stride = 6 + more.reduce((sum, [, size]) => sum + size, 0);
  const corners: Corners = [];
  for (let i = 0; i < part.position.length / 3; i++) {
    for (const list of [part.position, part.normal]) for (let c = 0; c < 3; c++) corners.push(list[i * 3 + c]!);
    for (const [name, size] of more) for (let c = 0; c < size; c++) corners.push(part[name]![i * size + c]!);
  }
  return { corners, stride };
}
function toPart(part: Part, { corners, stride }: Piece): Part {
  const count = corners.length / stride;
  const pick = (from: number, size: number) => {
    const out = new Float32Array(count * size);
    for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) out[i * size + k] = corners[i * stride + from + k]!;
    return out;
  };
  let from = 6;
  const more: Partial<Record<(typeof MORE)[number][0], Float32Array>> = {};
  for (const [name, size] of MORE) {
    if (!part[name]) continue;
    more[name] = pick(from, size);
    from += size;
  }
  return { ...part, position: pick(0, 3), normal: pick(3, 3), ...more };
}

/**
 * Cuts the edges that cross a plane and reach farther than `least` across it. Shorter ones bend well enough. Two triangles with a common edge
 * say the same about it and get the same new corner, so nothing tears.
 */
function cut({ corners, stride }: Piece, along: Point, at: number, least: number): Piece {
  const [ax, ay, az] = along;
  const farOf = (i: number) => corners[i]! * ax + corners[i + 1]! * ay + corners[i + 2]! * az - at;
  const isCut = (one: number, other: number) => one * other < 0 && Math.min(Math.abs(one), Math.abs(other)) > 1e-5 && Math.abs(one - other) > least;
  const end = corners.length;
  const between = (a: number, b: number, t: number): Corners => {
    const made: Corners = [];
    for (let n = 0; n < stride; n++) made.push(corners[a + n]! + (corners[b + n]! - corners[a + n]!) * t);
    return made;
  };
  for (let i = 0; i < end; i += stride * 3) {
    const far = [farOf(i), farOf(i + stride), farOf(i + stride * 2)];
    const cuts = [0, 1, 2].filter((k) => isCut(far[k]!, far[(k + 1) % 3]!));
    if (cuts.length === 0) continue;
    // Turned so that the first edge is cut, and the last one too when there are two.
    const first = cuts.length === 2 && cuts[0] === 0 && cuts[1] === 1 ? 1 : cuts.length === 2 && cuts[0] === 1 ? 2 : cuts[0]!;
    const [ka, kb, kc] = [first, (first + 1) % 3, (first + 2) % 3];
    const [a, b, c] = [ka, kb, kc].map((k) => i + k * stride) as Point;
    const ab = between(a, b, far[ka]! / (far[ka]! - far[kb]!));
    const [tip, second, third] = [a, b, c].map((from) => corners.slice(from, from + stride)) as [Corners, Corners, Corners];
    const put = (list: readonly Corners[], from: number | null) => list.forEach((corner, k) => {
      if (from === null) for (const x of corner) corners.push(x);
      else for (let n = 0; n < stride; n++) corners[from + k * stride + n] = corner[n]!;
    });
    if (cuts.length === 1) {
      put([tip, ab, third], i);
      put([ab, second, third], null);
      continue;
    }
    const ac = between(a, c, far[ka]! / (far[ka]! - far[kc]!));
    put([tip, ab, ac], i);
    put([ab, second, third, ab, third, ac], null);
  }
  return { corners, stride };
}

/** The triangles that hang together, as one piece each. */
function bodiesOf({ corners, stride }: Piece): Piece[] {
  const parents: number[] = [];
  const rootOf = (i: number): number => {
    let root = i;
    while (parents[root] !== root) root = parents[root]!;
    for (let at = i; at !== root; ) [parents[at], at] = [root, parents[at]!];
    return root;
  };
  const known = new Map<string, number>();
  const step = stride * 3;
  for (let i = 0, face = 0; i < corners.length; i += step, face++) {
    parents.push(face);
    for (const place of [i, i + stride, i + stride * 2]) {
      const key = pointAt(corners, place).map((x) => Math.round(x * 5000)).join();
      const other = known.get(key);
      if (other === undefined) known.set(key, face);
      else parents[rootOf(face)] = rootOf(other);
    }
  }
  const bodies = new Map<number, Corners>();
  for (let face = 0; face < parents.length; face++) {
    const root = rootOf(face);
    const body = bodies.get(root) ?? [];
    bodies.set(root, body);
    for (let c = 0; c < step; c++) body.push(corners[face * step + c]!);
  }
  return [...bodies.values()].map((body) => ({ corners: body, stride }));
}

export function boxOf({ corners, stride }: Piece): Box {
  const faces: { normal: Point; area: number }[] = [];
  for (let i = 0; i < corners.length; i += stride * 3) {
    const [a, b, c] = [pointAt(corners, i), pointAt(corners, i + stride), pointAt(corners, i + stride * 2)];
    const over = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
    faces.push({ normal: unit(over), area: Math.hypot(...over) });
  }
  // The direction to which the most area looks. Upright and level win when it is close.
  const best = (allowed: (n: Point) => boolean): Point | null => {
    const sums = new Map<string, { normal: Point; area: number }>();
    for (const { normal, area } of faces) {
      if (!allowed(normal)) continue;
      const side = normal.find((x) => Math.abs(x) > 0.05)! < 0 ? -1 : 1;
      const key = normal.map((x) => Math.round(x * side * 8)).join();
      const sum = sums.get(key) ?? { normal: normal.map((x) => x * side) as Point, area: 0 };
      sum.area += area;
      sums.set(key, sum);
    }
    return [...sums.values()].reduce<{ normal: Point; area: number } | null>((most, one) => (!most || one.area > most.area * 1.001 ? one : most), null)?.normal ?? null;
  };
  const first = best(() => true) ?? [0, 1, 0];
  const found = best((n) => Math.abs(dot(n, first)) < 0.1) ?? cross(first, Math.abs(first[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
  const third = unit(cross(first, found));
  const axes: Box["axes"] = [first, unit(cross(third, first)), third];
  const [low, high]: [Point, Point] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 0; i < corners.length; i += stride) axes.forEach((axis, k) => {
    const far = dot(pointAt(corners, i), axis);
    low[k] = Math.min(low[k]!, far);
    high[k] = Math.max(high[k]!, far);
  });
  return { axes, middle: low.map((x, k) => (x + high[k]!) / 2) as Point, half: low.map((x, k) => (high[k]! - x) / 2) as Point };
}

type Form = Required<Pick<Style, "form" | "round" | "head">>;

/** New corners where the round edges begin. Nobody counts the steps on the edge of a thin board, so it gets one, and a thick body gets three. */
function cutEdges(piece: Piece, { axes, middle, half }: Box, grow: Point, round: number, size: number): Piece {
  const thin = Math.min(...half);
  const insets = thin < size * 0.03 ? [0.7] : round > size * 0.03 ? [1, 0.55, 0.2] : [1, 0.42];
  let out: Piece = { corners: piece.corners.slice(), stride: piece.stride };
  axes.forEach((axis, k) => {
    for (const inset of insets) for (const side of [-1, 1]) out = cut(out, axis, middle[k]! + (side * (half[k]! - round * inset)) / grow[k]!, round * 0.45);
  });
  return out;
}

/** Makes one body thick, round and heavy at its foot. */
function swell(piece: Piece, size: number, { form: amount, round: most }: Form): Piece {
  const { axes, middle, half } = boxOf(piece);
  const long = Math.max(...half);
  const thin = Math.min(...half);
  // A sheet without a back, and a crumb.
  if (thin < size * 0.0004 || long < size * 0.004) return piece;
  const isSmall = long < size * 0.035;
  const grow = half.map((h) => (h === long && !isSmall ? 1 : 1 + 0.6 * amount * smooth(size * 0.09, size * 0.02, h))) as Point;
  const wide = half.map((h, k) => h * grow[k]!) as Point;
  const round = Math.min(Math.min(...wide) * 0.8, size * most);
  const cutPiece = cutEdges(piece, { axes, middle, half: wide }, grow, round, size);
  const main = half.indexOf(long);
  const isPole = !isSmall && half.every((h, k) => k === main || h < long * 0.3);
  const down = axes[main]![1] < 0 ? 1 : -1;
  const { corners, stride } = cutPiece;
  for (let i = 0; i < corners.length; i += stride) {
    const [point, normal] = [pointAt(corners, i), pointAt(corners, i + 3)];
    const own = axes.map((axis, k) => (dot(point, axis) - middle[k]!) * grow[k]!) as Point;
    const core = own.map((x, k) => Math.min(Math.max(x, round - wide[k]!), wide[k]! - round)) as Point;
    const away = own.map((x, k) => x - core[k]!) as Point;
    const far = Math.hypot(...away);
    let turned = axes.map((axis, k) => dot(normal, axis) / grow[k]!) as Point;
    if (far > round) {
      for (let k = 0; k < 3; k++) own[k] = core[k]! + (away[k]! / far) * round;
      turned = away;
    } else if (far > round * 0.999 && away.filter((x) => x !== 0).length === 1 && dot(unit(turned), unit(away)) > 0.5) turned = away;
    if (isPole) {
      const foot = (own[main]! / long) * down;
      const fat = 1 + amount * (0.24 * smooth(0, 1, foot) + 0.1 * smooth(0, -1, foot) - 0.06);
      for (let k = 0; k < 3; k++) if (k !== main) own[k] = own[k]! * fat;
    }
    const to: Point = [0, 0, 0];
    const look: Point = [0, 0, 0];
    axes.forEach((axis, k) => {
      // What lies flat grows down only, so that its top stays.
      const sink = Math.abs(axis[1]) > 0.9 && k !== main ? -(wide[k]! - half[k]!) * Math.sign(axis[1]) : 0;
      for (let c = 0; c < 3; c++) {
        to[c] = to[c]! + axis[c]! * (own[k]! + middle[k]! + sink);
        look[c] = look[c]! + axis[c]! * turned[k]!;
      }
    });
    [...to, ...unit(look)].forEach((x, c) => (corners[i + c] = x));
  }
  return cutPiece;
}

/** The two far corners of all pieces. */
function reachOf(pieces: readonly Piece[]): [Point, Point] {
  const [low, high]: [Point, Point] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (const { corners, stride } of pieces) for (let i = 0; i < corners.length; i += stride) for (let c = 0; c < 3; c++) {
    low[c] = Math.min(low[c]!, corners[i + c]!);
    high[c] = Math.max(high[c]!, corners[i + c]!);
  }
  return [low, high];
}

const LEVELS = 9;
/** A waist and a slight bend for the whole object. Everything that touches stays together, because all follow one field. */
function sway({ corners, stride }: Piece, [low, high]: [Point, Point], { form: amount, head }: Form, belly: number): void {
  const tall = high[1] - low[1];
  // Tall things get the whole waist, wide and low ones nearly none.
  const slim = Math.min(tall / Math.max(high[0] - low[0], high[2] - low[2]), 1.2) ** 1.5;
  const top = head * Math.min(slim, 1) ** 0.5;
  const [x0, z0] = [(low[0] + high[0]) / 2, (low[2] + high[2]) / 2];
  for (let i = 0; i < corners.length; i += stride) {
    const t = (corners[i + 1]! - low[1]) / tall;
    const waist = 1 - belly * amount * 0.1 * slim * Math.sin(Math.PI * Math.min(t / 0.8, 1)) ** 2;
    const lean = amount ** 2 * 0.026 * slim * tall * Math.sin(t * Math.PI * 1.5);
    // The upper half is the head: wide and tall over small feet.
    const wide = waist * (1 + top * (0.42 * smooth(0.3, 0.8, t) - 0.16 * smooth(0.45, 0, t)));
    corners[i] = x0 + (corners[i]! - x0) * wide + lean;
    corners[i + 1] = corners[i + 1]! - top * 0.5 * t * (1 - t) * tall;
    corners[i + 2] = z0 + (corners[i + 2]! - z0) * wide;
  }
}

/** 1 for a form with straight sides, which gets a waist, and -1 for a belly, which gets more of it. */
function bellyOf(pieces: readonly Piece[], [low, high]: [Point, Point]): number {
  const reach = [0, 0, 0];
  const [x0, z0, tall] = [(low[0] + high[0]) / 2, (low[2] + high[2]) / 2, high[1] - low[1]];
  for (const { corners, stride } of pieces) for (let i = 0; i < corners.length; i += stride) {
    const at = Math.min(Math.floor(((corners[i + 1]! - low[1]) / tall) * 5), 4);
    const band = at === 0 ? 0 : at === 4 ? 2 : at === 2 ? 1 : -1;
    if (band >= 0) reach[band] = Math.max(reach[band]!, Math.hypot(corners[i]! - x0, corners[i + 2]! - z0));
  }
  return reach[1]! > Math.max(reach[0]!, reach[2]!) * 1.04 ? -1.2 : 1;
}

/** A band around something: its axis and where it is. */
interface Ring {
  axis: Point;
  middle: Point;
  half: number;
  inner: number;
  outer: number;
}
function ringOf({ corners, stride }: Piece): Ring | null {
  const count = corners.length / stride;
  if (count < 72) return null;
  const position = Float32Array.from({ length: count * 3 }, (_, i) => corners[Math.floor(i / 3) * stride + (i % 3)]!);
  const { isRing, axes, middle, half } = shapeOf(position, Array.from({ length: count / 3 }, (_, i) => i * 9));
  if (!isRing || half[2] > half[0] * 0.4) return null;
  let [inner, outer] = [Infinity, 0];
  for (let i = 0; i < position.length; i += 3) {
    const [, far] = awayFrom(pointAt(position, i), axes[2], middle);
    [inner, outer] = [Math.min(inner, far), Math.max(outer, far)];
  }
  return { axis: axes[2], middle, half: half[2], inner, outer };
}
/** The way out from the axis, and how far. */
function awayFrom(point: Point, axis: Point, middle: Point): [Point, number] {
  const out: Point = [point[0] - middle[0], point[1] - middle[1], point[2] - middle[2]];
  const along = dot(out, axis);
  for (let k = 0; k < 3; k++) out[k] = out[k]! - axis[k]! * along;
  return [out, Math.hypot(...out)];
}
const SECTORS = 16;
/** How far out the other bodies reach where the ring lies. 0 when nothing is there. */
function heldBy({ axis, middle, outer }: Ring, others: readonly Piece[]): number {
  const reach = new Float32Array(SECTORS);
  const first = unit(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const second = cross(axis, first);
  const level = dot(middle, axis);
  for (const { corners, stride } of others) for (let i = 0; i < corners.length; i += stride * 3) for (let k = 0; k < 3; k++) {
    const [a, b] = [pointAt(corners, i + k * stride), pointAt(corners, i + ((k + 1) % 3) * stride)];
    const [ta, tb] = [dot(a, axis) - level, dot(b, axis) - level];
    if (ta > 0 === tb > 0) continue;
    const t = ta / (ta - tb);
    const [out, far] = awayFrom([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], axis, middle);
    if (far > outer * 1.15) continue;
    const sector = Math.floor(((Math.atan2(dot(out, second), dot(out, first)) / Math.PI / 2 + 1) % 1) * SECTORS);
    reach[sector] = Math.max(reach[sector]!, far);
  }
  return reach.toSorted()[SECTORS >> 1]!;
}
/** What was tight around something before stays tight around its new form. */
function tighten(bodies: readonly { before: Piece; now: Piece }[]): void {
  const rings = bodies.map(({ before }) => ringOf(before));
  if (rings.filter(Boolean).length > MOST_RINGS) return;
  const solid = bodies.filter((_, i) => !rings[i]);
  for (const [i, before] of rings.entries()) {
    if (!before) continue;
    const held = heldBy(before, solid.map((one) => one.before));
    const share = before.inner / held;
    if (held === 0 || share < 0.9 || share > 1.08) continue;
    const { corners, stride } = bodies[i]!.now;
    const now = ringOf(bodies[i]!.now);
    const holds = now && heldBy({ ...now, outer: now.outer * 1.2 }, solid.map((one) => one.now));
    if (!now || !holds) continue;
    const by = Math.min(Math.max((holds * Math.min(share, 1)) / now.inner, 0.6), 1.5);
    for (let at = 0; at < corners.length; at += stride) {
      const [out] = awayFrom(pointAt(corners, at), now.axis, now.middle);
      for (let k = 0; k < 3; k++) corners[at + k] = corners[at + k]! + out[k]! * (by - 1);
    }
  }
}
const MOST_RINGS = 40;

/** Brings the pieces back to the measures from before. */
function fit(pieces: readonly Piece[], [low, high]: [Point, Point]): void {
  const [from, to] = reachOf(pieces);
  for (const { corners, stride } of pieces) for (let i = 0; i < corners.length; i += stride) for (let c = 0; c < 3; c++) {
    corners[i + c] = low[c]! + ((corners[i + c]! - from[c]!) * (high[c]! - low[c]!)) / (to[c]! - from[c]! || 1);
  }
}

/** A small stout figure of something long: a house becomes nearly as tall as wide, and a sword is short. */
function shorten(pieces: readonly Piece[]): void {
  const [low, high] = reachOf(pieces);
  const wide = [0, 1, 2].map((k) => high[k]! - low[k]!) as Point;
  for (const k of [0, 2] as const) {
    const others = Math.max(...wide.filter((_, other) => other !== k));
    const by = Math.max(Math.min((others * 1.15) / wide[k], 1), 0.6);
    if (by === 1) continue;
    const middle = (low[k] + high[k]) / 2;
    for (const { corners, stride } of pieces) for (let i = 0; i < corners.length; i += stride) {
      corners[i + k] = middle + (corners[i + k]! - middle) * by;
      const look = pointAt(corners, i + 3);
      look[k] /= by;
      unit(look).forEach((x, c) => (corners[i + 3 + c] = x));
    }
  }
}

/** `form` from 0 to 1. `isBody` says of which parts the form changes: not leaves, hair and other flat cards. */
export function toCartoon(parts: readonly Part[], { form, round = 0.035 * form, head = 0 }: Pick<Style, "form" | "round" | "head">, isBody: (part: Part) => boolean = () => true): Part[] {
  if ((form === 0 && head === 0) || parts.length === 0) return [...parts];
  const how: Form = { form, round, head };
  const pieces = parts.map(toCorners);
  if (head > 0.6) shorten(pieces);
  const reach = reachOf(pieces);
  const size = Math.max(...reach[1].map((x, c) => x - reach[0][c]!));
  const belly = bellyOf(pieces, reach);
  const bend = (piece: Piece): Piece => {
    let whole: Piece = { corners: piece.corners.slice(), stride: piece.stride };
    for (let k = 1; k < LEVELS; k++) whole = cut(whole, [0, 1, 0], reach[0][1] + ((reach[1][1] - reach[0][1]) * k) / LEVELS, (reach[1][1] - reach[0][1]) / LEVELS);
    sway(whole, reach, how, belly);
    return whole;
  };
  const made = pieces.map((piece, i) => (isBody(parts[i]!) ? bodiesOf(piece) : [piece]).map((before) => ({ before, now: bend(isBody(parts[i]!) ? swell(before, size, how) : before) })));
  tighten(made.flatMap((bodies, i) => (isBody(parts[i]!) ? bodies : [])));
  const whole = made.map((bodies, i): Piece => ({ corners: bodies.flatMap(({ now }) => now.corners), stride: pieces[i]!.stride }));
  fit(whole, reach);
  return whole.map((piece, i) => toPart(parts[i]!, piece));
}
