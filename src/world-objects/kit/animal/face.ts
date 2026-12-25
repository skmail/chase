/** Ears, eyes with lids, and the line of the mouth. A nose has another form in every family, so it stays with the species. */
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { clamp, curve, mix, smooth, type V3 } from "./skin.ts";
import type { Animal, EyeShape } from "./species.ts";

export const lit = (tint: Tint, by: number): Tint => [tint[0] * by, tint[1] * by, tint[2] * by];

/** A rolled leaf: closed at the root, open to the front and the side, with a pointed tip. */
export function addEars(coat: Skin, { species: { ear }, spine, scale, build, headKey }: Animal, length: number, tint: Tint, detail: number, rng: Rng): void {
  const fine = detail < 1 ? 1 : (ear.fine ?? 1);
  const arc = detail < 0.5 ? 3 : detail < 1 ? 6 : 8 * fine + 1;
  const row = (i: number, k: 0 | 1) => ear.rows[Math.min(Math.max(i, 0), ear.rows.length - 1)]![k];
  const lines = Array.from({ length: (ear.rows.length - 1) * fine + 1 }, (_, n) => {
    const i = Math.floor(n / fine);
    return ([0, 1] as const).map((k) => curve(row(i - 1, k), row(i, k), row(i + 1, k), row(i + 2, k), n / fine - i)) as [number, number];
  });
  for (const left of [1, -1]) {
    const own = rng.fork(`ear ${left}`);
    const key = headKey(ear.at);
    const root = spine.at(key, Math.PI - left * ear.turn);
    const side = spine.section(key).side.clone().multiplyScalar(left);
    const nose = spine.at(headKey(0.6), Math.PI).sub(spine.at(headKey(0.1), Math.PI)).normalize();
    const up = side.clone().multiplyScalar(left).cross(nose).normalize();
    const back = build.age * 0.35 + own.range(-0.1, 0.1);
    const along = up.clone().addScaledVector(nose, ear.lean - back).addScaledVector(side, ear.aside + own.range(0, 0.08)).normalize();
    const open = nose.clone().addScaledVector(side, ear.open);
    open.addScaledVector(along, -open.dot(along)).normalize();
    const wide = open.clone().cross(along);
    const inner = new Set<V3>();
    const size = build.headSize * scale;
    const rings = lines.filter((_, i) => detail > 0.5 || i % 2 === 0).map(([t, w]) => {
      const at = root.clone().addScaledVector(along, t * length * size).addScaledVector(open, Math.max(t, 0) ** 2 * 0.014 * size);
      const point = (turn: number, deep: number, narrow: number) => at.clone().addScaledVector(wide, Math.cos(turn) * w * narrow * size).addScaledVector(open, Math.sin(turn) * w * deep * size);
      const outside = Array.from({ length: arc }, (_, i) => point(Math.PI * (1 + i / (arc - 1)), 1.05, 1));
      const inside = Array.from({ length: arc - 1 }, (_, i) => point(Math.PI * (2 - (i + 0.5) / (arc - 1)), 0.72, 0.8));
      for (const p of inside) inner.add(p);
      return [...outside, ...inside];
    });
    coat.loft(rings, { crease: 60, tint: (p) => lit(tint, inner.has(p as V3) ? 0.55 : 1) });
  }
}

/** A place on the skin: `x` metres towards the nose and `y` metres up from the middle, and how far it stands out. */
export type OnSkin = (x: number, y: number, lift: number) => V3;

/** The same as `around` with square axes, but it gives the section and the angle, to ask for the colour there. */
export function spotsAround({ spine }: Pick<Animal, "spine">, key: number, angle: number, left: number): (x: number, y: number) => readonly [key: number, angle: number] {
  const step = 0.05;
  const [ahead, above] = [spine.at(key + step, angle).sub(spine.at(key - step, angle)), spine.at(key, angle + left * step).sub(spine.at(key, angle - left * step))];
  const [long, over] = [ahead.length() / (2 * step), above.length() / (2 * step)];
  const slant = clamp(above.normalize().dot(ahead.normalize()), -0.9, 0.9);
  const rise = Math.sqrt(1 - slant * slant);
  return (x, y) => [key + (x - (y * slant) / rise) / long, angle + (left * y) / rise / over];
}

export function around({ spine }: Pick<Animal, "spine">, key: number, angle: number, left: number, square = false): OnSkin {
  const step = 0.05;
  const long = spine.at(key + step, angle).distanceTo(spine.at(key - step, angle)) / (2 * step);
  const over = spine.at(key, angle + step).distanceTo(spine.at(key, angle - step)) / (2 * step);
  if (square) {
    const ahead = spine.at(key + step, angle).sub(spine.at(key - step, angle)).normalize();
    const above = spine.at(key, angle + left * step).sub(spine.at(key, angle - left * step)).normalize();
    const slant = clamp(above.dot(ahead), -0.9, 0.9);
    const rise = Math.sqrt(1 - slant * slant);
    return (x, y, lift) => spine.at(key + (x - (y * slant) / rise) / long, angle + (left * y) / rise / over, lift);
  }
  return (x, y, lift) => spine.at(key + x / long, angle + (left * y) / over, lift);
}

interface Ring {
  /** Size against the outline, and how far it stands out over it (upper side) and below it (lower side). */
  size: number;
  high: number;
  low: number;
  tint: Tint;
}
export type Outline = (cos: number, sin: number) => readonly [number, number];

/** Rings round a hole in the skin. They follow the skin, so the outer one goes into it without a step. */
export function addRim(skin: Skin, on: OnSkin, outline: Outline, rings: readonly Ring[], sides: number, left: number): void {
  const shown = sides > 10 ? rings : rings.filter((_, i) => i % 2 === 0);
  const tintOf = new Map<V3, Tint>();
  const points = shown.map(({ size, high, low, tint }) =>
    Array.from({ length: sides }, (_, i) => {
      const turn = (i / sides) * Math.PI * 2 * left;
      const [x, y] = outline(Math.cos(turn), Math.sin(turn));
      const p = on(x * size, y * size, low + (high - low) * (0.5 + 0.5 * Math.sin(turn)));
      tintOf.set(p, tint);
      return p;
    })
  );
  skin.loft(points, { crease: 80, ends: [false, true], tint: (p) => tintOf.get(p as V3) ?? shown.at(-1)!.tint });
}

/** The ball of the eye: brown, with its pupil and a soft light from the sky on it. */
export function addBall(eye: Skin, on: OnSkin, out: V3, { long, high, pupil: [wide, tall], iris = [1, 1, 1] }: Pick<EyeShape, "long" | "high" | "pupil"> & { iris?: Tint }, sides: number, left: number): void {
  const tintOf = new Map<V3, Tint>();
  const point = (r: number, turn: number) => {
    const [x, y] = [Math.cos(turn) * r, Math.sin(turn) * r];
    const p = on(x * long, y * high, 0).addScaledVector(out, long * (0.5 * Math.sqrt(1 - (r * 0.86) ** 2) - 0.22));
    const pupil = 1 - smooth(0.75, 1.3, Math.hypot(x / wide, y / tall));
    const sky = 1 - smooth(0.05, 0.26, Math.hypot(x + 0.2, (y - 0.45) * 1.5));
    const base = mix(mix(0.62, 0.2, smooth(0.5, 0.95, r)), 0.07, pupil);
    const own = (k: 0 | 1 | 2) => mix(iris[k], 1, pupil);
    tintOf.set(p, [base * own(0) + sky * 2.6, base * 0.92 * own(1) + sky * 3.6, base * 0.88 * own(2) + sky * 5.2]);
    return p;
  };
  const rows = sides > 10 ? [1, 0.86, 0.72, 0.58, 0.45, 0.32, 0.19, 0.06] : [1, 0.5];
  eye.loft(rows.map((r) => Array.from({ length: sides }, (_, i) => point(r, (i / sides) * Math.PI * 2 * left))), { crease: 80, ends: [false, true], tint: (p) => tintOf.get(p as V3) ?? [0.12, 0.12, 0.12] });
}

export interface EyeLook {
  /** Metres of an animal of one metre, with the size of its head in them. */
  size: number;
  /** The colour of the coat around it. */
  fur: Tint;
  sides: number;
}
/** The eye of one side: +z is 1 and -z is -1. The lids belong to the coat. */
export function addEye(coat: Skin, eye: Skin, animal: Animal, left: number, { size: big, fur, sides }: EyeLook): void {
  const { species: { eye: shape }, spine, headKey } = animal;
  const eyeKey = headKey(shape.at);
  const angle = Math.PI - left * shape.turn;
  const [long, high] = [shape.long * big, shape.high * big];
  const onSkin = around(animal, eyeKey, angle, left, shape.square);
  const [c0, s0] = [Math.cos(shape.roll ?? 0), Math.sin(shape.roll ?? 0)];
  const onEye: OnSkin = (x, y, lift) => onSkin(x * c0 - y * s0, x * s0 + y * c0, lift);
  // The corner towards the nose is longer, sharper and lower than the one towards the ear.
  const lids: Outline = (c, s) => [c * long * (c > 0 ? 1.16 : 1), s * high * (1 - 0.42 * c * c) - c * high * 0.2];
  addBall(eye, onEye, spine.normal(eyeKey, angle), { ...shape, long: long * 1.08, high: high * 1.05 }, sides, left);
  const u = big * 0.0009;
  addRim(coat, onEye, lids, [
    { size: 1.85, high: -2 * u, low: -2 * u, tint: fur },
    { size: 1.62, high: 1 * u, low: 0.5 * u, tint: fur },
    { size: 1.42, high: 4.2 * u, low: 1.8 * u, tint: lit(fur, 0.97) },
    { size: 1.24, high: 5.6 * u, low: 3 * u, tint: lit(fur, 0.72) },
    { size: 1.06, high: 6.6 * u, low: 3.6 * u, tint: lit(fur, 0.3) },
    { size: 0.95, high: 6 * u, low: 3 * u, tint: lit(fur, 0.12) },
    { size: 0.93, high: 1 * u, low: 0.4 * u, tint: lit(fur, 0.08) },
  ], sides, left);
}

/** One line from corner to corner, round the front of the muzzle. It lies in the furrow between the lips. */
export function addMouth(coat: Skin, { species: { mouth }, spine, headKey }: Animal, lip: Tint, size: number): void {
  const down = (i: number) => Math.acos(-(mouth.level + (mouth.rise ?? 0) * (i / (mouth.line.length - 1)) ** 1.5));
  const side = (left: number) => mouth.line.map((a, i) => spine.at(headKey(a), left * (down(i) - 0.1 * smooth(2, 0, i)), 0.0002 * size));
  const [right, near] = [side(-1), side(1).reverse()];
  const line = [...right, ...near];
  const last = line.length - 1;
  coat.tube(line, (t) => 0.0026 * size * (0.3 + 0.7 * clamp(Math.min(t, 1 - t) * last * 0.6)), { sides: 6, tint: () => lit(lip, 0.3) });
}
