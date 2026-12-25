/** Where the boulder meets the ground: the broken stones round its foot. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { createRock, type Rock } from "./body.ts";
import type { Field } from "./field.ts";
import { mix } from "./field.ts";
import { createForm } from "./form.ts";
import type { Triple } from "./mesh.ts";
import type { Spot } from "./surface.ts";
import { STRAIGHT } from "./warp.ts";

const TURN = Math.PI * 2;
const UP = new MATHS.Vector3(0, 1, 0);
const BINS = 48;

/** How far the rock reaches from the middle at the ground, for any direction. */
export type Outline = (angle: number) => number;

/** `level` is the height at which the rock is measured. 0 is the ground. */
export function outlineOf(rocks: readonly Rock[], level: number): Outline {
  const far = new Float64Array(BINS);
  for (const { spots, mesh } of rocks) {
    const { triangles } = mesh;
    for (let i = 0; i < triangles.length; i++) {
      // Where an edge of a triangle goes through that height.
      const from = spots[triangles[i]!]!.at;
      const to = spots[triangles[i % 3 === 2 ? i - 2 : i + 1]!]!.at;
      if (from.y >= level === to.y >= level) continue;
      const t = (from.y - level) / (from.y - to.y);
      const [x, z] = [mix(from.x, to.x, t), mix(from.z, to.z, t)];
      const bin = Math.floor(((Math.atan2(z, x) / TURN + 1) % 1) * BINS) % BINS;
      far[bin] = Math.max(far[bin]!, Math.hypot(x, z));
    }
  }
  // A direction without a point, such as the gap of a split boulder, takes the nearest one that has it.
  const filled = far.map((value, i) => {
    for (let k = 0; k < BINS / 2 && value === 0; k++) value = Math.max(far[(i + k) % BINS]!, far[(i - k + BINS) % BINS]!);
    return value;
  });
  return (angle) => {
    const place = ((((angle / TURN) % 1) + 1) % 1) * BINS - 0.5;
    const low = Math.floor(place);
    return mix(filled[(low + BINS) % BINS]!, filled[(low + 1) % BINS]!, place - low);
  };
}

/** What a small stone does not have: hollows, beds and bends. */
const PLAIN = { peel: 0, cracks: [], cut: null, half: 1, scoops: [], beds: { normal: UP, thick: 1, amount: 0, phase: 0 }, bumps: 1, warp: STRAIGHT } as const;

export interface RubbleSettings {
  outline: Outline;
  field: Field;
  count: number;
  /** Size of the largest stone in metres. */
  largest: number;
  /** 0 against the rock, 1 far from it. */
  spread: number;
  weathering: number;
  grid: number;
  /** Smallest height between the flat undersides, so two stones never share a plane. */
  gap: number;
  /** Depth of the underside of the boulder. */
  sink: number;
  tint(spot: Spot): Triple;
}

export function rubble(settings: RubbleSettings, rng: Rng): MATHS.BufferGeometry[] {
  const { outline, field, count, largest, spread, weathering, grid, gap, sink, tint } = settings;
  const side = rng.range(0, TURN);
  const taken: { x: number; z: number; reach: number }[] = [];
  return Array.from({ length: count }, (_, i) => i).flatMap((i) => {
    const own = rng.fork(`stone ${i}`);
    const deep = 0.008 + gap * (i + 1);
    const long = largest * (i === 0 ? 1 : 0.22 + 0.62 * own.range(0, 1) ** 2);
    const [width, height, depth] = [long, long * own.range(0.4, 0.7), long * own.range(0.55, 0.9)];
    // Most of them lie together, where the piece broke off. No stone lies in another one.
    const reach = Math.hypot(width, depth) / 2;
    const place = findPlace(taken, reach, () => {
      const angle = side + (own.chance(0.65) ? own.range(-0.8, 0.8) : own.range(0, TURN));
      const far = outline(angle) + long * 0.36 + spread * Math.min(largest * 4, outline(angle) * 0.8) * own.range(0, 1);
      return [Math.cos(angle) * far, Math.sin(angle) * far];
    });
    if (!place) return [];
    taken.push({ x: place[0], z: place[1], reach });
    const middle = height * 0.42;
    const form = createForm({ width, height, depth, joints: own.int(7, 9), irregular: 0.9, taper: 0.25, ledges: own.chance(0.4) ? 1 : 0, undercut: 0.4, weathering: weathering * 0.7 }, middle, own.fork("form"));
    const placed = new MATHS.Matrix4().makeRotationY(own.range(0, TURN)).setPosition(place[0], middle * 0.86, place[1]);
    const rock = createRock({ ...PLAIN, form, field, weathering: weathering * 0.7, roughness: 0.7, centre: new MATHS.Vector3(), place: placed, sink: deep > sink - gap ? deep + gap * 2 : deep, size: long, grid, tint }, own.fork("rock"));
    return [rock.mesh.geometry];
  });
}

function findPlace(taken: readonly { x: number; z: number; reach: number }[], reach: number, offer: () => [number, number]): [number, number] | null {
  for (let tries = 0; tries < 14; tries++) {
    const [x, z] = offer();
    if (taken.every((other) => Math.hypot(other.x - x, other.z - z) > (other.reach + reach) * 0.86)) return [x, z];
  }
  return null;
}

export interface StackSettings {
  field: Field;
  count: number;
  /** Width and height of the first stone. The next ones are smaller. */
  wide: number;
  high: number;
  weathering: number;
  roughness: number;
  grid: number;
  tint(spot: Spot): Triple;
}
/** Where a stone stands on another one, and nothing grows. */
export interface Seat {
  x: number;
  y: number;
  z: number;
  radius: number;
}

/** Stones that balance on the highest place of the rock, each on the one below. */
export function stack(under: Rock, { field, count, wide, high, weathering, roughness, grid, tint }: StackSettings, rng: Rng): { stones: Rock[]; seats: Seat[] } {
  const [stones, seats]: [Rock[], Seat[]] = [[], []];
  let below = under;
  for (let i = 0; i < count; i++) {
    const own = rng.fork(`stone ${i}`);
    const [width, height] = [wide * 0.78 ** i * own.range(0.9, 1.1), high * 0.82 ** i * own.range(0.85, 1.1)];
    const depth = width * own.range(0.78, 1);
    const top = below.spots.reduce((most, { at }) => Math.max(most, at.y), -Infinity);
    const bottom = top - height * 0.09;
    const held = below.spots.filter(({ at }) => at.y > bottom);
    const middle = held.reduce((sum, { at }) => sum.add(at), new MATHS.Vector3()).divideScalar(held.length);
    const form = createForm({ width, height, depth, joints: own.int(9, 12), irregular: 0.45, taper: 0.05, ledges: 0, undercut: 0.5, weathering }, height * 0.4, own.fork("form"));
    const place = new MATHS.Matrix4().makeRotationY(own.range(0, TURN)).setPosition(middle.x, bottom + height * 0.4, middle.z);
    below = createRock({ ...PLAIN, form, field, weathering, roughness, centre: new MATHS.Vector3(), place, sink: -bottom, size: width, grid, tint }, own.fork("rock"));
    stones.push(below);
    seats.push({ x: middle.x, y: top, z: middle.z, radius: Math.max(width, depth) * 0.55 });
  }
  return { stones, seats };
}

export interface WedgeSettings {
  field: Field;
  at: MATHS.Vector3;
  /** From one half to the other. */
  across: MATHS.Vector3;
  gap: number;
  smallest: number;
  weathering: number;
  grid: number;
  tint(spot: Spot): Triple;
}

/** A stone that fell into the gap of a split boulder and stuck there. */
export function wedge({ field, at, across, gap, smallest, weathering, grid, tint }: WedgeSettings, rng: Rng): MATHS.BufferGeometry {
  const width = Math.max(gap * 1.32, smallest);
  const [height, depth] = [width * rng.range(0.75, 1), width * rng.range(0.95, 1.3)];
  const form = createForm({ width, height, depth, joints: 9, irregular: 0.6, taper: 0, ledges: 0, undercut: 1, weathering }, height / 2, rng.fork("form"));
  const place = new MATHS.Matrix4().makeRotationY(-Math.atan2(across.z, across.x)).setPosition(at);
  const settings = { ...PLAIN, form, field, weathering, roughness: 0.6, centre: new MATHS.Vector3(), place, sink: height / 2 - at.y, size: width, grid, tint };
  return createRock(settings, rng.fork("rock")).mesh.geometry;
}

