/** Cones: scales in two crossing spirals around a core. Dry ones stand open, and squirrels leave only stubs with a tuft at the tip. */
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { clamp, ease, Form, mix, scaled, type V3, v3 } from "./form.ts";
import { headingOf } from "./litter.ts";
import { type Pile, type Places, shareOf } from "./pile.ts";
import { type ConeKind, type Spec, steps } from "./spec.ts";

const KINDS: readonly ConeKind[] = ["pine", "spruce", "larch"];
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

interface ConeShape {
  long: number;
  radius: number;
  scales: number;
  /** Width of a scale at its tip, in parts of the radius, and its thickness there. */
  wide: number;
  thick: number;
  /** Angle from the axis when closed and when open, in degrees. */
  shut: number;
  open: number;
  /** 0 is widest at the foot, 1 is as wide everywhere. */
  even: number;
  /** A square end with a thick shield, or a thin round one. */
  shield: number;
}
const SHAPES: Record<ConeKind, ConeShape> = {
  pine: { long: 0.056, radius: 0.0225, scales: 84, wide: 0.56, thick: 0.17, shut: 30, open: 84, even: 0.25, shield: 1 },
  spruce: { long: 0.12, radius: 0.019, scales: 96, wide: 0.95, thick: 0.075, shut: 15, open: 48, even: 0.85, shield: 0 },
  larch: { long: 0.034, radius: 0.0125, scales: 46, wide: 0.86, thick: 0.07, shut: 20, open: 50, even: 0.55, shield: 0 },
};

/** The outline from the foot to the tip, in parts of the radius. */
const outlineAt = (t: number, even: number) => Math.sin(Math.PI * clamp(mix(0.2, 0.1, even) + t * mix(0.74, 0.84, even))) ** mix(0.85, 0.45, even);

interface Cone {
  at: V3;
  /** To its tip, to its side, and up. */
  axis: V3;
  side: V3;
  up: V3;
  shape: ConeShape;
  tint: Tint;
}
const placeOn = ({ at, axis, side, up }: Cone, along: number, angle: number, reach: number): V3 =>
  at.clone().addScaledVector(axis, along).addScaledVector(side, Math.cos(angle) * reach).addScaledVector(up, Math.sin(angle) * reach);

interface Scale {
  root: V3;
  /** Along the scale, across it, and its upper side. */
  way: V3;
  across: V3;
  face: V3;
  long: number;
  wide: number;
  thick: number;
  shield: number;
}
/** From the root to the rim: how far, how wide, how thick, how far the end turns up, and how light. Pine scales end in a thick shield. */
const [SHIELD, PAPER] = [
  [[0, 0.3, 0.4, 0, 0.3], [0.62, 0.82, 0.55, 0, 0.45], [0.9, 1, 1, 0.06, 1.2], [1.04, 0.52, 0.62, 0.02, 1.05]],
  [[0, 0.3, 0.9, 0, 0.22], [0.55, 0.96, 1, 0.02, 0.34], [0.84, 0.98, 0.9, 0.1, 0.92], [1, 0.5, 0.6, 0.17, 1.5]],
] as const;

/**
 * A scale as a bent sheet with a round end, and the face of this end. One sees the dark lower side through it from behind, and a light mesh keeps it
 * whole because it stays open below. Each row: how far, how wide, how high its middle stands, how round, how far it turns up, and how light.
 */
const SHEETS = {
  // The end is a swollen shield with a ridge across it.
  shield: { columns: [1, 0.72, 0, -0.72, -1], rows: [[0, 0.3, 0.2, 0, 0, 0.26], [0.6, 0.84, 0.34, 0.05, 0, 0.42], [0.93, 1, 0.42, 0.2, 0.05, 1.12], [1.06, 0.94, -0.12, 0.2, 0.03, 1.34], [0.95, 0.8, -0.66, 0.16, 0.02, 0.72]] },
  // Thin as paper, with a pale rim.
  paper: { columns: [1, 0.86, 0.5, 0, -0.5, -0.86, -1], rows: [[0, 0.34, 0.6, 0, 0, 0.24], [0.52, 0.94, 0.8, 0.08, 0.01, 0.4], [0.98, 1, 0.5, 0.4, 0.1, 1.24], [1, 0.97, -0.7, 0.4, 0.09, 1.45]] },
} as const;
function addSheet(skin: Skin, { root, way, across, face, long, wide, thick, shield }: Scale, tint: Tint): void {
  const { columns, rows } = shield > 0.5 ? SHEETS.shield : SHEETS.paper;
  const form = new Form();
  const [u, v, n] = [root.x * 9, root.z * 9, columns.length];
  let deep = 0;
  for (const [r, [far, w, high, round, lift, light]] of rows.entries()) {
    if (r > 0) deep += Math.hypot((far - rows[r - 1]![0]) * long, Math.max(0, rows[r - 1]![2] - high) * thick);
    for (const x of columns) {
      const reach = (far - round * (1 - Math.sqrt(1 - x * x))) * long;
      const side = (x * w * wide) / 2;
      const middle = high * thick * (1 - x * x * 0.85) + lift * long;
      form.point(root.clone().addScaledVector(way, reach).addScaledVector(across, side).addScaledVector(face, middle), u + side, v + deep - far * long + reach, scaled(tint, light));
    }
  }
  for (let r = 0; r + 1 < rows.length; r++) for (let c = 0; c + 1 < n; c++) form.quad(r * n + c, r * n + c + 1, (r + 1) * n + c + 1, (r + 1) * n + c);
  form.addTo(skin);
}

function addScale(skin: Skin, { root, way, across, face, long, wide, thick, shield }: Scale, rows: number, tint: Tint): void {
  const all = shield > 0.5 ? SHIELD : PAPER;
  const picked = rows > 3 ? all : [all[0], all[2], all[3]];
  const rings = picked.map(([far, w, h, lift]) => {
    const middle = root.clone().addScaledVector(way, far * long).addScaledVector(face, lift * long);
    const [x, y] = [(w * wide) / 2, (h * thick) / 2];
    // Rounder below than above, as a spoon.
    return [middle.clone().addScaledVector(across, x), middle.clone().addScaledVector(face, y * 0.8), middle.clone().addScaledVector(across, -x), middle.clone().addScaledVector(face, -y * 1.3)];
  });
  const last = rings.length - 1;
  skin.loft(rings, { crease: shield > 0.5 ? 58 : 80, ends: [false, true], shift: [root.x * 9, root.z * 9], tint: (_, t) => scaled(tint, picked[Math.round(t * last)]![4]) });
}

interface Fit {
  /** The core, and where the scale starts on it, as distances from the axis. */
  core: number;
  foot: number;
  /** From the axis, in radians. */
  lean: number;
  length: number;
  /** How far its tip is from the axis. */
  reach: number;
}
/** The scale at a place from the foot to the tip. Closed ones lie close, so the core below them is thicker. */
function fitAt(t: number, { long, radius, even, shut, open, shield }: ConeShape, opened: number, turn = 0): Fit {
  // The scales at both ends stay closed longer.
  const opening = opened * mix(1, 0.45, ease(0.6, 1, t)) * mix(0.75, 1, ease(0, 0.15, t));
  // The first shields of a pine cone stand out to all sides and cover its foot.
  const lean = ((mix(mix(shut, open, opening), 82, shield * (1 - ease(0, 0.2, t))) + turn) * Math.PI) / 180;
  const far = radius * outlineAt(t, even);
  // At the foot the core is as thin as the stalk, and at the tip it ends in a point, so scales cover both.
  const core = far * mix(0.8, 0.42, opened) * mix(0.42, 1, ease(0, 0.16, t)) * mix(1, 0.3, ease(0.8, 1, t));
  const foot = core * 0.76;
  const length = Math.min(Math.max(far - foot, radius * 0.15) / Math.max(Math.sin(lean), 0.3), radius * 1.75, long * 0.3);
  return { core, foot, lean, length, reach: foot + length * Math.sin(lean) };
}

function addCone(skin: Skin, cone: Cone, s: Spec, rng: Rng): void {
  const { axis, shape, tint } = cone;
  const { long, radius, thick, wide, shield } = shape;
  const rows = steps(s.detail, 9, 4);
  const profile = Array.from({ length: rows }, (_, i) => [fitAt(i / (rows - 1), shape, s.coneOpen).core, long * (0.03 + (0.93 * i) / (rows - 1))] as const);
  skin.lathe(cone.at.clone(), axis, [[0, 0], ...profile, [0, long * 0.985]], { sides: steps(s.detail, 9, 5), up: cone.up, tint: () => scaled(tint, 0.4) });
  // A piece of the stalk at the foot.
  skin.tube([cone.at.clone().addScaledVector(axis, long * 0.05), cone.at.clone().addScaledVector(axis, -long * 0.03), cone.at.clone().addScaledVector(axis, -long * 0.06).addScaledVector(cone.up, radius * 0.08)], radius * 0.15, { sides: steps(s.detail, 10, 5), tint: () => scaled(tint, 0.6) });
  const count = steps(s.detail, shape.scales, Math.round(shape.scales * 0.22));
  const grown = Math.sqrt(shape.scales / count);
  for (let i = 0; i < count; i++) {
    const even = (i + 0.5) / count;
    // Small shields stand closer at the foot and at the tip.
    const t = mix(even, ease(0, 1, even), mix(0.3, 0.72, shield));
    const angle = i * GOLDEN;
    const { foot, lean, length } = fitAt(t, shape, clamp(s.coneOpen * rng.range(0.9, 1.1)), rng.range(-3, 3));
    const out = placeOn(cone, 0, angle, 1).sub(cone.at);
    const root = placeOn(cone, long * (0.032 + 0.9 * t), angle, foot);
    const way = axis.clone().multiplyScalar(Math.cos(lean)).addScaledVector(out, Math.sin(lean));
    const isEaten = rng.chance(s.coneEaten) && t < mix(1.05, 0.82, s.coneEaten);
    const across = axis.clone().cross(out).normalize();
    const size = clamp(outlineAt(t, shape.even), 0.42) * grown;
    const scale: Scale = {
      root, way, across, face: way.clone().cross(across).normalize(), long: length * (isEaten ? rng.range(0.25, 0.5) : rng.range(0.94, 1.06)),
      wide: radius * wide * size * (isEaten ? 0.55 : 1), thick: radius * thick * mix(size, 1, 0.4), shield,
    };
    const own = scaled(tint, rng.range(0.84, 1.14));
    if (s.strands) addSheet(skin, scale, own);
    else addScale(skin, scale, steps(s.detail, 4, 3), own);
  }
}

/** A cone rolls until it lies flat, and does not lean on another one. */
function flattest(pile: Pile, { x, z }: { x: number; z: number }, long: number, wish: number): V3 {
  const ways = [0, 0.5, -0.5, 1, -1, 1.5].map((turn) => {
    const way = v3(Math.cos(wish + turn), 0, Math.sin(wish + turn));
    const highs = [-0.45, -0.25, 0, 0.25, 0.45].map((t) => pile.height(x + way.x * long * t, z + way.z * long * t));
    return { way, lean: Math.abs(Math.max(highs[0]!, highs[1]!) - Math.max(highs[3]!, highs[4]!)) + Math.max(...highs) * 0.3 };
  });
  return ways.reduce((best, one) => (one.lean < best.lean - long * 0.03 ? one : best)).way;
}

export function addCones(skin: Skin, s: Spec, places: Places, pile: Pile): void {
  for (let i = 0; i < s.cones; i++) {
    const rng = s.rng.fork(`cone ${i}`);
    const kind = s.coneKind === "mixed" ? KINDS[i % KINDS.length]! : s.coneKind;
    const size = s.coneSize * rng.range(0.78, 1.16);
    const base = SHAPES[kind];
    // Open scales reach further out.
    const radius = base.radius * size * mix(0.82, 1.12, s.coneOpen);
    const shape = { ...base, long: base.long * size, radius };
    // Cones roll off each other. Only when no place is left do they lie on something.
    const [wide, share] = [Math.max(shape.long * 0.45, radius), shareOf(s.cones)];
    const spot = places.open(rng, wide, { share, high: 0.012 }) ?? places.free(rng, wide, share);
    const way = flattest(pile, spot, shape.long, headingOf(s, rng));
    const line = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => v3(spot.x, 0, spot.z).addScaledVector(way, (t - 0.5) * shape.long));
    // The scales give a little, and their tips go into the soft ground.
    const radii = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => mix(fitAt(t, shape, s.coneOpen).reach, fitAt(t, shape, s.coneOpen).core, s.coneEaten * 0.8) * mix(0.95, 0.88, s.coneOpen));
    const { settle } = pile.rest(line, radii, way);
    for (const p of line) settle(p);
    pile.addRound(line, radii);
    const axis = line.at(-1)!.clone().sub(line[0]!).normalize();
    const turn = rng.range(0, 6.3);
    const flat = axis.clone().cross(v3(0, 1, 0)).normalize();
    const high = flat.clone().cross(axis);
    const side = flat.clone().multiplyScalar(Math.cos(turn)).addScaledVector(high, Math.sin(turn));
    const tone = rng.range(0.84, 1.14);
    addCone(skin, { at: line[0]!, axis, side, up: side.clone().cross(axis).negate(), shape, tint: [tone, tone, tone] }, s, rng.fork("scales"));
  }
}
