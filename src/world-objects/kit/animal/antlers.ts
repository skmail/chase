/** Antlers that are grown: one beam with a curve in space, and tines that leave it with a smooth fork. They stand on any head, or on a board. */
import { clamp, mix, smooth, type V3, vec } from "../animal.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";

export interface Antlers {
  /** The straight reach of a beam, in metres. */
  size: number;
  /** Tines of each side, with the end of the beam. */
  tines: number;
  spread: number;
  curve: number;
  /** 0 is round, 1 the flat hand of a fallow deer. */
  palm: number;
  thick: number;
}
/** Where they stand: the middle between both, and three directions at right angles. */
export interface Stand {
  at: V3;
  fore: V3;
  up: V3;
  side: V3;
  /** Half the distance between both. */
  apart: number;
}
type P3 = readonly [fore: number, up: number, side: number];
/** The beam of a red stag, traced from the side and set out to the sides after a photo from the front. Its reach is 1. */
const BEAM: readonly P3[] = [[0, 0, 0], [-0.07, 0.1, 0.1], [-0.21, 0.29, 0.3], [-0.32, 0.51, 0.45], [-0.33, 0.76, 0.5], [-0.24, 0.97, 0.42]];
/** Tines in the order in which a deer gets them: place on the beam, direction, length. */
const TINES: readonly (readonly [t: number, way: P3, long: number])[] = [
  [0.05, [0.95, 0.12, 0.2], 0.44],
  [0.4, [0.9, 0.42, 0.22], 0.4],
  [0.8, [-0.6, 0.75, 0.1], 0.3],
  [0.15, [0.9, 0.3, 0.32], 0.34],
  [0.86, [0.65, 0.75, 0.2], 0.24],
  [0.7, [-0.95, 0.3, 0.2], 0.27],
  [0.92, [-0.1, 0.8, -0.6], 0.18],
];
const BARK: Tint = [0.5, 0.43, 0.36];
const TIP: Tint = [1.32, 1.24, 1.12];

function along(points: readonly V3[], t: number): V3 {
  const at = clamp(t) * (points.length - 1);
  const i = Math.min(Math.floor(at), points.length - 2);
  const [a, b, c, d] = [points[Math.max(i - 1, 0)]!, points[i]!, points[i + 1]!, points[Math.min(i + 2, points.length - 1)]!];
  const u = at - i;
  const one = (x: "x" | "y" | "z") => b[x] + 0.5 * u * (c[x] - a[x] + u * (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x] + u * (3 * (b[x] - c[x]) + d[x] - a[x])));
  return vec(one("x"), one("y"), one("z"));
}

interface Rod {
  path: (t: number) => V3;
  /** Half its thickness, and how many times wider it is in the direction `flat`. */
  thick: (t: number) => number;
  wide: (t: number) => number;
  flat: V3;
  rows: number;
  sides: number;
  /** How pale it is: 0 at the base, 1 at a tip. */
  pale: (t: number) => number;
  /** Warts and grooves, 0 to 1. */
  rough: (t: number) => number;
  phase: number;
}
function addRod(skin: Skin, { path, thick, wide, flat, rows, sides, pale, rough, phase }: Rod): void {
  const tints = new Map<unknown, Tint>();
  let across = flat.clone();
  const rings = Array.from({ length: rows + 1 }, (_, r) => {
    const t = r / rows;
    const way = path(Math.min(t + 0.02, 1)).sub(path(Math.max(t - 0.02, 0))).normalize();
    across = across.clone().addScaledVector(way, -across.dot(way)).normalize();
    const over = way.clone().cross(across);
    return Array.from({ length: sides }, (_, s) => {
      const angle = (s / sides) * Math.PI * 2;
      const groove = Math.sin(angle * 5 + phase + t * 3) * 0.5 + Math.sin(angle * 3 - phase + t * 7) * 0.5;
      const wart = Math.sin(angle * 4 + t * 90 + phase) * Math.sin(t * 61 + angle * 2 + phase * 2);
      const own = rough(t);
      const far = thick(t) * (1 + own * (0.075 * groove + 0.09 * wart));
      const p = path(t).addScaledVector(across, Math.cos(angle) * far * wide(t)).addScaledVector(over, Math.sin(angle) * far);
      const light = 1 + own * 0.35 * groove;
      const tone = (i: 0 | 1 | 2) => mix(BARK[i], TIP[i], pale(t)) * light;
      tints.set(p, [tone(0), tone(1), tone(2)]);
      return p;
    });
  });
  skin.loft(rings, { crease: 80, tint: (p) => tints.get(p) ?? BARK });
}

/** The burr: the rough ring between antler and head. */
function addBurr(skin: Skin, { at, way, flat, r, sides, phase }: { at: V3; way: V3; flat: V3; r: number; sides: number; phase: number }): void {
  const [across, over] = [flat, way.clone().cross(flat)];
  const rows = [[-0.7, 0.85], [-0.3, 1.32], [0.1, 1.5], [0.45, 1.3], [0.7, 0.9]] as const;
  skin.loft(rows.map(([high, wide]) => Array.from({ length: sides }, (_, s) => {
    const angle = (s / sides) * Math.PI * 2;
    const far = r * (wide + (wide - 0.85) * 0.35 * Math.sin(angle * 7 + phase + high * 2));
    return at.clone().addScaledVector(way, high * r).addScaledVector(across, Math.cos(angle) * far).addScaledVector(over, Math.sin(angle) * far);
  })), { crease: 80, tint: () => [BARK[0] * 0.85, BARK[1] * 0.85, BARK[2] * 0.85] });
}

export function addAntlers(skin: Skin, stand: Stand, look: Antlers, detail: number, rng: Rng): void {
  if (look.size < 0.02) return;
  const few = detail < 0.5;
  const { size, palm } = look;
  const count = Math.round(look.tines);
  const thick = 0.034 * Math.sqrt(size * 0.75) * look.thick * (few ? 1.4 : 1);
  for (const left of [1, -1]) {
    const own = rng.fork(`side ${left}`);
    const near = (by: number) => 1 + own.range(-by, by);
    const [long, out, back] = [size * near(0.05), look.spread * near(0.09), look.curve * near(0.1)];
    const point = ([f, u, s]: P3) => stand.at.clone().addScaledVector(stand.fore, f * back * long).addScaledVector(stand.up, u * long).addScaledVector(stand.side, left * (s * out * long + stand.apart));
    const direction = ([f, u, s]: P3) => vec(0, 0).addScaledVector(stand.fore, f).addScaledVector(stand.up, u).addScaledVector(stand.side, left * s * out).normalize();
    const nodes = BEAM.map(([f, u, s], i) => point(i === 0 ? [f, u, s] : [f + own.range(-0.012, 0.012), u + own.range(-0.012, 0.012), s + own.range(-0.012, 0.012)]));
    const beam = (t: number) => along(nodes, t);
    // The hand of a fallow deer opens over the second tine.
    const hand = (t: number) => palm * smooth(0.36, 0.7, t) * smooth(1.04, 0.86, t);
    const radius = (t: number) => thick * mix(1, count > 1 ? 0.6 : 0.4, t) * (1 + 0.25 * smooth(0.08, 0, t)) * (1 - 0.35 * hand(t)) * Math.sqrt(Math.max(1 - smooth(0.86, 1.005, t), 0.004));
    const wide = (t: number) => 1 + hand(t) * (0.17 * long) / thick;
    const phase = own.range(0, 6);
    const sides = few ? 5 : detail < 1 ? 8 : 18;
    const flat = direction([1, 0.1, 0.12]);
    const first = beam(0.03).sub(beam(0)).normalize();
    addRod(skin, { path: beam, thick: radius, wide, flat, rows: few ? 7 : detail < 1 ? 16 : 54, sides, pale: (t) => 0.75 * smooth(0.72, 1, t) + 0.12 * t, rough: (t) => (detail < 1 ? 0 : 1 - 0.75 * smooth(0.3, 0.95, t)), phase });
    const level = flat.clone().addScaledVector(first, -flat.dot(first)).normalize();
    addBurr(skin, { at: beam(0.012), way: first, flat: level, r: thick * 1.15, sides: few ? 6 : detail < 1 ? 10 : 28, phase });
    const grow = (t0: number, way: V3, reach: number, share: number, bend: V3) => {
      const r0 = radius(t0) * share;
      const root = beam(t0);
      const start = beam(Math.min(t0 + 0.05, 1)).sub(root).normalize().lerp(way, 0.62).normalize();
      const path = (t: number) => root.clone().addScaledVector(start, reach * t * (1 - t) ** 1.5 * 0.55).addScaledVector(way, reach * t * mix(0.72, 1, t)).addScaledVector(bend, reach * t * t);
      // Thick where it leaves the beam, slender, and round at the point.
      addRod(skin, { path, thick: (t) => r0 * (0.8 * (1 - 0.72 * t ** 1.2) + 0.28 * smooth(0.28, 0, t)) * Math.sqrt(Math.max(1 - smooth(0.88, 1.004, t), 0.004)), wide: () => 1, flat: stand.side, rows: few ? 4 : detail < 1 ? 7 : 20, sides: few ? 4 : detail < 1 ? 6 : 12, pale: (t) => 0.12 + 0.88 * smooth(0.45, 0.95, t), rough: (t) => (detail < 1 ? 0 : 0.7 * smooth(0.6, 0.1, t)), phase: phase + t0 * 9 });
    };
    const curl = stand.up.clone().multiplyScalar(0.42).addScaledVector(stand.fore, -0.12).addScaledVector(stand.side, -left * 0.1);
    const crown = palm > 0.4 ? 2 : TINES.length;
    for (const [t, way, reach] of TINES.slice(0, Math.min(count - 1, crown))) {
      const fore = way[0] > 0 && t < 0.6;
      // Every pair is a little different, and the last tine of one side is often short.
      grow(clamp(t + own.range(-0.025, 0.025), 0.03, 0.93), direction([way[0] * near(0.1), way[1] * near(0.18), way[2] * near(0.3)]), reach * long * near(0.17), t > 0.6 ? 0.95 : 0.8, fore ? curl : curl.clone().multiplyScalar(0.3));
    }
    // Short points along the back edge of the hand.
    const points = palm > 0.4 ? Math.max(count - 3, 0) : 0;
    for (let i = 0; i < points; i++) {
      const t = mix(0.56, 0.93, points === 1 ? 0.5 : i / (points - 1)) + own.range(-0.012, 0.012);
      const edge = beam(t).addScaledVector(flat, -radius(t) * wide(t) * 0.72);
      const way = direction([-0.8, 0.25 + 0.75 * (i / points), 0.1]);
      const reach = long * mix(0.1, 0.17, own.range(0, 1)) * near(0.2);
      addRod(skin, { path: (u) => edge.clone().addScaledVector(way, reach * u).addScaledVector(stand.up, reach * 0.35 * u * u), thick: (u) => thick * 0.5 * (1 - 0.7 * u) * Math.sqrt(Math.max(1 - smooth(0.85, 1.004, u), 0.004)), wide: (u) => 1.7 - 0.7 * u, flat: stand.up, rows: few ? 3 : detail < 1 ? 5 : 12, sides: few ? 4 : detail < 1 ? 6 : 10, pale: (u) => 0.35 + 0.65 * smooth(0.3, 0.9, u), rough: () => 0, phase: i });
    }
  }
}
