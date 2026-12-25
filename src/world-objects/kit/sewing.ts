/** Small bodies that a style lays on the finished form: the stitches of felt, and the glue tabs of paper. */
import { boxOf, type Box } from "./cartoon.ts";
import { islandsOf, shapeOf } from "./areas.ts";
import { eachFold } from "./folds.ts";
import type { Part } from "./mesh.ts";
import { HOLDS } from "./rig.ts";

type Three = [number, number, number];
export interface Sewing {
  kind: "stitches" | "tabs";
  color: string;
}
interface Laid {
  position: number[];
  normal: number[];
  /** The corner of the part whose bones it follows. */
  owner: number[];
}
/** A piece of the line where a plane cuts the surface. */
interface Cut {
  a: Three;
  b: Three;
  normal: Three;
  corner: number;
}

const pointAt = (p: ArrayLike<number>, i: number): Three => [p[i]!, p[i + 1]!, p[i + 2]!];
const minus = (a: Three, b: Three): Three => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Three, b: Three) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Three, b: Three): Three => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Three): Three => { const long = Math.hypot(...a) || 1; return [a[0] / long, a[1] / long, a[2] / long]; };
const add = (a: Three, b: Three, by: number): Three => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];

/** In parts of the object. */
const STITCH = { long: 0.024, gap: 0.017, wide: 0.0042, high: 0.0034, inset: 0.02 } as const;
const MOST_STITCHES = 1600;

/** The line where a plane cuts some triangles, as chains. */
function chains(part: Part, faces: readonly number[], along: Three, at: number, size: number): Cut[][] {
  const cuts: Cut[] = [];
  for (const face of faces) {
    const corners = [0, 3, 6].map((k) => pointAt(part.position, face + k));
    const far = corners.map((p) => dot(p, along) - at + size * 1e-7);
    const ends: Three[] = [];
    for (let k = 0; k < 3; k++) {
      const [here, there] = [far[k]!, far[(k + 1) % 3]!];
      if (here > 0 !== there > 0) ends.push(add(corners[k]!, minus(corners[(k + 1) % 3]!, corners[k]!), here / (here - there)));
    }
    if (ends.length !== 2) continue;
    cuts.push({ a: ends[0]!, b: ends[1]!, normal: unit(cross(minus(corners[1]!, corners[0]!), minus(corners[2]!, corners[0]!))), corner: face / 3 });
  }
  const nameOf = (p: Three) => p.map((x) => Math.round((x / size) * 5000)).join();
  const ends = new Map<string, number[]>();
  cuts.forEach(({ a, b }, i) => { for (const p of [a, b]) ends.set(nameOf(p), [...(ends.get(nameOf(p)) ?? []), i]); });
  const isUsed = new Uint8Array(cuts.length);
  const follow = (start: number, from: Three): Cut[] => {
    const chain: Cut[] = [];
    for (let [i, at2] = [start, from] as [number | undefined, Three]; i !== undefined; ) {
      const { a, b, normal, corner } = cuts[i]!;
      isUsed[i] = 1;
      const isTurned = nameOf(a) !== nameOf(at2);
      const one: Cut = { a: isTurned ? b : a, b: isTurned ? a : b, normal, corner };
      chain.push(one);
      at2 = one.b;
      i = ends.get(nameOf(at2))!.find((other) => isUsed[other] === 0);
    }
    return chain;
  };
  const found: Cut[][] = [];
  // Open lines from their ends, then closed ones from anywhere.
  for (const isOpen of [true, false]) cuts.forEach(({ a, b }, i) => {
    if (isUsed[i] === 1) return;
    const end = [a, b].find((p) => ends.get(nameOf(p))!.length === 1);
    if (!isOpen || end) found.push(follow(i, end ?? a));
  });
  return found;
}

/** One stitch: a ridge that lies on the surface. Its ends are open, because nobody sees into a thread. */
function stitch(out: Laid, { from, to, normal, corner }: { from: Three; to: Three; normal: Three; corner: number }, size: number): void {
  const along = unit(minus(to, from));
  const side = unit(cross(normal, along));
  const long = Math.hypot(...minus(to, from));
  const middle = [0.04, 0.96].map((t) => add(from, along, long * t)) as [Three, Three];
  const [left, right, top] = [[1, -0.3], [-1, -0.3], [0, 1]].map(([w, h]) => middle.map((p) => add(add(p, side, w! * STITCH.wide * size), normal, h! * STITCH.high * size)) as [Three, Three]) as [[Three, Three], [Three, Three], [Three, Three]];
  const push = (points: readonly [Three, Three, Three], looks: readonly [Three, Three, Three]) => {
    const isInside = dot(cross(minus(points[1], points[0]), minus(points[2], points[0])), add(add(looks[0], looks[1], 1), looks[2], 1)) < 0;
    for (const i of isInside ? [0, 2, 1] as const : [0, 1, 2] as const) {
      out.position.push(...points[i]);
      out.normal.push(...looks[i]);
      out.owner.push(corner);
    }
  };
  const [out1, out2] = [unit(add(side, normal, 0.7)), unit(add(add([0, 0, 0], side, -1), normal, 0.7))];
  push([left[0], left[1], top[1]], [out1, out1, normal]);
  push([left[0], top[1], top[0]], [out1, normal, normal]);
  push([right[1], right[0], top[0]], [out2, out2, normal]);
  push([right[1], top[0], top[1]], [out2, normal, normal]);
}

function sewAlong(out: Laid, chain: readonly Cut[], size: number): void {
  const [long, gap] = [STITCH.long * size, STITCH.gap * size];
  const whole = chain.reduce((sum, { a, b }) => sum + Math.hypot(...minus(b, a)), 0);
  const count = Math.floor((whole + gap * 0.5) / (long + gap));
  if (count < 2) return;
  const pitch = whole / count;
  let [walked, k] = [0, 0];
  const placeAt = (t: number): { p: Three; cut: Cut } => {
    for (;;) {
      const cut = chain[k]!;
      const own = Math.hypot(...minus(cut.b, cut.a));
      if (t <= walked + own || k === chain.length - 1) return { p: add(cut.a, unit(minus(cut.b, cut.a)), Math.min(t - walked, own)), cut };
      walked += own;
      k++;
    }
  };
  for (let i = 0; i < count; i++) {
    const start = placeAt((i + 0.5) * pitch - long / 2);
    const end = placeAt((i + 0.5) * pitch + long / 2);
    // Not round a corner.
    if (dot(start.cut.normal, end.cut.normal) > 0.7) stitch(out, { from: start.p, to: end.p, normal: unit(add(start.cut.normal, end.cut.normal, 1)), corner: start.cut.corner }, size);
  }
}

/** Is there a flat face at both ends of this axis? Then the seam runs round its edge, and a ball or an animal has one through its middle. */
function hasLid(p: Float32Array, faces: readonly number[], { axes, middle, half }: Box, k: 0 | 1 | 2): boolean {
  let area = 0;
  for (const face of faces) {
    const [a, b, c] = [0, 3, 6].map((i) => pointAt(p, face + i)) as [Three, Three, Three];
    const n = cross(minus(b, a), minus(c, a));
    const long = Math.hypot(...n);
    if (Math.abs(dot(n, axes[k])) > long * 0.93 && Math.abs(Math.abs(dot(a, axes[k]) - middle[k]) - half[k]) < half[k] * 0.2) area += long / 2;
  }
  const [i, j] = [0, 1, 2].filter((other) => other !== k) as [number, number];
  return area > half[i]! * half[j]! * 4 * 0.35;
}

/** How far a body fills the corners of its box, seen along an axis: 0.71 is a disc and 1 a board. */
function fills(corners: readonly number[], { axes, middle, half }: Box, k: 0 | 1 | 2): number {
  const [i, j] = [0, 1, 2].filter((other) => other !== k) as [number, number];
  let most = 0;
  for (let at = 0; at < corners.length; at += 3) {
    const p = pointAt(corners, at);
    most = Math.max(most, Math.min(Math.abs(dot(p, axes[i]!) - middle[i]!) / half[i]!, Math.abs(dot(p, axes[j]!) - middle[j]!) / half[j]!));
  }
  return most;
}
/** Round a band, along both rims when it is wide. */
function seamsOf(part: Part, faces: readonly number[], corners: readonly number[], box: Box, size: number): { along: Three; at: number }[] {
  const { axes, middle, half } = box;
  const inset = Math.min(STITCH.inset * size, half.toSorted((a, b) => b - a)[1]! * 0.4);
  const { isRing, axes: own, middle: centre, half: wide } = shapeOf(part.position, faces);
  if (isRing) {
    const at = dot(centre, own[2]);
    return wide[2] > inset * 1.6 ? [-1, 1].map((side) => ({ along: own[2], at: at + side * (wide[2] - inset * 0.8) })) : [{ along: own[2], at }];
  }
  const lids = ([0, 1, 2] as const).filter((k) => hasLid(part.position, faces, box, k));
  const isBoard = lids.some((k) => fills(corners, box, k) > 0.84);
  const cuts = ([0, 1, 2] as const).filter((k) => half[k] > inset * 2.2 && (isBoard || lids.includes(k)));
  if (cuts.length > 0) return cuts.flatMap((k) => [-1, 1].map((side) => ({ along: axes[k], at: middle[k] + side * (half[k] - inset) })));
  // The one in the middle looks to the side, so an animal has it over its back.
  const across = axes.reduce((best, axis) => (Math.abs(axis[0]) > Math.abs(best[0]) ? axis : best));
  return [{ along: across, at: middle[axes.indexOf(across)]! }];
}

function stitches(part: Part, size: number): Laid {
  const out: Laid = { position: [], normal: [], owner: [] };
  for (const faces of islandsOf(part.position, size)) {
    const corners = faces.flatMap((face) => [...part.position.subarray(face, face + 9)]);
    const box = boxOf({ corners, stride: 3 });
    const sorted = box.half.toSorted((a, b) => b - a);
    if (sorted[0]! < size * 0.05 || sorted[1]! < size * 0.022) continue;
    for (const { along, at } of seamsOf(part, faces, corners, box, size)) {
      for (const chain of chains(part, faces, along, at, size)) if (out.owner.length < MOST_STITCHES * 12) sewAlong(out, chain, size);
    }
  }
  return out;
}

/** A tab with cut corners on some long folds. It lies flat on the paper next to it. */
function tabs(part: Part, size: number): Laid {
  const out: Laid = { position: [], normal: [], owner: [] };
  const { position } = part;
  eachFold(position, (i, side) => {
    const [a, b, c] = [side, (side + 1) % 3, (side + 2) % 3].map((k) => pointAt(position, i + k * 3)) as [Three, Three, Three];
    const long = Math.hypot(...minus(b, a));
    if (long < size * 0.16 || Math.abs(Math.round((a[0] * 7 + b[1] * 13 + a[2] * 5 + b[0] * 3) / size * 40)) % 5 !== 0) return;
    const along = unit(minus(b, a));
    const normal = unit(cross(along, minus(c, a)));
    const inward = cross(normal, along);
    const height = dot(minus(c, a), inward);
    const deep = Math.min(size * 0.024, height * 0.4);
    // It must stay on its triangle, or it would hang in the air.
    const wide = Math.min(size * 0.13, long * 0.5);
    const top = dot(minus(c, a), along);
    const middle = Math.min(Math.max(top, wide * 0.55), long - wide * 0.55);
    if (deep < size * 0.01) return;
    const at = (x: number, y: number) => add(add(add(a, along, middle + x * wide), inward, y * deep), normal, size * 0.0016);
    const [p, q, r, s] = [at(-0.5, 0), at(0.5, 0), at(0.36, 1), at(-0.36, 1)];
    for (const point of [p, q, r, p, r, s]) {
      out.position.push(...point);
      out.normal.push(...normal);
      out.owner.push(i / 3);
    }
  });
  return out;
}

/** The small bodies for all solid parts together, or null. */
export function sew(parts: readonly Part[], { kind }: Sewing, size: number, material: Part["material"]): Part | null {
  const found = parts.map((part) => ({ part, laid: (kind === "stitches" ? stitches : tabs)(part, size) })).filter(({ laid }) => laid.owner.length > 0);
  const count = found.reduce((sum, { laid }) => sum + laid.owner.length, 0);
  if (count === 0) return null;
  const isHeld = found.some(({ part }) => part.bones);
  const [bones, weights] = [new Uint16Array(isHeld ? count * HOLDS : 0), new Float32Array(isHeld ? count * HOLDS : 0)];
  let at = 0;
  for (const { part, laid } of found) for (const corner of laid.owner) {
    if (part.bones && part.weights) {
      bones.set(part.bones.subarray(corner * HOLDS, (corner + 1) * HOLDS), at);
      weights.set(part.weights.subarray(corner * HOLDS, (corner + 1) * HOLDS), at);
    }
    at += HOLDS;
  }
  return {
    material, used: false, position: Float32Array.from(found.flatMap(({ laid }) => laid.position)), normal: Float32Array.from(found.flatMap(({ laid }) => laid.normal)),
    uv: new Float32Array(count * 2), color: new Float32Array(count * 3).fill(1), ...(isHeld && { bones, weights }),
  };
}
