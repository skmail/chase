/** The face of horse, zebra and donkey: eyes, nostrils and mouth. */
import type { Skin, Tint } from "../shape.ts";
import { addEye, addMouth, addRim, around, lit, type Outline, spotsAround } from "./face.ts";
import { mix, smooth, type V3 } from "./skin.ts";
import type { Animal } from "./species.ts";

/** The colour of their eyes. */
export const EQUINE_EYE = "#38271b";

export function addEquineFace(coat: Skin, eye: Skin, animal: Animal, skinTint: (key: number, level?: number) => Tint, detail: number, exaggeration: number): void {
  const { species, scale, build, headKey } = animal;
  const size = build.headSize * scale;
  const sides = Math.max(Math.round(34 * detail), 6);
  const level = Math.cos(species.eye.turn);
  for (const left of [1, -1]) {
    addEye(coat, eye, animal, left, { size: (1 + exaggeration * 0.7) * size, fur: skinTint(headKey(species.eye.at), level), sides });

    const key = headKey(0.89);
    const lip = skinTint(key, level);
    const onNose = around(animal, key, Math.PI - left * 0.82, left);
    const [tall, wide] = [0.0176 * size, 0.0098 * size];
    // A nostril is a comma that lies back: wide and round in front, narrow where it curls up.
    const hole: Outline = (c, s) => {
      const [a, b] = [c * tall, -s * wide * (1 + 0.42 * c) + c * c * wide * 0.35];
      return [a * 0.72 - b * 0.7, -a * 0.7 - b * 0.72];
    };
    const n = size * 0.001;
    addRim(coat, onNose, hole, [
      { size: 2, high: -2 * n, low: -2 * n, tint: lip },
      { size: 1.62, high: 1.6 * n, low: 1.6 * n, tint: lip },
      { size: 1.32, high: 4.6 * n, low: 4 * n, tint: lit(lip, 0.96) },
      { size: 1.12, high: 5.6 * n, low: 4.8 * n, tint: lit(lip, 0.8) },
      { size: 0.98, high: 4.6 * n, low: 4 * n, tint: lit(lip, 0.42) },
      { size: 0.84, high: 1.8 * n, low: 1.8 * n, tint: lit(lip, 0.1) },
      { size: 0.5, high: 1.2 * n, low: 1.2 * n, tint: lit(lip, 0.05) },
      { size: 0.12, high: 1.2 * n, low: 1.2 * n, tint: lit(lip, 0.05) },
    ], sides, left);
  }
  if (detail >= 0.5) addMouth(coat, animal, skinTint(headKey(0.9), species.mouth.level), size);
}

const blend = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** The place of an eye and its axes: along the opening to the nose, and up. For marks of the coat around it. */
export function eyeFrame(animal: Animal, left: number): { middle: V3; along: V3; up: V3 } {
  const { species: { eye }, headKey, scale } = animal;
  const on = around(animal, headKey(eye.at), Math.PI - left * eye.turn, left, true);
  const middle = on(0, 0, 0);
  const [ahead, above] = [on(0.01 * scale, 0, 0).sub(middle).normalize(), on(0, 0.01 * scale, 0).sub(middle).normalize()];
  const [c, s] = [Math.cos(eye.roll ?? 0), Math.sin(eye.roll ?? 0)];
  return { middle, along: ahead.clone().multiplyScalar(c).addScaledVector(above, s), up: above.multiplyScalar(c).addScaledVector(ahead, -s) };
}

export interface CalmFace {
  /** The colour of the coat at a section and an angle: lids and lips take it, so marks run up to them. */
  at: (key: number, angle: number) => Tint;
  /** The bare edge of the lids, and the darkest colour in nostril and mouth. */
  rim: Tint;
  /** The skin under the eye. */
  under: Tint;
  /** The size of the nostrils against those of a zebra. */
  nostril?: number;
  detail: number;
  exaggeration: number;
}

/** A face without rings: a dark ball that fills an almond between thin lids, a fold over it, soft nostrils like commas, and the line of the mouth. */
export function addCalmFace(coat: Skin, eye: Skin, animal: Animal, look: CalmFace): void {
  const { scale, build } = animal;
  const size = build.headSize * scale;
  const sides = Math.max(Math.round(44 * look.detail), 6);
  for (const left of [1, -1]) {
    addAlmond(coat, eye, animal, left, (1 + look.exaggeration * 0.7) * size, { ...look, sides });
    addComma(coat, animal, left, size, { ...look, sides });
  }
  if (look.detail >= 0.5) addMouth(coat, animal, lit(look.rim, 1.6), size * 0.75);
}

function addAlmond(coat: Skin, eye: Skin, animal: Animal, left: number, big: number, { at, rim, under, sides }: CalmFace & { sides: number }): void {
  const { species: { eye: shape }, spine, headKey } = animal;
  const [key, angle] = [headKey(shape.at), Math.PI - left * shape.turn];
  const [long, high] = [shape.long * big, shape.high * big];
  const spots = spotsAround(animal, key, angle, left);
  const [c0, s0] = [Math.cos(shape.roll ?? 0), Math.sin(shape.roll ?? 0)];
  const spot = (x: number, y: number) => spots(x * c0 - y * s0, x * s0 + y * c0);
  const out = spine.normal(key, angle);
  const middle = spine.at(key, angle);
  // The ball is one cap for lids and eye, measured from the middle and not from the skin, so it is round.
  const cap = (x: number, y: number) => long * (0.4 * Math.sqrt(Math.max(1 - (x / (long * 1.45)) ** 2 - (y / (long * 1.2)) ** 2, 0)) - 0.16);
  const onBall = (x: number, y: number, lift: number) => {
    const p = spine.at(...spot(x, y));
    return p.addScaledVector(out, middle.clone().sub(p).dot(out) * 0.75 + cap(x, y) + lift);
  };
  // The upper lid is the higher arch. The corner to the nose is drawn out and lies lower.
  const opening = (turn: number): [number, number] => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return [c * long * (c > 0 ? 1.12 : 1), (s > 0 ? 1.08 * s ** 0.9 : -0.8 * (-s) ** 1.15) * high - (c > 0 ? c * c * high * 0.22 : 0)];
  };
  const turns = Array.from({ length: sides }, (_, i) => (i / sides) * Math.PI * 2 * left);
  const tints = new Map<V3, Tint>();
  const dyed = (p: V3, tint: Tint) => {
    tints.set(p, tint);
    return p;
  };
  const rings = sides > 10 ? [0.34, 0.3, 0.26, 0.22, 0.18, 0.14, 0.1, 0.06, 0.025, 0, -0.05] : [0.34, 0.12, 0];
  coat.loft(rings.map((far) => turns.map((turn) => {
    const [x0, y0] = opening(turn);
    const [x, y] = [x0 + Math.cos(turn) * far * long, y0 + Math.sin(turn) * far * long];
    const upper = smooth(-0.25, 0.5, Math.sin(turn));
    const spotHere = spot(x, y);
    const lid = onBall(x, y, long * (far < 0 ? 0 : 0.055));
    // Over the lid is a crease, and over the crease a soft fold.
    const fold = long * mix(0.015, 0.045 * smooth(0.2, 0.26, far), upper) * smooth(0.34, 0.27, far);
    const skin = spine.at(...spotHere, far > 0.33 ? -0.03 * long : fold);
    const p = lid.lerp(skin, smooth(mix(0.05, 0.08, upper), 0.22, far));
    const fur = at(...spotHere);
    const front = smooth(0.75, 1, Math.cos(turn));
    const edge = mix(mix(0.17, 0.07, upper), 0.24, front);
    const bare = blend(rim, under, smooth(edge * 0.4, edge, far));
    const tint = blend(bare, fur, smooth(edge, edge + mix(mix(0.14, 0.08, upper), 0.1, front), far));
    return dyed(p, lit(tint, 1 - 0.3 * upper * smooth(0.1, 0.2, far) * smooth(0.32, 0.24, far)));
  })), { crease: 80, ends: [false, false], tint: (p) => tints.get(p as V3) ?? rim });

  const rows = sides > 10 ? [1.08, 0.96, 0.84, 0.72, 0.6, 0.48, 0.36, 0.24, 0.12, 0.04] : [1.05, 0.5];
  eye.loft(rows.map((r) => turns.map((turn) => {
    const [x0, y0] = opening(turn);
    const [x, y] = [x0 * r, y0 * r];
    const [u, v] = [x / long, y / high];
    // Dark brown, nearly black in the level pupil and under the upper lid, with the pale sky in its upper half.
    const pupil = 1 - smooth(0.7, 1.25, Math.hypot(u / 0.5, v / 0.42));
    const base = mix(mix(0.36, 0.12, smooth(0.55, 0.95, Math.abs(u))), 0.08, pupil) * (1 - 0.75 * smooth(0.45, 1, v));
    const sky = 0.5 * (1 - smooth(0.1, 0.6, Math.hypot((u + 0.1) * 0.8, v - 0.38))) + 1.5 * (1 - smooth(0.04, 0.15, Math.hypot(u + 0.24, (v - 0.42) * 0.6)));
    return dyed(onBall(x, y, 0), [base + sky * 1.1, base * 1.05 + sky * 1.8, base * 1.15 + sky * 2.8]);
  })), { crease: 80, ends: [false, true], tint: (p) => tints.get(p as V3) ?? [0.12, 0.12, 0.12] });
}

/** A nostril: round and wide in front, with a tail that curls up and back. Its edge is soft and hardly stands out. */
function addComma(coat: Skin, animal: Animal, left: number, size: number, { at, rim, nostril = 1, sides }: CalmFace & { sides: number }): void {
  const { spine, headKey } = animal;
  const [key, angle] = [headKey(0.9), Math.PI - left * 1];
  const spots = spotsAround(animal, key, angle, left);
  const [tall, wide] = [0.0145 * size * nostril, 0.0078 * size * nostril];
  const outline = (c: number, s: number): [number, number] => {
    const [a, b] = [c * tall, -s * wide * (1 - 0.45 * c) + c * c * wide * (c > 0 ? 0.75 : 0.15)];
    return [-a * 0.62 + b * 0.78, a * 0.78 + b * 0.62];
  };
  const tints = new Map<V3, Tint>();
  const unit = size * 0.001;
  // Size against the hole, how far it stands out, and how dark it is.
  const rings = ([[1.95, -1, 0], [1.75, 0.2, 0], [1.55, 0.8, 0.05], [1.36, 1.3, 0.15], [1.2, 1.5, 0.3], [1.07, 1.3, 0.55], [0.96, 1.3, 0.72], [0.84, 0.7, 0.92], [0.55, 0.5, 1], [0.12, 0.5, 1]] as const).filter((_, i) => sides > 10 || i % 3 === 0);
  coat.loft(rings.map(([by, lift, dark]) => Array.from({ length: sides }, (_, i) => {
    const turn = (i / sides) * Math.PI * 2 * left;
    const [x, y] = outline(Math.cos(turn), Math.sin(turn));
    const where = spots(x * by, y * by);
    const p = spine.at(...where, lift * unit);
    tints.set(p, blend(at(...where), lit(rim, 0.25), dark));
    return p;
  })), { crease: 80, ends: [false, true], tint: (p) => tints.get(p as V3) ?? lit(rim, 0.25) });
}
