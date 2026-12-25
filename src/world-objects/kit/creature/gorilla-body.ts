/**
 * The limbs of a gorilla in clay. The elbow stands where other animals have it, under the edge of the chest, but the arm hangs free. The hand goes down from the
 * wrist and rests on the middle bones of four bent fingers. The hind foot is long and flat, with the big toe out to the inner side.
 */
import { CatmullRomCurve3 } from "../../maths/index.ts";
import { clamp, mix, smooth, type V3, vec } from "../animal/skin.ts";
import type { Paint, Spot as CoatSpot } from "../animal/clay.ts";
import type { Animal, Leg } from "../animal/species.ts";
import type { Clay, Slice } from "../clay.ts";
import type { Skin, Tint } from "../shape.ts";
import type { P3 } from "./grid.ts";
import { blend } from "./paint.ts";

/** Along a bone: the part of its length, how thick it is ahead, behind and to each side, in parts of the height of the withers. */
type Row = readonly [t: number, front: number, back: number, half: number];
const UPPER_ARM: readonly Row[] = [[-0.12, 0.095, 0.095, 0.115], [0.12, 0.125, 0.115, 0.135], [0.38, 0.122, 0.118, 0.122], [0.68, 0.1, 0.108, 0.094], [0.92, 0.085, 0.102, 0.078]];
const FOREARM: readonly Row[] = [[0.06, 0.1, 0.108, 0.082], [0.26, 0.12, 0.112, 0.09], [0.46, 0.118, 0.106, 0.088], [0.7, 0.092, 0.084, 0.074], [0.92, 0.062, 0.058, 0.061], [1.02, 0.047, 0.047, 0.058]];
const THIGH: readonly Row[] = [[-0.05, 0.12, 0.14, 0.08], [0.25, 0.14, 0.175, 0.11], [0.55, 0.125, 0.172, 0.11], [0.85, 0.105, 0.15, 0.094]];
const SHIN: readonly Row[] = [[0, 0.1, 0.13, 0.09], [0.22, 0.1, 0.124, 0.088], [0.5, 0.092, 0.108, 0.08], [0.78, 0.074, 0.078, 0.066], [1, 0.054, 0.054, 0.053]];
/** Fingers from the thumb side out: across the hand, how far ahead their joint is, and their thickness. */
const FINGERS = [[-0.048, 0.05, 0.0152], [-0.0162, 0.058, 0.0165], [0.0165, 0.054, 0.0162], [0.0482, 0.043, 0.0146]] as const;
/** The same for the four small toes: across, how far ahead of the ball they end, and thickness. */
const TOES = [[-0.019, 0.07, 0.0155], [0.008, 0.067, 0.0148], [0.032, 0.056, 0.0138], [0.053, 0.04, 0.0125]] as const;
/** Up to here hands and feet are bare leather, in parts of the height. */
const [HAND, FOOT] = [0.1, 0.062];

export function addApeLimb(clay: Clay, leg: Leg, { scale: s, build }: Animal, least: number): void {
  clay.part((leg.isFront ? 0.045 : 0.06) * s);
  const [root, joint, end] = leg.joints;
  const { pivot, root: at } = leg.shape;
  const top = root.clone().add(vec((pivot[0] - at[0]) * s, (pivot[1] - at[1]) * s));
  const outer = Math.sign(root.z);
  const wide = build.legThickness * mix(0.94, 1.06, build.muscle);
  const bone = (from: V3, to: V3, rows: readonly Row[], bend = 0): Slice[] => {
    const way = to.clone().sub(from).normalize();
    const up = vec(-way.y, way.x).normalize();
    const side = way.clone().cross(up).normalize();
    return rows.map(([t, front, back, half]) => ({ at: from.clone().lerp(to, t).addScaledVector(up, bend * Math.sin(Math.PI * clamp(t)) * s), up, side, over: Math.max(front * wide * s, least), under: Math.max(back * wide * s, least), half: Math.max(half * wide * s, least) }));
  };
  const melt = 0.03 * s;
  if (leg.isFront) {
    clay.run([...bone(top, root, UPPER_ARM), ...bone(root, joint, FOREARM, 0.008)], { melt });
    // The point of the elbow stands out behind, and the belly of the forearm in front of it.
    clay.ball(root.clone().add(vec(-0.078 * s, 0.012 * s)), [0.038 * s, 0.05 * s, 0.036 * s], { melt: 0.04 * s });
    return addHand(clay, joint, end, { s, floor: soleOf(leg, s), outer, wide: mix(1, build.legThickness, 0.6) });
  }
  clay.run([...bone(top, root, THIGH), ...bone(root, joint, SHIN)], { melt });
  clay.ball(root.clone().add(vec(0.062 * s, -0.004 * s)), [0.044 * s, 0.056 * s, 0.05 * s], { melt: 0.04 * s });
  addFlatFoot(clay, joint, end, { s, floor: soleOf(leg, s), outer, wide: mix(1, build.legThickness, 0.6) });
}

interface End {
  s: number;
  floor: number;
  /** The side on which the small finger is: +1 or -1. */
  outer: number;
  wide: number;
}
/** The ground under a foot that stands, and the same place under a hand that hangs. */
const soleOf = ({ coronet, shape }: Leg, s: number) => coronet.y + shape.foot.toe[1] * s;
/** A place in front of a joint, over the ground and across the hand. */
const placer = (from: V3, { s, floor, outer, wide }: Pick<End, "s" | "floor" | "outer" | "wide">) => ([x, y, z]: P3) => vec(from.x + x * s, floor + y * s, from.z + outer * z * wide * s);

/** Four bent fingers and the thumb, or five toes. They are leather of their own, so the hair of the coat ends at the back of the hand. */
export function addApeFingers(skin: Skin, leg: Leg, { scale: s, build }: Animal, tint: Tint, detail: number): void {
  const [, joint, end] = leg.joints;
  const wide = mix(1, build.legThickness, 0.6);
  const to = placer(end, { s, floor: soleOf(leg, s), outer: Math.sign(leg.joints[0].z), wide });
  const back = (joint.x - end.x) / s;
  const sides = detail > 0.6 ? 6 : 5;
  const finger = (places: readonly P3[], thick: readonly number[]) => {
    const last = thick.length - 1;
    skin.tube(new CatmullRomCurve3(places.map(to), false, "centripetal").getPoints(Math.ceil(places.length * 1.4)), (t) => { const i = Math.min(Math.floor(t * last), last - 1); return mix(thick[i]!, thick[i + 1]!, t * last - i) * s * Math.sqrt(1 - smooth(0.86, 1.02, t) * 0.9); }, { sides, tint: () => tint });
  };
  if (leg.isFront) {
    // From the root of the finger ahead to its bent joint, and back under it along the ground.
    for (const [z, ahead, r] of FINGERS) finger([[-0.012, 0.066, z * 0.94], [ahead * 0.62, 0.055, z], [ahead, 0.034, z * 1.03], [ahead * 0.7, r * 0.9, z], [ahead * 0.05, r * 0.9, z * 0.95]], [r * 0.9, r * 1.08, r * 1.12, r, r * 0.85]);
    finger([[back * 0.7, 0.108, -0.044], [0.012, 0.076, -0.069], [0.024, 0.046, -0.073]], [0.018, 0.0175, 0.013]);
    return;
  }
  for (const [z, ahead, r] of TOES) finger([[-0.012, 0.022, z * 0.95], [ahead * 0.55, 0.027, z * 1.03], [ahead, r, z * 1.06]], [r * 0.9, r * 1.06, r * 0.96]);
  finger([[back * 0.45, 0.026, -0.03], [-0.012, 0.027, -0.066], [0.034, 0.02, -0.088]], [0.018, 0.021, 0.019]);
}

function addHand(clay: Clay, wrist: V3, knuckle: V3, end: End): void {
  const { s, floor, wide } = end;
  const to = placer(knuckle, end);
  const high = (wrist.y - floor) / s;
  const back = (wrist.x - knuckle.x) / s;
  const palm = (x: number, y: number, thick: number, half: number): Slice => ({ at: to([x, y, 0]), up: vec(1, 0, 0), side: vec(0, 0, 1), over: thick * s, under: thick * s, half: half * wide * s, narrow: [0.08, 0.08] });
  clay.run([palm(back, high + 0.01, 0.045, 0.054), palm(back * 0.6, mix(high, 0.06, 0.45), 0.038, 0.06), palm(0, 0.062, 0.031, 0.063), palm(0.006, 0.046, 0.024, 0.06)], { melt: 0.02 * s });
}

function addFlatFoot(clay: Clay, ankle: V3, ball: V3, end: End): void {
  const { s, wide } = end;
  const to = placer(ball, end);
  const heel = (ankle.x - ball.x) / s;
  const sole = (x: number, y: number, high: number, half: number, z = 0): Slice => ({ at: to([x, y, z]), up: vec(0, 1, 0), side: vec(0, 0, 1), over: high * s, under: (y - 0.001) * s, half: half * wide * s, narrow: [0.2, 0.05] });
  clay.ball(to([heel - 0.028, 0.037, 0]), [0.045 * s, 0.037 * s, 0.04 * wide * s], { melt: 0.02 * s });
  clay.run([sole(heel - 0.03, 0.032, 0.036, 0.034), sole(heel + 0.02, 0.032, 0.052, 0.042), sole(heel * 0.45, 0.028, 0.04, 0.05), sole(0, 0.024, 0.024, 0.059, 0.004), sole(0.022, 0.021, 0.016, 0.056, 0.008)], { melt: 0.015 * s });
}

/** Bare dark leather: the hands, the feet, and the chest between the arms. `ahead` and `under` are how far the skin looks to the front and down. */
function apeLeather({ at, normal, limb }: { at: Readonly<V3>; normal: Readonly<V3>; limb: number }, { scale, drop, spine, keys }: Animal): number {
  const h = at.y / scale - drop;
  if (limb >= 0) return limb < 2 ? smooth(HAND + 0.02, HAND - 0.012, h) : smooth(FOOT + 0.014, FOOT - 0.012, h + 0.35 * Math.max(normal.y - 0.6, 0) * 0.1);
  const breast = spine.section(keys.chest).bottom;
  const [x, y] = [(at.x - breast.x) / scale, (at.y - breast.y) / scale];
  return 0.85 * smooth(0.35, 0.75, normal.x - 0.5 * normal.y) * smooth(0.17, 0.1, Math.abs(at.z) / scale) * smooth(0.12, 0.03, y) * smooth(-0.24, -0.14, x);
}

/** How long the hair is: it hangs from the forearms, the elbows and the belly, and it is short on the breast and over hands and feet. */
export function apeHair(at: Readonly<V3>, normal: Readonly<V3>, animal: Animal): number {
  const h = at.y / animal.scale - animal.drop;
  const [belly, behind] = [smooth(-0.15, -0.7, normal.y) * smooth(0.28, 0.34, h), smooth(0.3, -0.6, normal.x)];
  const arm = at.x > 0.2 * animal.scale ? smooth(0.5, 0.36, h) : 0;
  return (1 + 0.6 * belly + arm * mix(0.35, 1.1, behind)) * mix(0.8, 1, smooth(0.35, 0.5, h)) * smooth(HAND + 0.02, HAND + 0.07, h);
}

/** The saddle of a grown male, 0 to 1: behind the shoulders, over the loins and down the flanks, and it runs out over the rump and the thighs. `share` goes from the tail to the withers. */
const saddle = (share: number, height: number): number => mix(0.25, 1, smooth(0.05, 0.6, share)) * smooth(1.02, 0.68, share) * smooth(0.3, 0.74, height);
const SILVER = [0.6, 0.6, 0.61] as const;

/** Black hair with a little brown in the light. Hair of another colour, on a mix, stays as it is. */
export function apeBlack(hair: Tint): Tint {
  const [r, g, b] = hair;
  return blend(hair, [0.0125 + 0.05 * r, 0.0125 + 0.05 * g, 0.0135 + 0.07 * b], smooth(0.3, 0.12, Math.max(r, g, b)));
}

/** The silver back, and the bare leather of hands, feet and breast. */
export function apeCoat(coat: (spot: CoatSpot) => Paint, animal: Animal, bare: Tint, silver: number): (spot: CoatSpot) => Paint {
  const { keys, scale, drop, spine } = animal;
  const [tail, withers] = [spine.section(0).bottom.x, spine.section(keys.withers).top.x];
  return (spot) => {
    const own = coat(spot);
    if (spot.part > 0 && spot.limb < 0) return own;
    // The thighs lie in the saddle too, so it is measured along the body and not on the part that a place belongs to.
    const grey = blend(own.tint, SILVER, silver * saddle((spot.at.x - tail) / (withers - tail), spot.at.y / scale - drop));
    return { ...own, tint: blend(grey, bare, 0.92 * apeLeather(spot, animal)) };
  };
}
