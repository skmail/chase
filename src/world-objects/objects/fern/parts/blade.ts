/** The leaf of a fern, flat and without bend: ribs with leaflets, which may have leaflets of their own. */
import type { Rng } from "../../../kit/rng.ts";

export interface Cut {
  /** Width of the whole leaf as a part of its length. */
  wide: number;
  /** Where it is widest: 0 at its foot like bracken, 0.5 in the middle like lady fern. */
  widest: number;
  /** Leaflets on each side. */
  pairs: number;
  /** 0: each leaflet is one strap, 1: it is a feather itself. */
  feathered: number;
  /** How far the leaflets point to the tip, in radians. */
  swept: number;
}
/** Triangles in metres: along x, up y, across z, with a tint for each corner. */
export interface Flat {
  position: number[];
  color: number[];
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Length of the leaflets at a place of the leaf, 0 to 1. */
export function profile(t: number, widest: number): number {
  const top = Math.min(Math.max(widest, 0.04), 0.7);
  return t < top ? mix(0.42 + 0.4 * (1 - top), 1, Math.sin(((t / top) * Math.PI) / 2)) : Math.max(1 - ((t - top) / (1 - top)) ** 1.35, 0.03);
}

interface Leaflet {
  x: number;
  z: number;
  y: number;
  turn: number;
  long: number;
  half: number;
  bend: number;
  steps: number;
  tint: readonly number[];
}
/** One strap with a pointed end, a groove along its middle, and edges that turn down. */
function addLeaflet({ position, color }: Flat, { x, z, y, turn, long, half, bend, steps, tint }: Leaflet): void {
  const row = (i: number) => {
    const t = i / steps;
    const angle = turn + bend * t;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const w = half * (t < 0.3 ? 0.72 + 0.93 * t : Math.sqrt(Math.max(1 - ((t - 0.3) / 0.7) ** 2, 0)));
    const [mx, mz] = [x + cos * long * t, z + sin * long * t];
    const high = y - long * 0.1 * t * t;
    return [[mx + sin * w, high - w * 0.35, mz - cos * w], [mx, high, mz], [mx - sin * w, high - w * 0.35, mz + cos * w]] as const;
  };
  for (let i = 0; i < steps; i++) {
    const [a, b] = [row(i), row(i + 1)];
    for (const k of [0, 1] as const) {
      const side = k === 0 ? 0.93 : 1.05;
      for (const corner of [a[k], b[k], b[k + 1]!, a[k], b[k + 1]!, a[k + 1]!]) {
        position.push(...corner);
        color.push(tint[0]! * side, tint[1]! * side, tint[2]! * side);
      }
    }
  }
}

/** The leaf with all its leaflets, `long` metres from its foot at 0 along x. `fine` 0 leaves the feathers of the leaflets out. */
export function cutLeaf(cut: Cut, long: number, fine: number, rng: Rng): { green: Flat; ribs: Flat } {
  const [green, ribs]: [Flat, Flat] = [{ position: [], color: [] }, { position: [], color: [] }];
  const feathered = cut.feathered * (fine > 0 ? 1 : 0);
  const pairs = Math.max(Math.round(cut.pairs), 4);
  const reach = (long * cut.wide) / 2;
  addLeaflet(ribs, { x: 0, z: 0, y: long * 0.004, turn: 0, long: long * 0.985, half: long * 0.0042, bend: 0, steps: 10, tint: [1, 1, 1] });
  for (let i = 0; i < pairs * 2; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const t = (Math.floor(i / 2) + 0.35 + (side > 0 ? 0 : 0.35) + rng.range(-0.08, 0.08)) / pairs;
    const size = profile(t, cut.widest) * reach * rng.range(0.92, 1.05);
    const gap = long / pairs;
    const turn = side * (Math.PI / 2 - cut.swept * mix(0.55, 1.35, t) + rng.range(-0.05, 0.05));
    const young = 0.94 + 0.2 * t + rng.range(-0.07, 0.07);
    const tint = [young * 1.02, young, young * 0.94];
    const half = Math.min(gap * (fine > 0 ? mix(0.4, 0.5, feathered) : 0.62), size * 0.3);
    const strap = { x: t * long, z: 0, y: 0, turn, long: size, bend: -side * 0.18, steps: fine > 0 ? 6 : 2, tint };
    addLeaflet(green, { ...strap, half: half * mix(1, 0.2, feathered), y: -0.001 * long });
    if (feathered < 0.08) continue;
    addLeaflet(ribs, { ...strap, half: size * 0.007, y: long * 0.002, tint: [0.9, 1.05, 0.8] });
    const count = Math.max(Math.round((size / half) * 1.15), 3);
    for (let k = 0; k < count * 2; k++) {
      const s = (Math.floor(k / 2) + 0.5) / count;
      const way = k % 2 === 0 ? 1 : -1;
      const angle = turn - side * 0.18 * s;
      const shade = rng.range(0.93, 1.07);
      const along = Math.max(1 - s ** 1.8, 0.12) * half * mix(0.8, 1.12, feathered);
      addLeaflet(green, { x: strap.x + Math.cos(angle) * size * s, z: Math.sin(angle) * size * s, y: rng.range(0, 0.0015) * long, turn: angle + way * 1.12, long: along, half: Math.min(((size / count) * 0.41), along * 0.55), bend: -way * 0.3, steps: 4, tint: tint.map((value) => value * shade) });
    }
  }
  return { green, ribs };
}
