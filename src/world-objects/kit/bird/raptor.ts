/** What makes the head of a bird of prey: a hook of horn, a cere with nostrils, lips that run back under the eye, thin lids, and a brow that grows out of the skull. */
import { addRim, lit } from "../animal/face.ts";
import { curve, mix, smooth, type V3 } from "../animal/skin.ts";
import type { Hold } from "../rig.ts";
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { feather, pointed } from "./feathers.ts";
import type { Bird, BodyRow, XY } from "./species.ts";

export interface RaptorSkins {
  /** The horn, the waxy skin of cere and lips, the skin under the feathers, and the feathers. */
  smooth: Skin;
  flesh: Skin;
  plumage: Skin;
  feathers: Skin;
}
export interface RaptorLook {
  billLength: number;
  bill: Tint;
  cere: Tint;
  /** The feathers around the eye. */
  brow: Tint;
  /** The same on bare skin. */
  ring: Tint;
  holds: { head: Hold; jaw: Hold };
  detail: number;
  tile: number;
}

const between = (points: readonly XY[], t: number): XY => {
  const at = Math.min(Math.max(t, 0), 1) * (points.length - 1);
  const i = Math.min(Math.floor(at), points.length - 2);
  const p = (k: number) => points[Math.min(Math.max(i + k, 0), points.length - 1)]!;
  const own = (n: 0 | 1) => curve(p(-1)[n], p(0)[n], p(1)[n], p(2)[n], at - i);
  return [own(0), own(1)];
};

/** The skin of the head on one side, asked by the place on the photo: which section goes through it, and how high on that one it lies. */
function onSide({ species: { rows }, spine }: Bird, left: number): (x: number, y: number, lift: number) => V3 {
  const line = (key: number) => {
    const i = Math.min(Math.max(Math.floor(key), 0), rows.length - 2);
    const p = (k: number) => rows[Math.min(Math.max(i + k, 0), rows.length - 1)]!;
    const own = (end: 0 | 1, n: 0 | 1) => curve(p(-1)[end][n], p(0)[end][n], p(1)[end][n], p(2)[end][n], key - i);
    return { top: [own(0, 0), own(0, 1)], bottom: [own(1, 0), own(1, 1)] } as const;
  };
  return (x, y, lift) => {
    let [from, to] = [12, rows.length - 1];
    for (let n = 0; n < 18; n++) {
      const key = (from + to) / 2;
      const { top, bottom } = line(key);
      if ((top[1] - bottom[1]) * (x - bottom[0]) - (top[0] - bottom[0]) * (y - bottom[1]) > 0) from = key;
      else to = key;
    }
    const { top, bottom } = line(from);
    const [ux, uy] = [top[0] - bottom[0], top[1] - bottom[1]];
    const level = Math.min(Math.max((2 * ((x - bottom[0]) * ux + (y - bottom[1]) * uy)) / (ux * ux + uy * uy) - 1, -0.98), 0.98);
    return spine.at(from, Math.PI - left * Math.acos(level), lift);
  };
}

/** A place on the horn: `t` goes from its root to its end, and `angle` from the ridge around it. */
function hornAt(bird: Bird, rows: readonly BodyRow[], isUpper: boolean, billLength: number) {
  const root = bird.species.head.lower[0]![0][0];
  const line = (n: 0 | 1) => rows.map((row) => row[n]);
  const [tops, bottoms, halves] = [line(0), line(1), rows.map((row): XY => [row[2], 0])];
  return (t: number, angle: number, out = 0): V3 => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const [top, bottom] = [between(tops, t), between(bottoms, t)];
    const [ridge, edge] = isUpper ? [top, bottom] : [bottom, top];
    // The ridge is round, the sides are full, and the edge of the mouth turns in a little.
    const up = c > 0 ? c ** 0.92 : c * 0.1;
    const half = between(halves, t)[0] + out;
    const wide = half * Math.sign(s) * Math.abs(s) ** (c > 0 ? 0.9 : 0.55);
    const x = mix(edge[0], ridge[0], up);
    return bird.onHead(root + (x - root) * billLength, mix(edge[1], ridge[1], up) + out * c, wide);
  };
}

/** Where the cere ends: furthest ahead on the ridge, and in a bow back over the nostril. */
const cereEnd = (cere: number, angle: number) => cere * (1 - 0.3 * Math.sin(angle) ** 4 + 0.1 * Math.sin(angle) ** 2);

function addHorn({ smooth: horn, flesh }: RaptorSkins, bird: Bird, { billLength, bill, cere, holds, detail }: RaptorLook): void {
  const { upper, lower, nostril, cere: share = 0.2, size } = bird.species.head;
  const sides = Math.max(Math.round(28 * detail), 6);
  const angles = Array.from({ length: sides }, (_, i) => (i / sides) * Math.PI * 2);
  const steps = Math.max(Math.round(24 * detail), 5);
  for (const isUpper of [true, false]) {
    const on = hornAt(bird, isUpper ? upper : lower, isUpper, billLength);
    const tints = new Map<V3, Tint>();
    horn.follow = () => (isUpper ? holds.head : holds.jaw);
    horn.loft(Array.from({ length: steps + 1 }, (_, r) => angles.map((angle) => {
      const t = (r / steps) ** 0.9;
      const p = on(t, angle);
      // Darker at the edge of the mouth, paler to the end, where the horn is thin.
      const by = (0.86 + 0.12 * smooth(0.1, 0.7, t)) * (0.42 + 0.58 * smooth(-0.05, isUpper ? 0.14 : 0.25, Math.cos(angle)));
      tints.set(p, lit(bill, by));
      return p;
    })), { crease: 70, tint: (p) => tints.get(p as V3) ?? bill });
  }
  // The cere is a soft skin over the root of the horn, with a round lip where it ends.
  const on = hornAt(bird, upper, true, billLength);
  const rows = Math.max(Math.round(12 * detail), 2);
  const tints = new Map<V3, Tint>();
  flesh.follow = () => holds.head;
  flesh.loft(Array.from({ length: rows + 1 }, (_, r) => angles.map((angle) => {
    const u = r / rows;
    const thick = 0.0022 * size * (u < 0.75 ? 0.75 + 0.25 * smooth(0, 0.7, u) : Math.sqrt(Math.max(1 - ((u - 0.75) / 0.25) ** 2, 0)) * 1.25 - 0.25);
    const p = on(cereEnd(share, angle) * u, angle, thick);
    tints.set(p, lit(cere, (0.98 - 0.16 * smooth(0.9, 1, u)) * (0.45 + 0.55 * smooth(-0.05, 0.12, Math.cos(angle)))));
    return p;
  })), { crease: 80, ends: [false, false], tint: (p) => tints.get(p as V3) ?? cere });
  if (detail < 0.5) return;
  // The nostril: a slit with a soft rim, and dark inside.
  const middle = nostril;
  const ridgeAt = (x: number, y: number) => {
    const root = between(upper.map((row) => row[0]), 0)[0];
    const t = Math.min(Math.max((x - root) / (upper[2]![0][0] - root), 0), 1) * (2 / (upper.length - 1));
    const [top, bottom] = [between(upper.map((row) => row[0]), t), between(upper.map((row) => row[1]), t)];
    return [t, Math.acos(Math.min(Math.max((y - bottom[1]) / (top[1] - bottom[1]), 0.05), 1) ** (1 / 0.92))] as const;
  };
  for (const left of [1, -1]) {
    const rings = [[1.7, 0.0016], [1.35, 0.0031], [1.1, 0.0034], [0.92, 0.003], [0.7, 0.0026]] as const;
    const shades = new Map<V3, Tint>();
    flesh.loft(rings.map(([wide, out], n) => Array.from({ length: 16 }, (_, i) => {
      const turn = (i / 16) * Math.PI * 2;
      const [a, b] = [Math.cos(turn) * 0.0074 * wide, Math.sin(turn) * 0.0032 * wide];
      const [t, angle] = ridgeAt(middle[0] - (a * 0.85 + b * 0.5) * size, middle[1] + (b * 0.85 - a * 0.5) * -size);
      const p = on(t, angle * left, out * size);
      shades.set(p, lit(cere, [0.96, 0.98, 0.7, 0.16, 0.05][n]!));
      return p;
    })), { crease: 80, ends: [false, true], tint: (p) => shades.get(p as V3) ?? lit(cere, 0.05) });
  }
}

/** The lips: two soft edges from the horn to the corner of the mouth under the eye, with a dark line between them. */
function addLips({ flesh }: RaptorSkins, bird: Bird, { cere, holds, detail }: RaptorLook): void {
  const { gape, size } = bird.species.head;
  if (!gape || detail < 0.5) return;
  const count = detail === 1 ? 18 : 6;
  const last = gape.length - 1;
  const corner = gape[last]!;
  const jaw = holds.jaw[0]![0];
  flesh.follow = (p) => {
    const at = bird.onHead(...corner);
    const far = Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z) / at.distanceTo(bird.onHead(...gape[0]!));
    const t = isLower ? smooth(0.05, 0.95, far) : 0;
    return t <= 0 ? holds.head : t >= 1 ? holds.jaw : [[holds.head[0]![0], 1 - t], [jaw, t]];
  };
  let isLower = false;
  for (const left of [1, -1]) {
    const on = onSide(bird, left);
    for (const side of [1, -1]) {
      isLower = side < 0;
      const tints = new Map<V3, Tint>();
      flesh.loft(Array.from({ length: count + 1 }, (_, i) => {
        const t = i / count;
        const [x, y] = between(gape, t);
        const thin = mix(1, 0.62, t) * Math.sqrt(Math.max(1 - Math.max((t - 0.86) / 0.145, 0) ** 2, 0.01));
        const high = 0.0048 * size * thin * (isLower ? 1.25 : 1) * (1 + 0.7 * smooth(0.3, 0, t));
        // From the dark line up over the round edge to the feathers.
        return ([[0.03, -0.5, 0.1], [0.05, 0.25, 0.22], [0.14, 0.75, 0.62], [0.4, 1, 0.95], [0.72, 0.75, 1], [1.05, 0.2, 0.9], [1.25, -0.5, 0.75], [0.6, -0.9, 0.6]] as const).map(([up, out, by]) => {
          const p = on(x, y + side * up * high, out * (out < 0 && isLower ? 0.005 : 0.0036) * size * mix(thin, 1, 0.3));
          tints.set(p, lit(cere, by));
          return p;
        });
      }), { crease: 80, tint: (p) => tints.get(p as V3) ?? cere });
    }
  }
}

/** The ridge over the eye. In its section it rises slowly from the skull and falls steeply to the eye, and at both ends it goes to nothing. */
const RIDGE = [[0.0004, -0.5], [-0.0016, 0.12], [-0.0019, 0.5], [0.0004, 0.84], [0.005, 1], [0.011, 0.86], [0.018, 0.5], [0.026, 0.1], [0.032, -0.3], [0.014, -0.6]] as const;
function addBrow({ plumage, feathers }: RaptorSkins, bird: Bird, { brow: tint, holds, detail, tile }: RaptorLook, rng: Rng): void {
  const { brow = 0, ridge, size } = bird.species.head;
  if (!ridge || brow < 0.03) return;
  const count = detail === 1 ? 20 : 6;
  const tall = (t: number) => 0.0095 * brow * size * Math.sin(Math.PI * Math.min(Math.max(t, 0), 1) ** 0.95) ** 1.3 * mix(1, 0.5, t);
  plumage.follow = () => holds.head;
  feathers.follow = () => holds.head;
  for (const left of [1, -1]) {
    const on = onSide(bird, left);
    const place = (t: number, up: number, out: number) => {
      const [x, y] = between(ridge, t);
      return on(x, y + up * size, tall(t) * out);
    };
    plumage.loft(Array.from({ length: count + 1 }, (_, i) => RIDGE.map(([up, out]) => place(i / count, up * mix(0.35, 1, Math.min(tall(i / count) / 0.008, 1)), out))), { crease: 80, tint: () => tint });
    if (detail < 1) continue;
    // Small feathers from the forehead back, rows that lie on each other.
    for (const [row, [up, out]] of ([[0.0175, 0.52], [0.0085, 0.9], [0.0018, 0.93], [-0.0012, 0.5]] as const).entries()) {
      for (let n = 0; n < 22; n++) {
        const t = (n + 0.5 * (row % 2) + rng.range(-0.2, 0.2)) / 24.5 + 0.1;
        const long = mix(0.085, 0.14, t) * rng.range(0.8, 1.25);
        const slant = rng.range(-0.0012, 0.0022);
        const path = [0, 0.5, 1].map((k) => {
          const own = Math.min(t + long * k, 1.04);
          return place(own, up + slant + 0.0034 * k * (row > 1 ? 0.35 : 1), out).addScaledVector(normalOn(on, between(ridge, own)), (0.0004 + 0.0026 * mix(1, 0.3, own) * k * k * Math.min(tall(own) / (0.006 * size), 1)) * size * bird.scale);
        });
        const out3 = [0, 0.5, 1].map((k) => normalOn(on, between(ridge, Math.min(t + long * k, 1))));
        const shade = rng.range(0.86, 1.05);
        feather(feathers, path, out3, { kind: "contour", width: 0.0078 * size * bird.scale * rng.range(0.9, 1.15), arch: 0.1, tint: lit(tint, shade * (row === 3 ? 0.8 : 1)), tile, plain: true, taper: pointed }, rng);
      }
    }
  }
}
const normalOn = (on: (x: number, y: number, lift: number) => V3, [x, y]: XY): V3 => on(x, y, 0.01).sub(on(x, y, 0)).normalize();

/** Thin lids: a dark edge at the ball, and a narrow ring of bare skin that the feathers grow up to. */
export function addLids(flesh: Skin, on: (x: number, y: number, lift: number) => V3, big: number, { cere, ring }: RaptorLook, sides: number, left: number): void {
  const u = big * 0.1;
  const skin: Tint = [mix(ring[0], cere[0], 0.75), mix(ring[1], cere[1], 0.75), mix(ring[2], cere[2], 0.75)];
  addRim(flesh, on, (c, s) => [c * big * (c > 0 ? 1.06 : 0.98), s * big * 0.93], [
    { size: 1.36, high: -1 * u, low: -1 * u, tint: ring },
    { size: 1.24, high: 0.8 * u, low: 0.5 * u, tint: lit(skin, 0.8) },
    { size: 1.14, high: 2.2 * u, low: 1.5 * u, tint: skin },
    { size: 1.06, high: 2.4 * u, low: 1.6 * u, tint: lit(skin, 0.6) },
    { size: 1.0, high: 1.9 * u, low: 1.2 * u, tint: [0.02, 0.018, 0.016] },
    { size: 0.9, high: 0.2 * u, low: 0, tint: [0.012, 0.011, 0.01] },
  ], sides, left);
}

export function addRaptorFace(skins: RaptorSkins, bird: Bird, look: RaptorLook, rng: Rng): void {
  addHorn(skins, bird, look);
  addLips(skins, bird, look);
  addBrow(skins, bird, look, rng);
}
