/** How a fallen branch grew: a crooked main limb, a fork, side twigs in a flat fan, and fine twigs on them. */
import type { Rng } from "../../../kit/rng.ts";
import { clamp, mix, v3, type V3 } from "./form.ts";
import type { Pile } from "./pile.ts";
import { steps, type Spec } from "./spec.ts";

export interface Limb {
  points: V3[];
  radii: number[];
  /** 0 is the main limb, 1 a side twig or the other arm of a fork, 2 and 3 are finer. */
  level: number;
  /** Broken with splinters, or grown to a thin tip. */
  end: "snapped" | "tip";
  /** It lies alone, so one sees its first end too. */
  isLoose?: boolean;
  /** The limb that it grows from, and the point there. */
  root?: { limb: Limb; at: number };
}
export interface Growing {
  from: V3;
  /** Where it grows at first: the angle on the ground, and the rise. */
  heading: number;
  rise: number;
  length: number;
  segments: number;
  /** The turn from one end to the other, in radians, as an even bow. */
  bend: number;
  /** Kinks at the nodes. */
  crook: number;
}

/** A path as wood grows: an even bow, a kink at each node that the next one takes back, and slow waves. */
export function growPath({ from, heading, rise, length, segments, bend, crook }: Growing, rng: Rng): V3[] {
  const points = [from.clone()];
  let [turn, lift] = [heading, rise];
  const step = length / segments;
  const every = Math.max(Math.round(segments / 7), 1);
  let side = rng.chance(0.5) ? 1 : -1;
  const [phase, wave] = [rng.range(0, 6), rng.range(3, 5)];
  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    turn += bend / segments + Math.cos(phase + t * wave) * crook * 0.5 * (wave / segments);
    if (i % every === every - 1) {
      turn += side * crook * rng.range(0.1, 0.42);
      lift += rng.range(-0.16, 0.16) * crook;
      side = -side;
    }
    lift *= 0.96;
    const flat = Math.cos(lift);
    points.push(points.at(-1)!.clone().add(v3(Math.cos(turn) * flat * step, Math.sin(lift) * step, Math.sin(turn) * flat * step)));
  }
  return points;
}

const headingAt = (points: readonly V3[], i: number): number => {
  const [a, b] = [points[Math.max(i - 1, 0)]!, points[Math.min(i + 1, points.length - 1)]!];
  return Math.atan2(b.z - a.z, b.x - a.x);
};
/** Swollen where it leaves the thicker limb, then thinner to its tip. */
const twigRadii = (count: number, radius: number, taper: number) => Array.from({ length: count }, (_, i) => radius * mix(1, taper, (i / (count - 1)) ** 0.9) * (i === 0 ? 1.35 : 1));

interface Side {
  parent: Limb;
  /** The point of the parent where it starts. */
  at: number;
  side: 1 | -1;
  length: number;
  radius: number;
  angle: number;
  segments: number;
  level: number;
  isSnapped: boolean;
}

function sideLimb({ parent, at, side, length: wish, radius, angle: wide, segments, level, isSnapped }: Side, s: Spec, rng: Rng): Limb {
  const from = parent.points[at]!;
  // It comes out of the limb that it grows from, also when it is short or nearly runs along it.
  const buried = parent.radii[at]! * 1.5;
  const length = Math.max(wish, buried * 1.25);
  const angle = Math.max(wide, Math.asin(buried / length));
  // Most of them stand in one flat fan. What grew up or down gets less, because the ground took it.
  const rise = rng.range(-0.25, 0.75) * (level === 1 ? 0.8 : 0.6);
  const heading = headingAt(parent.points, at) + side * angle;
  const points = growPath({ from, heading, rise, length, segments, bend: -side * angle * rng.range(0.25, 0.7), crook: s.branchCrook * 1.1 }, rng);
  return { points, radii: twigRadii(points.length, radius, isSnapped ? 0.62 : 0.3), level, end: isSnapped ? "snapped" : "tip", root: { limb: parent, at } };
}

/** Fine twigs in turn on both sides of a limb. */
function fineOn(parent: Limb, count: number, s: Spec, rng: Rng): Limb[] {
  const last = parent.points.length - 1;
  const long = parent.points.reduce((sum, p, i) => sum + (i ? p.distanceTo(parent.points[i - 1]!) : 0), 0);
  let side: 1 | -1 = rng.chance(0.5) ? 1 : -1;
  return Array.from({ length: count }, (_, i) => {
    const t = mix(0.22, 0.93, (i + rng.range(0.2, 0.8)) / count);
    const at = clamp(Math.round(t * last), 1, last - 1);
    side = side === 1 ? -1 : 1;
    const length = long * mix(0.42, 0.16, t) * rng.range(0.7, 1.25);
    return sideLimb({ parent, at, side, length, radius: Math.min(parent.radii[at]! * 0.62, length * 0.022 * s.fat), angle: s.sideAngle * rng.range(0.7, 1.15), segments: steps(s.detail, 5, 2), level: parent.level + 1, isSnapped: false }, s, rng);
  });
}

function mainLimb(s: Spec, rng: Rng, at: { x: number; z: number }, heading: number): Limb {
  const segments = Math.round(steps(s.detail, 40, 9) * (1 + s.moss * 0.7 * s.detail));
  const length = s.branchLength * rng.range(0.88, 1.08);
  const bend = s.branchBend * rng.range(0.7, 1.25) * (rng.chance(0.5) ? 1 : -1);
  const points = growPath({ from: v3(0, 0, 0), heading, rise: 0, length, segments, bend, crook: s.branchCrook }, rng);
  const middle = points.reduce((sum, p) => sum.add(p), v3(0, 0, 0)).divideScalar(points.length);
  const radius = Math.min(s.branchThick / 2, length * 0.09);
  const radii = points.map((p, i) => {
    const t = i / segments;
    p.sub(middle);
    p.x += at.x;
    p.z += at.z;
    p.y += s.branchLift * length * 0.42 * t * (1 - t);
    return radius * mix(1, 1 - s.branchTaper * 0.88, t ** 0.85) * (1 + 0.16 * Math.max(1 - t * 14, 0));
  });
  return { points, radii, level: 0, end: "snapped" };
}

function sidesOf(main: Limb, s: Spec, rng: Rng): Limb[] {
  const last = main.points.length - 1;
  const count = Math.round(s.sideTwigs);
  const found: Limb[] = [];
  let side: 1 | -1 = rng.chance(0.5) ? 1 : -1;
  for (let i = 0; i < count; i++) {
    const t = mix(0.2, 0.95, (i + rng.range(0.15, 0.85)) / count);
    const at = clamp(Math.round(t * last), 1, last - 1);
    side = side === 1 ? -1 : 1;
    const isSnapped = rng.chance(s.snapped);
    const whole = s.branchLength * s.sideLength * mix(1, 0.45, t) * rng.range(0.7, 1.2);
    const length = isSnapped ? whole * rng.range(0.15, 0.45) : whole;
    const radius = Math.min(main.radii[at]! * rng.range(0.42, 0.62), whole * 0.03 * s.fat);
    const limb = sideLimb({ parent: main, at, side, length, radius, angle: s.sideAngle * rng.range(0.8, 1.2), segments: steps(s.detail, 11, 3), level: 1, isSnapped }, s, rng);
    found.push(limb, ...fineOn(limb, Math.round(s.fineTwigs * (isSnapped ? 0.35 : rng.range(0.7, 1.2)) * mix(0.35, 1, s.detail)), s, rng));
  }
  return found;
}

/** Short ends of twigs that broke off long ago. */
function stubsOf(main: Limb, s: Spec, rng: Rng): Limb[] {
  const last = main.points.length - 1;
  return Array.from({ length: Math.round(s.stubs) }, (_, i) => {
    const at = clamp(Math.round(mix(0.1, 0.85, (i + rng.range(0.1, 0.9)) / s.stubs) * last), 1, last - 1);
    const radius = main.radii[at]! * rng.range(0.32, 0.5);
    return sideLimb({ parent: main, at, side: rng.chance(0.5) ? 1 : -1, length: main.radii[at]! * rng.range(1.9, 3.6), radius, angle: s.sideAngle * rng.range(1, 1.4), segments: 3, level: 1, isSnapped: true }, s, rng);
  });
}

function forkOf(main: Limb, s: Spec, rng: Rng): Limb[] {
  if (s.fork < 0.04) return [];
  const last = main.points.length - 1;
  const at = clamp(Math.round(last * rng.range(0.3, 0.42)), 2, last - 2);
  const length = s.branchLength * (1 - at / last) * mix(0.25, 1.05, s.fork);
  const segments = Math.max(Math.round((last - at) * mix(0.5, 1, s.fork)), 4);
  const arm = sideLimb({ parent: main, at, side: rng.chance(0.5) ? 1 : -1, length, radius: main.radii[at]! * mix(0.55, 0.85, s.fork), angle: s.sideAngle * 0.85, segments, level: 1, isSnapped: true }, s, rng);
  arm.radii = arm.radii.map((r, i) => mix(r, main.radii[clamp(at + i, 0, last)]! * mix(0.55, 0.85, s.fork), 0.6));
  return [arm, ...fineOn(arm, Math.round(s.sideTwigs * 0.45 * s.fork), s, rng)];
}

/** One branch, resting on the pile. The first limb is the main one. */
export function branchLimbs(s: Spec, rng: Rng, place: { x: number; z: number; heading: number }, pile: Pile): Limb[] {
  const main = mainLimb(s, rng.fork("main"), place, place.heading);
  const limbs = [main, ...forkOf(main, s, rng.fork("fork")), ...sidesOf(main, s, rng.fork("sides")), ...stubsOf(main, s, rng.fork("stubs"))];
  const way = v3(Math.cos(place.heading), 0, Math.sin(place.heading));
  // It rolls to the side where it comes to lie lowest, so branches seldom lie straight on top of each other.
  const beside = [0, 1, -1, 2, -2, 3, -3].map((k) => v3(-way.z, 0, way.x).multiplyScalar(k * s.branchThick * 1.3));
  const rests = beside.map((by) => ({ by, ...pile.rest(main.points.map((p) => p.clone().add(by)), main.radii, way) }));
  const { by, settle } = rests.reduce((best, one) => (one.lift < best.lift - 1e-4 ? one : best));
  for (const { points } of limbs) for (const p of points) settle(p.add(by));
  // The ground bends what grew downwards, and what grows on it moves along.
  for (const { root, points, radii } of limbs) {
    if (!root) continue;
    const moved = root.limb.points[root.at]!.clone().sub(points[0]!);
    for (const p of points) p.add(moved);
    pile.drape(points, radii, 1);
  }
  for (const limb of limbs) pile.addRound(limb.points, limb.radii);
  return limbs;
}
