/** What already lies on the ground, as a field of heights. New things rest on it, so nothing goes through anything else. */
import type { Rng } from "../../../kit/rng.ts";
import { clamp, type V3 } from "./form.ts";

/** Cells along one side at most, and the smallest cell in metres. */
const [CELLS, FINEST] = [860, 0.0025];
/** Rigid things never lean more than this, as a slope. */
const STEEPEST = 0.42;
/** Flexible twigs rise over what lies below them with this slope. */
const DRAPE = 0.42;

export class Pile {
  private readonly half: number;
  private readonly cell: number;
  private readonly side: number;
  private readonly top: Float32Array;
  /** The part of its radius with which a thing goes into the ground. */
  private readonly sunk: number;
  /** Round things with few sides are thinner between their corners, so they lie closer. */
  private readonly press: number;

  constructor(half: number, sunk: number, detail: number) {
    this.press = 0.72 + 0.18 * detail;
    this.half = half;
    this.sunk = sunk;
    this.cell = Math.max((half * 2) / CELLS, FINEST);
    this.side = Math.ceil((half * 2) / this.cell) + 2;
    this.top = new Float32Array(this.side * this.side);
  }

  private slot(value: number): number {
    return clamp(Math.round((value + this.half) / this.cell), 0, this.side - 1);
  }

  height(x: number, z: number): number {
    return this.top[this.slot(z) * this.side + this.slot(x)]!;
  }

  /** The height for the middle of a round thing at this place. */
  need(x: number, z: number, radius: number): number {
    const high = this.height(x, z);
    return high > 1e-4 ? high + radius * this.press - Math.min(radius * 0.25, 0.0008) : radius * (1 - this.sunk);
  }

  /** Moves a stiff thing up or down and leans it along `way`, until it rests on two places. */
  rest(points: readonly V3[], radii: readonly number[], way: V3): { lift: number; settle: (p: V3) => void } {
    let [x, z] = [0, 0];
    for (const p of points) [x, z] = [x + p.x / points.length, z + p.z / points.length];
    const along = points.map((p) => (p.x - x) * way.x + (p.z - z) * way.z);
    const needs = points.map((p, i) => this.need(p.x, p.z, radii[i]!) - p.y);
    const lift = (slope: number) => needs.reduce((most, need, i) => Math.max(most, need - slope * along[i]!), -Infinity);
    let [low, high] = [-STEEPEST, STEEPEST];
    for (let i = 0; i < 18; i++) {
      const [a, b] = [low + (high - low) / 3, high - (high - low) / 3];
      if (lift(a) < lift(b)) high = b;
      else low = a;
    }
    const slope = (low + high) / 2;
    const up = lift(slope);
    return { lift: up, settle: (p) => void (p.y += up + slope * ((p.x - x) * way.x + (p.z - z) * way.z)) };
  }

  /** Lifts the points of a flexible twig over what lies below it, with soft bends. */
  drape(points: readonly V3[], radii: readonly number[], from = 0): void {
    const needs = points.map((p, i) => this.need(p.x, p.z, radii[i]!));
    for (let i = 1; i < needs.length; i++) needs[i] = Math.max(needs[i]!, needs[i - 1]! - DRAPE * points[i]!.distanceTo(points[i - 1]!));
    for (let i = needs.length - 2; i >= 0; i--) needs[i] = Math.max(needs[i]!, needs[i + 1]! - DRAPE * points[i]!.distanceTo(points[i + 1]!));
    points.forEach((p, i) => {
      if (i >= from) p.y = Math.max(p.y, needs[i]!);
    });
  }

  private raise(x: number, z: number, high: number): void {
    const at = this.slot(z) * this.side + this.slot(x);
    if (high > this.top[at]!) this.top[at] = high;
  }

  private addBall(x: number, y: number, z: number, r: number): void {
    const { cell } = this;
    const wide = Math.floor(r / cell);
    for (let dx = -wide; dx <= wide; dx++) {
      for (let dz = -wide; dz <= wide; dz++) {
        const left = r * r - (dx * dx + dz * dz) * cell * cell;
        if (left >= 0) this.raise(x + dx * cell, z + dz * cell, y + Math.sqrt(left));
      }
    }
  }

  /** A round thing along a path now lies here. */
  addRound(points: readonly V3[], radii: readonly number[]): void {
    const { cell } = this;
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i]!, points[i + 1]!];
      const steps = Math.max(Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (cell * 0.8)), 1);
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const [x, y, z, r] = [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, radii[i]! + (radii[i + 1]! - radii[i]!) * t];
        this.addBall(x, y, z, r);
      }
    }
  }

  /** Leaves slide off a steep heap, so it never becomes a tower. */
  loftAt({ x, z }: { x: number; z: number }, highest: number): number {
    return clamp(1.15 - this.height(x, z) / highest, 0.02);
  }

  /** A sheet now lies here. `loft` is the part of its height that stays when the next thing presses on it. */
  addFace(a: V3, b: V3, c: V3, loft: number): void {
    const { cell } = this;
    const area = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
    if (Math.abs(area) < 1e-12) return;
    const [x0, x1] = [Math.min(a.x, b.x, c.x), Math.max(a.x, b.x, c.x)];
    const [z0, z1] = [Math.min(a.z, b.z, c.z), Math.max(a.z, b.z, c.z)];
    for (let i = this.slot(x0); i <= this.slot(x1); i++) {
      for (let k = this.slot(z0); k <= this.slot(z1); k++) {
        const [x, z] = [i * cell - this.half, k * cell - this.half];
        const v = ((x - a.x) * (c.z - a.z) - (z - a.z) * (c.x - a.x)) / area;
        const w = ((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x)) / area;
        if (v < -0.05 || w < -0.05 || v + w > 1.05) continue;
        const at = k * this.side + i;
        const old = this.top[at]!;
        const high = a.y + (b.y - a.y) * v + (c.y - a.y) * w;
        if (high > old) this.top[at] = old + (high - old) * loft;
      }
    }
  }
}

/** Where the pieces of a scatter lie: many in the middle, few at the edge. */
export interface Area {
  /** Half of its length along x and of its width along z. */
  long: number;
  wide: number;
  /** 0 is even, 1 is close together in the middle. */
  gather: number;
}
interface Taken {
  x: number;
  z: number;
  r: number;
}
export class Places {
  private readonly area: Area;
  private readonly pile: Pile;
  private readonly taken: Taken[] = [];

  constructor(area: Area, pile: Pile) {
    this.area = area;
    this.pile = pile;
  }

  /** `share` keeps few things near the middle. */
  any(rng: Rng, share = 1): { x: number; z: number } {
    const { long, wide, gather } = this.area;
    // A soft mound: even over the area, or fewer and fewer towards its edge, and never a tower in the middle.
    const far = Math.sqrt(1 - rng.range(0, 1) ** (1 / (1 + gather * 4))) * share;
    const angle = rng.range(0, Math.PI * 2);
    return { x: Math.cos(angle) * far * long, z: Math.sin(angle) * far * wide };
  }

  /** The best of some places for a thick thing: free, and flat below. */
  free(rng: Rng, radius: number, share = 1, tries = 14): { x: number; z: number } {
    let [best, least] = [{ x: 0, z: 0 }, Infinity];
    for (let i = 0; i < tries; i++) {
      const at = this.any(rng, share);
      const cost = this.taken.reduce((sum, { x, z, r }) => sum + Math.max(r + radius - Math.hypot(at.x - x, at.z - z), 0) * 4, 0) + this.roughness(at, radius);
      if (cost < least) [best, least] = [at, cost];
      if (cost === 0) break;
    }
    this.taken.push({ ...best, r: radius });
    return best;
  }

  /** A place on the ground where nothing lies, or not more than `high`. When it is full in the middle, it is farther out. */
  open(rng: Rng, radius: number, { share, high }: { share: number; high: number }): { x: number; z: number } | undefined {
    for (let i = 0; i < 60; i++) {
      const at = this.any(rng, share * (1 + i * 0.03));
      if (this.taken.some(({ x, z, r }) => Math.hypot(at.x - x, at.z - z) < (r + radius) * 0.95)) continue;
      const isFree = [1, 0.55, 0].every((t) => Array.from({ length: t ? 8 : 1 }, (_, k) => (k * Math.PI) / 4).every((angle) => this.pile.height(at.x + Math.cos(angle) * radius * t, at.z + Math.sin(angle) * radius * t) <= high));
      if (!isFree) continue;
      this.taken.push({ ...at, r: radius });
      return at;
    }
    return undefined;
  }

  roughness({ x, z }: { x: number; z: number }, radius: number): number {
    let [low, high] = [Infinity, 0];
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const y = this.pile.height(x + dx * radius, z + dz * radius);
      [low, high] = [Math.min(low, y), Math.max(high, y)];
    }
    return high - low;
  }
}
/** A place close to this one. */
export const beside = ({ x, z }: { x: number; z: number }, far: number, rng: Rng): { x: number; z: number } => ({ x: x + rng.range(-far, far), z: z + rng.range(-far, far) });
/** Few things lie near the middle, many use the whole area. */
export const shareOf = (count: number): number => 1 - 1 / Math.max(count, 1) ** 0.8;
