/** Paths that bend in the wind, and thin straps along them: leaves, and pictures of heads. */
import * as MATHS from "../../../maths/index.ts";
import { framesOf, type Skin, type Tint } from "../../../kit/shape.ts";

type V3 = MATHS.Vector3;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);
export const dimmed = ([r, g, b]: Tint, by: number): Tint => [r * by, g * by, b * by];
export const UP: Readonly<V3> = new MATHS.Vector3(0, 1, 0);
export const flat = (angle: number, long = 1) => new MATHS.Vector3(Math.cos(angle) * long, 0, Math.sin(angle) * long);

/** A lean is a level arrow: where to, and how far from upright in radians. Leans of growth, weight and wind just add up. */
export function direction(lean: Readonly<V3>): V3 {
  const angle = Math.min(Math.hypot(lean.x, lean.z), 2.75);
  if (angle < 1e-5) return UP.clone();
  const out = Math.sin(angle) / Math.hypot(lean.x, lean.z);
  return new MATHS.Vector3(lean.x * out, Math.cos(angle), lean.z * out);
}

/** Grows step by step. No point goes under `floor`. */
export function grow(root: Readonly<V3>, long: number, steps: number, leanAt: (t: number) => V3, floor = 0.004): V3[] {
  const path = [root.clone()];
  for (let i = 1; i <= steps; i++) {
    const last = path[i - 1]!;
    const next = last.clone().addScaledVector(direction(leanAt((i - 0.5) / steps)), long / steps);
    if (next.y < floor && next.y < last.y) {
      // What reaches the ground goes on along it.
      const level = next.clone().sub(last).setY(0);
      next.copy(last).addScaledVector(level.lengthSq() < 1e-10 ? new MATHS.Vector3(1, 0, 0) : level.normalize(), long / steps).setY(floor);
    }
    path.push(next);
  }
  return path;
}

export interface Strap {
  path: readonly V3[];
  /** To one side of the strap at its foot. */
  across: Readonly<V3>;
  /** Half of its width in metres, from foot to tip. */
  half: (t: number) => number;
  /** How far it turns round itself, in radians. */
  twist?: number;
  tint: (t: number) => Tint;
  /** Where a point lies in the drawing: along, and from -1 to 1 across. */
  place: (t: number, side: number) => readonly [number, number];
  /** How much of the light comes from straight above, 0 to 1. */
  sky?: number;
  /** Mostly outwards, so leaves of one plant look like one soft body. */
  out: Readonly<V3>;
}

/** The light comes from the upper side of a leaf and round its edges, never from a flat card. */
export function addStrap(skin: Skin, { path, across, half, twist = 0, tint, place, out, sky = 0.45 }: Strap): void {
  const along = path[1]!.clone().sub(path[0]!).normalize();
  const face = along.clone().cross(across);
  if (face.lengthSq() < 1e-6) face.set(0, 0, 1);
  const rows = framesOf(path, face.normalize()).map(({ at, side, up, t }) => {
    const [cos, sin] = [Math.cos(twist * t), Math.sin(twist * t)];
    const flatSide = side.clone().multiplyScalar(cos).addScaledVector(up, sin);
    const top = up.clone().multiplyScalar(cos).addScaledVector(side, -sin);
    if (top.y < 0) top.negate();
    const wide = half(t);
    return [-1, 1].map((k) => ({
      at: at.clone().addScaledVector(flatSide, wide * k),
      normal: top.clone().multiplyScalar(0.6 * (1.45 - sky)).addScaledVector(UP, sky).addScaledVector(out, 0.35).addScaledVector(flatSide, 0.28 * k).normalize(),
      uv: place(t, k),
      tint: tint(t),
    }));
  });
  for (let i = 0; i + 1 < rows.length; i++) {
    const [a, b, c, d] = [rows[i]![0]!, rows[i]![1]!, rows[i + 1]![1]!, rows[i + 1]![0]!];
    for (const three of [[a, b, c], [a, c, d]] as const) {
      const [p, q, r] = three;
      skin.triangle([p.at, q.at, r.at], [p.uv, q.uv, r.uv], { normals: [p.normal, q.normal, r.normal], tints: [p.tint, q.tint, r.tint] });
    }
  }
}
