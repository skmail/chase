/** What grows on the rock: lichen rosettes that follow the surface, and a moss carpet with an uneven thickness. */
import * as MATHS from "../../../maths/index.ts";
import { coverOf } from "../../../kit/growth.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Rock } from "./body.ts";
import type { Field } from "./field.ts";
import { joined, type Triple } from "./mesh.ts";
import type { Spot } from "./surface.ts";

/** Two directions along the surface at a spot. */
export function axesAt(normal: MATHS.Vector3, turn: number): [MATHS.Vector3, MATHS.Vector3] {
  const u = new MATHS.Vector3(normal.y, normal.z, normal.x).cross(normal).normalize().applyAxisAngle(normal, turn);
  return [u, normal.clone().cross(u)];
}

/** Whether a triangle faces away from the surface that it should cover. */
function isFolded(a: MATHS.Vector3, b: MATHS.Vector3, c: MATHS.Vector3, normal: MATHS.Vector3): boolean {
  return b.clone().sub(a).cross(c.clone().sub(a)).dot(normal) <= 0;
}

/** How far the surface leaves its tangent plane within a radius, as a share of that radius. 0 is flat. */
export function bendAt(rock: Rock, spot: Spot, radius: number): number {
  const [u, v] = axesAt(spot.normal, 0);
  let worst = 0;
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const on = rock.onto(spot.at.clone().addScaledVector(u, Math.cos(angle) * radius).addScaledVector(v, Math.sin(angle) * radius));
    worst = Math.max(worst, Math.abs(on.at.clone().sub(spot.at).dot(spot.normal)), on.crack * radius);
  }
  return worst / radius;
}

export interface LichenSettings {
  /** Real size of the largest rosette, as a radius in metres. */
  largest: number;
  count: number;
  detail: number;
  lift: number;
  /** Whether nothing else grows there. */
  isBare(spot: Spot): boolean;
}

const KINDS: { tint: Triple; share: number; size: number }[] = [
  { tint: [1, 1, 1], share: 0.5, size: 1 },
  { tint: [1.16, 1.17, 1.2], share: 0.24, size: 0.8 },
  { tint: [1.12, 0.86, 0.36], share: 0.14, size: 0.45 },
  { tint: [0.46, 0.46, 0.45], share: 0.12, size: 0.5 },
];

export function lichen(rock: Rock, field: Field, settings: LichenSettings, rng: Rng): MATHS.BufferGeometry | null {
  const { largest, count, detail } = settings;
  const points: MATHS.Vector3[] = [];
  const tints: Triple[] = [];
  const flats: [number, number][] = [];
  const triangles: number[] = [];
  const taken: { at: MATHS.Vector3; radius: number }[] = [];

  /** Returns false when the place is too crooked for it. */
  const rosette = (spot: Spot, radius: number, tint: Triple): boolean => {
    const [oldPoints, oldTriangles] = [points.length, triangles.length];
    const lift = Math.min(settings.lift, radius * 0.16);
    const sides = Math.max(7, Math.round((8 + (radius / largest) * 18) * detail));
    const rings = radius > largest * 0.45 && detail > 0.5 ? [0.45, 0.86, 1] : [0.8, 1];
    const [u, v] = axesAt(spot.normal, rng.range(0, 6.28));
    const waves = Array.from({ length: 4 }, (_, i) => ({ times: i * 2 + 2, size: rng.range(0.05, 0.16) / (1 + i * 0.35), at: rng.range(0, 6.28) }));
    const shift: [number, number] = [rng.range(0, 1), rng.range(0, 1)];
    const add = (x: number, y: number, up: number, shade: number) => {
      const on = rock.onto(spot.at.clone().addScaledVector(u, x).addScaledVector(v, y));
      const from = on.at.clone().sub(spot.at);
      // The rim goes down into the rock. Its drawing is as long as that slope.
      if (up < 0) from.multiplyScalar(1 + (lift * 1.7) / Math.max(from.length(), lift));
      points.push(on.at.addScaledVector(on.normal, up));
      flats.push([from.dot(u) + shift[0], from.dot(v) + shift[1]]);
      tints.push([tint[0] * shade, tint[1] * shade, tint[2] * shade]);
      return points.length - 1;
    };
    // The middle is old and dark, the growing rim is pale.
    const middle = add(0, 0, lift, 0.8);
    let before: number[] = [];
    rings.forEach((share, r) => {
      const last = r === rings.length - 1;
      const ring = Array.from({ length: sides }, (_, i) => {
        const angle = (i / sides) * Math.PI * 2;
        const lobe = waves.reduce((sum, wave) => sum + Math.sin(angle * wave.times + wave.at) * wave.size, 1) + rng.range(-0.05, 0.05);
        return add(Math.cos(angle) * radius * share * lobe, Math.sin(angle) * radius * share * lobe, last ? -lift * 0.9 : lift * (r === 0 ? 1 : 0.95), last ? 1 : 0.86 + share * 0.2);
      });
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % sides]!;
        if (r === 0) triangles.push(middle, a, b);
        else triangles.push(before[i]!, a, b, before[i]!, b, before[(i + 1) % sides]!);
      });
      before = ring;
    });
    for (let i = oldTriangles; i < triangles.length; i += 3) {
      if (!isFolded(points[triangles[i]!]!, points[triangles[i + 1]!]!, points[triangles[i + 2]!]!, spot.normal)) continue;
      triangles.length = oldTriangles;
      points.length = flats.length = tints.length = oldPoints;
      return false;
    }
    return true;
  };

  for (let tries = 0; taken.length < count && tries < count * 7; tries++) {
    const spot = rock.spots[rng.int(0, rock.spots.length - 1)]!;
    const { local } = spot;
    // Colonies: lichen covers some places thickly and leaves others bare. It needs light and dry rock.
    const colony = field.rough(local.x + 40, local.y, local.z, largest * 6, 2) * 1.3 + spot.normal.y * 0.2;
    if (colony < rng.range(-0.25, 0.3) || spot.crack > 0 || spot.at.y < largest * 2 || spot.normal.y < -0.15 || !settings.isBare(spot)) continue;
    let pick = rng.range(0, 1);
    const kind = KINDS.find(({ share }) => (pick -= share) < 0) ?? KINDS[0]!;
    const radius = largest * kind.size * (0.16 + 0.84 * rng.range(0, 1) ** 2.4);
    if (taken.some(({ at, radius: other }) => at.distanceTo(spot.at) < (other + radius) * 1.12)) continue;
    if (bendAt(rock, spot, radius) > 0.26) continue;
    if (rosette(spot, radius, kind.tint)) taken.push({ at: spot.at, radius });
  }
  if (triangles.length === 0) return null;
  return joined({ points, triangles, crease: 180, tints, uvs: (corners) => corners.map((corner) => flats[corner]!) }).geometry;
}

/** Takes the mean with the points around, so a border does not jump in and out at every crack. */
function evened(amount: number[], triangles: readonly number[]): number[] {
  for (let pass = 0; pass < 3; pass++) {
    const [sum, count] = [amount.map((value) => value * 2), amount.map(() => 2)];
    triangles.forEach((a, k) => {
      const b = triangles[k % 3 === 2 ? k - 2 : k + 1]!;
      sum[a]! += amount[b]!;
      count[a]!++;
    });
    amount = sum.map((value, i) => value / count[i]!);
  }
  return amount;
}

export interface CarpetSettings {
  thick: number;
  /** Above 0 it grows. */
  growth: (spot: Spot) => number;
  /** Snow is smooth, moss has cushions. */
  isSmooth?: boolean;
}

/** Covers the part of the rock where `growth` is above 0. */
export function carpet(rock: Rock, field: Field, { thick, growth, isSmooth = false }: CarpetSettings): MATHS.BufferGeometry | null {
  const { spots } = rock;
  const amount = evened(spots.map((spot) => (spot.at.y < 0.005 ? -1 : growth(spot))), rock.mesh.triangles).map((value, i) => {
    if (spots[i]!.at.y < 0.005) return -3;
    return spots[i]!.crack > 0.35 ? -0.3 : value;
  });
  const rise = (grown: number, i: number) => {
    const { local, crack } = spots[i]!;
    const lump = isSmooth ? 1 : Math.max(0.62 + 0.6 * field.smooth(local.x, local.y, local.z, thick * 4) + 0.3 * field.smooth(local.x, local.y + 5, local.z, thick * 2), 0.3);
    // Steep at its rim, or it would lie too flat on the rock there.
    return Math.max(rock.spacing * 0.3, thick * (isSmooth ? Math.min(grown * 3, 1) ** 0.6 : 0.3 + 0.7 * Math.min(grown * 4, 1)) * lump * (1 - 0.6 * Math.min(crack * 1.5, 1)));
  };
  const under = { at: spots.flatMap(({ at }) => at.toArray()), normal: spots.flatMap(({ normal }) => normal.toArray()), triangles: rock.mesh.triangles };
  const { points: laid, from, triangles } = coverOf(under, { amount, rise, rim: Math.max(Math.min(thick * 0.05, 0.001), rock.spacing * 0.012), film: rock.spacing * 0.06, least: 24 });
  if (triangles.length === 0) return null;
  const points = laid.map(([x, y, z]) => new MATHS.Vector3(x, y, z));
  const locals = points.map((point) => rock.toForm(point));
  const tints = from.map(([a, b, t]): Triple => {
    if (isSmooth) return [1, 1, 1];
    const { local } = spots[a]!;
    const dry = field.rough(local.x, local.y - 8, local.z, thick * 12, 2);
    const light = 0.94 + Math.min(Math.max(amount[a]! * (1 - t) + amount[b]! * t, 0) * 0.8, 0.2) + dry * 0.16;
    return [light * (1 + Math.max(dry, 0) * 0.5), light, light * 0.95];
  });
  const joints = from.map(([a]) => a);
  return joined({ points, triangles, crease: 180, tints, uvs: (corners) => rock.drawnAs(corners.map((i) => joints[i]!) as Triple, corners.map((i) => locals[i]!)) }).geometry;
}
