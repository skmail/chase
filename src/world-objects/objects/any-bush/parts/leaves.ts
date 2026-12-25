import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { clamp, lerp, smooth, type Form, type V } from "./form.ts";
import type { Branch } from "./grow.ts";

const UP = new MATHS.Vector3(0, 1, 0);

/** Half the width of a leaf at a part of its length, 1 at the widest place. The drawings use the same outline. */
export function leafHalf(along: number, tip: number): number {
  const t = clamp(along);
  return Math.sin(Math.PI * t ** lerp(1.2, 0.72, tip)) ** lerp(0.55, 1.05, tip);
}

/** Colour of the foliage at a place: light outside, dark inside, and the season. */
export interface Tone {
  at(p: V, normal: V, rng: Rng | null): Tint;
  /** 0 is healthy, 1 is dead. */
  deadAt(p: V): number;
}
export interface ToneOptions {
  foliage: string;
  season: number;
  /** How far single leaves differ. */
  spread: number;
  dead: number;
  /** Direction of the dead part. */
  side: V;
  wear: number;
}

const LATE = ["#a8842c", "#a8602a", "#8c3f28", "#84663a", "#96913a"].map((c) => new MATHS.Color(c));
const FRESH = new MATHS.Color("#8fa646");
const DRY = new MATHS.Color("#7a5f3e");

export function createTone(form: Form, o: ToneOptions): Tone {
  const base = new MATHS.Color(o.foliage);
  const calm = LATE.reduce((sum, c) => sum.add(c), new MATHS.Color(0, 0, 0)).multiplyScalar(1 / LATE.length);
  const colour = new MATHS.Color();
  const deadAt = (p: V) => {
    if (o.dead < 0.01) return 0;
    const from = p.clone().sub(form.centre).divide(form.half);
    return smooth((from.dot(o.side) - lerp(1.15, -0.9, o.dead)) * 2.2 + Math.sin(p.x * 9) * Math.sin(p.y * 8 + p.z * 7) * 0.3);
  };
  const at = (p: V, normal: V, rng: Rng | null): Tint => {
    const depth = smooth((form.depthAt(p) - 0.58) / 0.44);
    const light = lerp(0.48, 1.24, depth) * (0.92 + 0.16 * normal.y) * (rng ? rng.range(1 - 0.22 * o.spread, 1 + 0.22 * o.spread) : 1);
    const patch = 0.5 + 0.5 * Math.sin(p.x * 5.1 / form.half.x + 1) * Math.cos(p.z * 4.3 / form.half.z + p.y * 3);
    const turned = clamp((o.season - 0.42) / 0.5) * 1.35 + (patch - 0.5) * 0.7 * clamp((o.season - 0.4) * 4) + (rng ? rng.range(-0.3, 0.3) * o.spread : 0) * clamp((o.season - 0.4) * 5);
    const young = clamp((0.36 - o.season) / 0.36) * lerp(0.25, 0.85, rng ? rng.range(0, 1) : 0.4) + (rng && rng.chance(0.1 * o.spread) ? 0.4 : 0);
    colour.copy(base).lerp(FRESH, clamp(young) * 0.7).lerp(rng ? rng.pick(LATE) : calm, clamp(turned));
    const brown = clamp(deadAt(p) * 1.1 + (rng && rng.chance(o.wear * 0.05) ? 0.7 : 0));
    colour.lerp(DRY, brown);
    const warm = rng ? rng.range(-0.07, 0.09) * o.spread : 0;
    const part = (to: number, own: number, shift: number) => clamp((to / Math.max(own, 0.015)) * light * (1 + shift), 0, 8);
    return [part(colour.r, base.r, warm * 1.3), part(colour.g, base.g, 0), part(colour.b, base.b, -warm)];
  };
  return { at, deadAt };
}

export interface LeafShape { length: number; width: number; tip: number; triangles: number }

/** Remembers where leaves are. Among thousands of leaves some lie on each other in one plane, and those would flicker. */
class Crowd {
  private readonly cells = new Map<string, MATHS.Triangle[]>();
  private readonly size: number;
  private readonly gap: number;

  constructor(size: number, gap: number) {
    [this.size, this.gap] = [size, gap];
  }

  private cell(p: V, x = 0, y = 0, z = 0): string {
    return `${Math.floor(p.x / this.size) + x},${Math.floor(p.y / this.size) + y},${Math.floor(p.z / this.size) + z}`;
  }

  /** True when no other leaf lies in the plane of this one. Then the leaf takes its place. */
  takes(leaf: readonly MATHS.Triangle[]): boolean {
    const plane = new MATHS.Plane();
    const middles = leaf.map((triangle) => triangle.getMidpoint(new MATHS.Vector3()));
    const isFree = leaf.every((triangle, i) => {
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
        for (const other of this.cells.get(this.cell(middles[i]!, x, y, z)) ?? []) {
          other.getPlane(plane);
          if ([triangle.a, triangle.b, triangle.c].every((corner) => Math.abs(plane.distanceToPoint(corner)) < this.gap)) return false;
        }
      }
      return true;
    });
    if (isFree) leaf.forEach((triangle, i) => {
      const key = this.cell(middles[i]!);
      this.cells.set(key, [...(this.cells.get(key) ?? []), triangle]);
    });
    return isFree;
  }
}

interface Sprout { base: V; way: V; face: V; round: V; size: number; bow: number; tint: Tint }

/** One leaf, folded along its middle. Its lit side always looks out of the bush; a leaf turned over shows its paler side. */
function addLeaf(skin: Skin, crowd: Crowd, shape: LeafShape, { base, way, face, round, size, bow, tint }: Sprout): void {
  const length = shape.length * size;
  // A leaf near the ground lies on it.
  if (base.y + way.y * length < 0) way.setY(Math.max(-base.y / length, -0.9) + 0.03).normalize();
  const across = way.clone().cross(face).normalize();
  const up = across.clone().cross(way).normalize();
  const half = (shape.width * length) / 2;
  const turned = up.dot(round) + up.y * 0.4 < 0;
  const at = (x: number, along: number, lift: number) => base.clone().addScaledVector(across, x).addScaledVector(way, along * length).addScaledVector(up, lift * length);
  const foot = at(0, -0.16, 0);
  const tip = at(0, 1, -bow);
  const rows = shape.triangles >= 8 ? [0.2, 0.4, 0.65, 0.87] : shape.triangles >= 6 ? [0.22, 0.52, 0.82] : shape.triangles >= 4 ? [0.27, 0.68] : [0.45];
  const pale = turned ? 1.3 : 1;
  const hue: Tint = turned ? [tint[0] * pale, tint[1] * pale * 0.97, tint[2] * pale * 1.25] : tint;
  const dark: Tint = [hue[0] * 0.8, hue[1] * 0.8, hue[2] * 0.8];
  const outward = turned ? up.clone().negate() : up;
  // A leaf that is seen from its edge takes its own light, or it would be dark from one side.
  const soft = 0.12 + 0.5 * clamp(outward.dot(round));
  const middle = outward.clone().lerp(round, soft).normalize();
  const faces: { corners: [V, V, V]; add(): void }[] = [];
  for (const hand of [1, -1]) {
    const edge = rows.map((along) => ({ p: at(hand * half * leafHalf(along, shape.tip), along, shape.width * 0.13 * leafHalf(along, shape.tip) - bow * along * along), u: hand * half * leafHalf(along, shape.tip), v: along * length }));
    const lean = across.clone().multiplyScalar(-hand * (turned ? -0.42 : 0.42)).add(outward).lerp(round, soft);
    if (lean.lengthSq() < 0.01) lean.copy(round);
    lean.normalize();
    const fan = [...edge, { p: tip, u: 0, v: length }];
    for (let i = 0; i + 1 < fan.length; i++) {
      const [a, b] = [fan[i]!, fan[i + 1]!];
      const flip = hand > 0 === turned;
      const [first, second] = flip ? [b, a] : [a, b];
      const corners: [V, V, V] = [foot, first.p, second.p];
      faces.push({ corners, add: () => skin.triangle(corners, [[0, -0.16 * length], [first.u, first.v], [second.u, second.v]], { normals: [middle, lean, first.u === 0 || second.u === 0 ? middle : lean], tints: [dark, hue, hue] }) });
    }
  }
  if (crowd.takes(faces.map(({ corners }) => new MATHS.Triangle(...corners)))) for (const face of faces) face.add();
}

export interface LeafOptions {
  shape: LeafShape;
  /** 0 to 1: how many are left. */
  cover: number;
  /** Triangles that all leaves together may use. */
  budget: number;
  clip: number;
  ends: number;
  droop: number;
  /** Metres from the outline to the dark core, or null without one. */
  gap: number | null;
  /** Bounds of the core. Every leaf over it starts inside them. */
  box: MATHS.Box3 | null;
  fine: boolean;
}

/** Leaves on the twigs and shoots, then over the core until the outline is closed. */
export function addLeaves(form: Form, branches: readonly Branch[], o: LeafOptions, tone: Tone, rng: Rng, skin: Skin): void {
  if (o.cover < 0.02) return;
  const crowd = new Crowd(o.shape.length, Math.max(form.half.x, form.half.y, form.half.z, 1) * 0.0008);
  const carriers = branches.filter(({ twig }) => twig);
  const single = o.shape.length ** 2 * o.shape.width * 0.62;
  const wanted = (form.area * o.cover * (o.gap === null ? 1.5 : 1.9)) / single;
  const most = o.budget / 2;
  let triangles = clamp(Math.floor(o.budget / wanted / 2) * 2, o.fine ? 4 : 2, 8);
  // Broad leaves show their outline. Narrow and small ones do not need as many corners.
  if (o.fine) triangles = Math.max(triangles, o.shape.length > 0.05 ? (o.shape.width > 0.38 ? 8 : 6) : 4);
  // Over a core every second leaf is a simple one deep inside.
  const mean = o.gap !== null && triangles > 4 ? (triangles + 4) / 2 : triangles;
  const count = Math.min(Math.round(wanted), Math.floor(o.budget / mean), Math.floor(most));
  const grow = clamp(Math.sqrt(wanted / count), 1, o.fine ? 1.2 + o.clip * 0.25 : 5);
  const shape = { ...o.shape, length: o.shape.length * grow, triangles };
  const lengths = carriers.map(({ path, level }) => path.reduce((sum, p, i) => sum + (i ? p.distanceTo(path[i - 1]!) : 0), 0) * (level === 9 ? 1.6 : 1));
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  const onTwigs = o.gap === null ? count : Math.min(count * clamp(lerp(0.5, 0.2, o.clip) + (o.gap / o.shape.length - 1.2) * 0.12, 0, 0.8), (total / shape.length) * 3.2);
  carriers.forEach((branch, i) => {
    const own = rng.fork(`twig ${i}`);
    const { path, level } = branch;
    const n = Math.max(Math.round((onTwigs * lengths[i]!) / total + own.range(-0.3, 0.3)), level === 9 ? (o.fine ? clamp(Math.round((lengths[i]! / shape.length) * 1.1), 5, 11) : 3) : 1);
    const first = level === 9 ? 0.4 : 0.25;
    let turn = own.range(0, 6.3);
    for (let k = 0; k < n; k++) {
      const share = n === 1 ? 1 : k / (n - 1);
      const t = lerp(first, 1, share ** 0.75) * (path.length - 1);
      const low = Math.min(Math.floor(t), path.length - 2);
      const base = path[low]!.clone().lerp(path[low + 1]!, t - low);
      if (base.y < 0.005) continue;
      const along = path[low + 1]!.clone().sub(path[low]!).normalize();
      const round = form.normalAt(base).lerp(UP, 0.25).normalize();
      const dead = tone.deadAt(base);
      if (own.chance(dead * 0.75)) continue;
      const side = along.clone().cross(Math.abs(along.y) > 0.95 ? new MATHS.Vector3(1, 0, 0) : UP).normalize();
      const other = along.clone().cross(side);
      turn += 2.4;
      const way = side.multiplyScalar(Math.cos(turn)).addScaledVector(other, Math.sin(turn));
      if (k === n - 1) way.multiplyScalar(0.25);
      way.addScaledVector(along, lerp(0.55, 1.1, share)).addScaledVector(round, lerp(0.35, 0.1, o.clip)).addScaledVector(UP, 0.1 - o.droop * 0.7 - dead * 0.8).normalize();
      if (o.clip > 0.5 && form.depthAt(base) > 0.93) way.addScaledVector(round, -way.dot(round) * o.clip * 0.8).normalize();
      const face = round.clone().add(new MATHS.Vector3(own.range(-0.6, 0.6), own.range(-0.2, 0.7), own.range(-0.6, 0.6)));
      if (o.clip > 0.5 && form.depthAt(base.clone().addScaledVector(way, shape.length)) > 1.14 && own.chance(o.clip)) continue;
      const size = own.range(0.72, 1.15) * (level === 9 ? lerp(1.05, 0.6, share) : 1);
      addLeaf(skin, crowd, shape, { base, way, face, round, size, bow: own.range(0, 0.16) + dead * 0.2, tint: tone.at(base, round, own) });
    }
  });
  if (o.gap === null) return;
  const rest = Math.max(Math.round(count - onTwigs), 0);
  form.spots(rest, rng.fork("cover"), { under: 0.12, end: 0.7 }).forEach(({ at, normal }, i) => {
    const own = rng.fork(`cover ${i}`);
    const dead = tone.deadAt(at);
    if (own.chance(dead * 0.85)) return;
    // A flat end has its core right behind the leaves.
    const cut = o.ends * clamp((Math.abs(normal.x) - 0.75) * 5);
    const gap = o.gap! * (1 - cut);
    // Few large leaves near the core, small ones at the outline.
    const deep = i % 5 < 3 ? own.range(0.55, 1) : own.range(0, 0.5);
    const base = at.clone().addScaledVector(normal, -lerp(gap - Math.min(gap, shape.length), gap, normal.y < -0.5 ? 1 : deep) - shape.length * lerp(0.18, 0.5, o.clip) * (1 - cut * 0.7));
    const round = normal.clone().lerp(UP, 0.2).normalize();
    const drift = new MATHS.Vector3(own.range(-1, 1), own.range(-0.55, 1), own.range(-1, 1));
    drift.addScaledVector(normal, -drift.dot(normal)).normalize();
    const way = drift.addScaledVector(normal, own.range(0.1, 0.95) * lerp(1, 0.75, o.clip)).addScaledVector(UP, -o.droop * 0.7).normalize();
    const face = normal.clone().multiplyScalar(1.1).add(new MATHS.Vector3(own.range(-0.6, 0.6), own.range(-0.1, 0.9), own.range(-0.6, 0.6)));
    o.box?.clampPoint(base, base);
    if (base.y < 0.005) base.y = 0.005 + own.range(0, 0.01);
    addLeaf(skin, crowd, deep > 0.5 ? { ...shape, triangles: Math.min(triangles, 4) } : shape, { base, way, face, round, size: own.range(0.8, 1.12) * lerp(0.95, 1.45 - o.clip * 0.25, deep), bow: own.range(-0.03, 0.17), tint: tone.at(base, round, own) });
  });
}
