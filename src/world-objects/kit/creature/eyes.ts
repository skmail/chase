/** Eyes that lie in lids of clay: an almond is cut out of them, and behind it is a ball with an iris, a pupil and the light of the sky. */
import type { Clay, Slice } from "../clay.ts";
import type { Skin, Tint } from "../shape.ts";
import { mix, smooth, type V3 } from "../animal/skin.ts";
import type { HeadFrame } from "./frame.ts";

/** One eye: the middle of its ball, where it looks, the way to its outer corner, and up. */
export interface Eye {
  middle: V3;
  out: V3;
  along: V3;
  up: V3;
  radius: number;
  /** Half the width of the opening, and its height over and under the middle. */
  half: number;
  over: number;
  under: number;
}

const turned = (a: V3, b: V3, angle: number) => a.clone().multiplyScalar(Math.cos(angle)).addScaledVector(b, Math.sin(angle)).normalize();

/** The same eye on a head without lids: it lies on the skin like a button. */
export function onSkin(eye: Eye, clay: Clay, cm: number): Eye {
  const skin = clay.hit(eye.middle.clone().addScaledVector(eye.out, 6 * cm), eye.out.clone().negate(), 9 * cm);
  return { ...eye, middle: skin.addScaledVector(eye.out, -eye.radius * 0.6) };
}

export interface EyeLook {
  /** Between the middle of the face and the pupil, and the radius of the ball, in centimetres. */
  apart: number;
  ball: number;
  /** How far their fronts are before the zero of the head. */
  ahead?: number;
  /** How far it looks to the side and up, as parts of the way ahead. */
  aside: number;
  lift: number;
  /** Half the opening, and its height over and under the middle, in centimetres. */
  half: number;
  over: number;
  under: number;
  /** 0 is shut and 1 wide open. */
  open: number;
  /** How much the outer corner is higher, in radians. */
  slant: number;
}

/** Both eyes. Their fronts are at x = 0 (or `ahead`) and y = 0 of the head. */
export function eyePair(frame: HeadFrame, look: EyeLook): readonly [Eye, Eye] {
  const eye = (left: number): Eye => {
    const out = frame.way(1, look.lift, left * look.aside);
    const flat = frame.way(-look.aside, 0, left);
    const up = out.clone().cross(flat).multiplyScalar(-left).normalize();
    const radius = look.ball * frame.cm;
    const middle = frame.at(look.ahead ?? 0, 0, left * look.apart).addScaledVector(out, -radius);
    return { middle, out, along: turned(flat, up, look.slant), up: turned(up, flat, -look.slant), radius, half: look.half * frame.cm, over: look.over * frame.cm * look.open, under: look.under * frame.cm * mix(0.5, 1, look.open) };
  };
  return [eye(1), eye(-1)];
}

/** Lids so thick (in metres) on the balls of the eyes, with the opening. `cm` is a centimetre of the head. */
export function addLids(clay: Clay, eyes: readonly Eye[], cm: number, thick: number): void {
  for (const { middle, out, along, up, radius, half, over, under } of eyes) {
    // The bone makes room in front of the ball, and the lids lie round on it.
    const lid = radius + thick;
    clay.ball(middle.clone().addScaledVector(out, radius * 2.3), [radius * 1.08, radius * 1.08, radius * 1.08], { cut: true, melt: 0.35 * cm });
    clay.ball(middle, [lid, lid, lid], { melt: 0.35 * cm });
    // An almond is cut out of the lids: pointed at the nose, and lower there. The cut follows the ball, so no hollow opens at its ends.
    // On a small cat the corner stays open wide enough to be seen.
    const least = Math.max(0.05 * cm, 0.00028);
    const almond = Array.from({ length: 15 }, (_, i): Slice => {
      const t = -1.13 + (i / 14) * 2.17;
      const [high, low] = t < 0 ? [1 - (-t / 1.13) ** 1.9, 1 - (-t / 1.13) ** 1.7] : [(1 - (t / 1.04) ** 2.4) ** 0.75, (1 - (t / 1.04) ** 2.6) ** 0.7];
      const deep = Math.sqrt(radius ** 2 - (t * half) ** 2);
      return {
        at: middle.clone().addScaledVector(out, deep).addScaledVector(along, t * half).addScaledVector(up, (t < 0 ? -0.22 * t * t : 0.05 * t) * over),
        up, side: out, over: Math.max(high * over, least), under: Math.max(low * under, least), half: 0.55 * cm,
      };
    });
    clay.run(almond, { cut: true, melt: 0.16 * cm });
  }
}

/** The dark rim of the lids: 1 at the edge of the opening, 0 a few millimetres beside it. */
export function eyeRims(eyes: readonly Eye[], cm: number): (at: V3) => number {
  return (at) => {
    let most = 0;
    for (const { middle, along, up, out, radius, half, over, under } of eyes) {
      const rel = at.clone().sub(middle);
      if (rel.dot(out) < radius * 0.2 || rel.length() > radius * 1.8) continue;
      const [x, y] = [rel.dot(along), rel.dot(up)];
      const ring = Math.hypot(x / half, y / (y > 0 ? over : under));
      const gap = (ring - 1) * Math.min(half, over);
      most = Math.max(most, smooth(0.13 * cm, 0.03 * cm, gap));
      // The dark corner at the nose.
      most = Math.max(most, 0.9 * smooth(0.22 * cm, 0.08 * cm, Math.hypot((x + half * 1.2) * 0.6, y + under * 0.35)));
    }
    return most;
  };
}

/** The ball itself. `slit` 0 is a thin upright pupil and 1 a round one. The drawing of `eye` covers the ball once, so it repeats every `metres`: two radii. */
export function addEyeball(eye: Skin, white: Skin, { middle, out, along, up, radius: ball, half, over }: Eye, { slit, pupil = 1, shine = 1.1, detail, metres }: { slit: number; pupil?: number; /** How bright the sky in it is. */ shine?: number; detail: number; metres: number }): void {
  // A little more than the ball that the lids lie on, so no gap opens between them.
  const radius = ball * 1.035;
  const sides = Math.max(Math.round(44 * detail), 10);
  const iris = half * 1.1;
  // A narrow pupil keeps its height. A wide one is round. `pupil` makes the whole of it smaller.
  const [wide, tall] = [pupil * iris * mix(0.1, 0.62, slit), pupil * iris * mix(0.8, 0.66, slit)];
  const tints = new Map<V3, Tint>();
  const at = (x: number, y: number, lift = 0): V3 => middle.clone().addScaledVector(along, x).addScaledVector(up, y).addScaledVector(out, Math.sqrt(Math.max(radius ** 2 - x * x - y * y, 0)) + lift);
  const left = Math.sign(along.clone().cross(up).dot(out));
  const point = (r: number, i: number): V3 => {
    const turn = (i / sides) * Math.PI * 2 * left;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    // From 0 to 1 the pupil, a lens with two points; from 1 to 2 the iris; then the white, which the lids hide.
    const lens = [Math.sign(c) * Math.abs(c) ** mix(1.7, 1, slit) * wide, s * tall] as const;
    const [x, y] = r <= 1 ? [lens[0] * r, lens[1] * r] : r <= 2 ? [mix(lens[0], c * iris, r - 1), mix(lens[1], s * iris, r - 1)] : [c * mix(iris, radius * 0.985, r - 2), s * mix(iris, radius * 0.985, r - 2)];
    const p = at(x, y);
    const [far, height] = [Math.hypot(x, y) / iris, y / over];
    const inner = r <= 1.001 ? 0.012 : r > 2 ? 0.05 : mix(mix(0.95, 0.72, smooth(0.35, 0.8, far)), 0.05, smooth(0.9, 1, far)) * smooth(0.98, 1.12, r + 0.05);
    // The upper lid throws a soft shadow, and the lower part of the iris holds the light.
    const light = inner * mix(1.12, 0.34, smooth(-0.1, 1.05, height));
    const warm = r > 1 && r <= 2 ? smooth(0.75, 0.3, far) : 0;
    tints.set(p, [light * (1 + 0.12 * warm), light * (1 - 0.03 * warm), light * (1 - 0.25 * warm)]);
    return p;
  };
  const rows = detail > 0.4 ? [3, 2.15, 2, 1.9, 1.75, 1.55, 1.35, 1.18, 1.08, 1, 0.97, 0.5, 0.08] : [3, 2, 1.5, 1.05, 1, 0.1];
  const uv = (p: Readonly<V3>): readonly [number, number] => {
    const rel = p.clone().sub(middle);
    return [(rel.dot(along) / (radius * 2) + 0.5) * metres, (rel.dot(up) / (radius * 2) + 0.5) * metres];
  };
  const rings = rows.map((r) => Array.from({ length: sides }, (_, i) => point(r, i)));
  const face = (a: V3, b: V3, c: V3, skin = eye) => skin.triangle([a, b, c], [uv(a), uv(b), uv(c)], { normals: [a, b, c].map((p) => p.clone().sub(middle).normalize()), tints: [a, b, c].map((p) => tints.get(p)!) });
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const [a, b, c, d] = [rings[r]![i]!, rings[r]![j]!, rings[r + 1]![j]!, rings[r + 1]![i]!];
      face(a, b, c);
      face(a, c, d);
    }
  }
  const last = rings.at(-1)!;
  for (let i = 1; i + 1 < sides; i++) face(last[0]!, last[i]!, last[i + 1]!);
  if (detail < 0.4) return;
  // The sky in the wet eye: a soft window above, and a faint one below on the other side.
  const glint = (x: number, y: number, size: number, light: number) => {
    const count = 14;
    const ring = (s: number) => Array.from({ length: count }, (_, i) => at(x + Math.cos((i / count) * Math.PI * 2 * left) * size * s, y + Math.sin((i / count) * Math.PI * 2 * left) * size * s * 1.15, radius * 0.012));
    const [outer, inner] = [ring(1), ring(0.62)];
    for (const p of outer) tints.set(p, [light * 0.8, light * 0.88, light]);
    for (const p of inner) tints.set(p, [light * 0.95, light, light * 1.1]);
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      face(outer[i]!, outer[j]!, inner[j]!, white);
      face(outer[i]!, inner[j]!, inner[i]!, white);
      if (i > 0 && j > 0) face(inner[0]!, inner[i]!, inner[j]!, white);
    }
  };
  glint(iris * 0.3 * (along.z > 0 ? -1 : 1), over * 0.45, iris * 0.13, shine);
}
