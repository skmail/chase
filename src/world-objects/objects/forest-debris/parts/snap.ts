/** The end of a broken branch: torn bark around wood that stands up in splinters, or a crumbly hollow end when it is rotten. */
import type { Rng } from "../../../kit/rng.ts";
import type { Frame, Skin, Tint } from "../../../kit/shape.ts";
import { addTorn, clamp, type Inside, mix, scaled, type V3 } from "./form.ts";

export interface Break {
  /** The last frame of the tube, and the way out of the wood. */
  frame: Frame;
  out: 1 | -1;
  /** The radius of the bark there. */
  reach: (angle: number) => number;
  sides: number;
  /** The part of the section that the wood fills, inside the bark. */
  fit: number;
  /** The edge of the bark, when the torn wood joins it, and the angle of its first point. Then a light mesh keeps both as one piece. */
  rim?: { points: readonly V3[]; turn: number };
  /** Where the torn wood begins in the limb. */
  inside: Inside;
  /** Length of the splinters in parts of the radius. */
  splinters: number;
  /** How slanting it broke. */
  slant: number;
  rot: number;
  tint: Tint;
}

/** How far the torn bark hangs over the end at each angle, in metres. The tube takes it for its last ring. */
export function raggedBark(radius: number, { splinters, room }: { splinters: number; room: number }, rng: Rng): (angle: number) => number {
  const [a, b, c] = [rng.range(0, 6), rng.range(0, 6), rng.range(0, 6)];
  // Not farther back than the ring before it, or the bark would fold.
  const most = Math.min(radius * mix(0.18, 0.55, clamp(splinters)), room * 0.6);
  return (angle) => most * (0.5 * Math.sin(angle + a) + 0.32 * Math.sin(angle * 3 + b) + 0.3 * Math.sin(angle * 5 + c));
}

/** So far the torn wood reaches back into the limb. */
export const deepOf = (radius: number, slant: number, rot: number): number => radius * (0.6 + slant * 1.55 + rot * 0.95);

/** An end that looks down has splinters only as far as the ground lets it. */
const roomBelow = (at: V3, axis: V3, radius: number): number => (axis.y < -0.05 ? Math.max(at.y + radius * 0.4, radius * 0.2) / -axis.y : Infinity);

/** The heights around the end: fibres break in bundles, with a notch between them. */
function bundles(sides: number, rng: Rng): number[] {
  const columns: number[] = [];
  while (columns.length < sides) {
    const high = rng.range(0, 1) ** 2.1;
    const wide = sides > 20 ? rng.int(1, 3) : 1;
    for (let k = 0; k < wide; k++) columns.push(high * rng.range(0.7, 1));
    columns.push(high * 0.35);
  }
  return columns.slice(0, sides);
}

/** The torn wood as a field of heights over the section, so it never folds over itself. */
export function addBreak(skin: Skin, { frame, out, reach, sides, fit, rim, inside, splinters, slant, rot, tint }: Break, rng: Rng): void {
  const { at, along, side, up } = frame;
  const axis = along.clone().multiplyScalar(out);
  const radius = [0, 1, 2, 3].reduce((sum, k) => sum + reach((k * Math.PI) / 2), 0) / 4;
  const long = Math.min(radius * mix(0.25, 2.1, splinters) * mix(1, 0.4, rot), roomBelow(at, axis, radius));
  const lean = rng.range(0, 6.3);
  const columns = bundles(sides, rng);
  const heightAt = (c: number, share: number, angle: number) => {
    // Some fibres broke together from the bark to the heart, others alone.
    const spike = mix(columns[c % sides]!, rng.range(0, 1) ** 2.4, share > 0.9 ? 0.15 : 0.6) * mix(0.6, 1, share);
    const crumbs = rot * radius * (rng.range(-0.25, 0.25) - 0.65 * (1 - share) ** 1.5);
    return radius * 0.12 + slant * radius * 1.5 * share * Math.cos(angle - lean) + spike * long + crumbs;
  };
  const angleOf = (c: number) => ((c % sides) / sides) * Math.PI * 2 + (rim?.turn ?? 0);
  const bent = inside.middle.clone().sub(at);
  const deep = Math.max(-bent.dot(axis), radius * 0.1);
  bent.addScaledVector(axis, deep);
  // Below the end the wood follows the limb, which bends and narrows there.
  const place = (c: number, share: number, high: number): V3 => {
    const [angle, sunk] = [angleOf(c), clamp(-high / deep)];
    const r = reach(angle) * fit * share * mix(1, inside.narrow, sunk);
    return at.clone().addScaledVector(bent, sunk).addScaledVector(side, Math.cos(angle) * r).addScaledVector(up, Math.sin(angle) * r).addScaledVector(axis, high);
  };
  const shares = sides > 15 ? [1, 0.84, 0.66, 0.46, 0.24] : sides > 7 ? [1, 0.68, 0.34] : sides > 4 ? [1, 0.5] : [1];
  const rings: V3[][] = [rim ? [...rim.points] : Array.from({ length: sides }, (_, c) => place(c, sides > 11 ? 0.92 : 0.76, -deep))];
  for (const share of shares) rings.push(Array.from({ length: sides }, (_, c) => place(c, share, heightAt(c, share, angleOf(c)))));
  const heart = at.clone().addScaledVector(axis, radius * mix(0.2, -0.65, rot) + long * 0.12);
  const light = (r: number, p: V3) => scaled(tint, r === 0 ? 0.5 : clamp(0.78 + (p.clone().sub(at).dot(axis) / (long + radius)) * 0.42, 0.5, 1.12));
  const tri = (a: V3, b: V3, c: V3, r: number) => {
    const three = out === 1 ? ([a, b, c] as const) : ([a, c, b] as const);
    addTorn(skin, three, axis, [light(r, three[0]), light(r, three[1]), light(r, three[2])]);
  };
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let c = 0; c < sides; c++) {
      const d = (c + 1) % sides;
      const [a, b, e, f] = [rings[r]![c]!, rings[r]![d]!, rings[r + 1]![d]!, rings[r + 1]![c]!];
      tri(a, b, e, r);
      tri(a, e, f, r);
    }
  }
  const last = rings.at(-1)!;
  for (let c = 0; c < sides; c++) tri(last[c]!, last[(c + 1) % sides]!, heart, rings.length);
}

/** Single long shards that stand out of the torn wood. */
export function addShards(skin: Skin, { frame, out, reach, splinters, slant, tint }: Break, count: number, rng: Rng): void {
  const { at, along, side, up } = frame;
  const axis = along.clone().multiplyScalar(out);
  for (let i = 0; i < count; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = reach(angle);
    const outward = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));
    const root = at.clone().addScaledVector(outward, radius * rng.range(0.3, 0.68)).addScaledVector(axis, -radius * (0.5 + slant * 0.9));
    const way = axis.clone().addScaledVector(outward, rng.range(-0.05, 0.22)).normalize();
    const long = Math.min(radius * (0.9 + slant * 0.7 + rng.range(1.2, 2.8) * splinters), roomBelow(at, axis, radius) + radius * (0.5 + slant * 0.9));
    const wide = radius * rng.range(0.13, 0.24);
    const across = outward.clone().cross(way).normalize();
    const bow = outward.clone().multiplyScalar(long * rng.range(-0.06, 0.08));
    const ring = (t: number, w: number): [V3, V3, V3] => {
      const middle = root.clone().addScaledVector(way, long * t).addScaledVector(bow, t * t);
      return [middle.clone().addScaledVector(across, w), middle.clone().addScaledVector(outward, w * 0.55), middle.clone().addScaledVector(across, -w * 0.8).addScaledVector(outward, -w * 0.3)];
    };
    const [foot, middle, tip] = [ring(0, wide), ring(0.62, wide * 0.7), root.clone().addScaledVector(way, long).add(bow)];
    const shade = scaled(tint, rng.range(0.85, 1.1));
    for (let k = 0; k < 3; k++) {
      const n = (k + 1) % 3;
      addTorn(skin, [foot[k]!, foot[n]!, middle[n]!], axis, [shade, shade, shade]);
      addTorn(skin, [foot[k]!, middle[n]!, middle[k]!], axis, [shade, shade, shade]);
      addTorn(skin, [middle[k]!, middle[n]!, tip], axis, [shade, shade, shade]);
    }
  }
}
