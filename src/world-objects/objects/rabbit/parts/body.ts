/** Haunches, shoulders and feet of a rabbit in clay. Lengths are parts of the withers. */
import { type Animal, type Leg, legSlices, mix, smooth, type V3, vec } from "../../../kit/animal.ts";
import type { Clay } from "../../../kit/clay.ts";
import { addPad } from "../../../kit/creature.ts";

const Z = vec(0, 0, 1);
const tilt = (angle: number) => [vec(Math.cos(angle), Math.sin(angle)), vec(-Math.sin(angle), Math.cos(angle)), Z] as const;

export function addLeg(clay: Clay, leg: Leg, { scale: s, build: { footSize, muscle } }: Animal, hare: number): void {
  clay.part((leg.isFront ? 0.08 : 0.1) * s);
  const [root, , heel] = leg.joints;
  const place = (x: number, y: number, z: number): V3 => vec(root.x + x * s, root.y + y * s, root.z * z);
  const full = 0.88 + muscle * 0.24;
  if (leg.isFront) {
    clay.ball(place(-0.03, 0.2, 1.05), [0.12 * s, 0.21 * s, 0.06 * full * s], { axes: tilt(-0.3), melt: 0.08 * s });
  } else {
    // The haunch: one large oval that hides the leg down to the flat foot. On a hare it is smaller, with the knee low in front.
    const of = (rabbit: number, other: number) => mix(rabbit, other, hare);
    clay.ball(place(of(-0.33, -0.17), of(0.02, 0.12), of(1.72, 1.25)), [of(0.36, 0.25) * s, of(0.37, 0.26) * s, of(0.155, 0.115) * full * s], { axes: tilt(of(0.25, -0.35)), melt: of(0.12, 0.1) * s });
    clay.ball(place(of(-0.12, -0.03), of(-0.16, -0.04), of(1.75, 1.45)), [of(0.2, 0.16) * s, 0.15 * s, of(0.1, 0.075) * full * s], { axes: tilt(of(-0.3, -0.5)), melt: 0.08 * s });
    // The sole from the heel to the toes, flat on the ground.
    const slope = leg.coronet.clone().sub(heel);
    clay.ball(heel.clone().addScaledVector(slope, 0.42), [slope.length() * 0.62, 0.042 * footSize * s, 0.05 * footSize * s], { axes: tilt(Math.atan2(slope.y, slope.x)), melt: 0.04 * s });
  }
  clay.run(legSlices(leg), { melt: 0.06 * s });
  addPad(clay, leg, footSize * s * 0.95, s);
}

/** The full breast and the fur of the belly between the legs, so that neither neck nor knee shows. A hare has less of both. */
export function addBreast(clay: Clay, { scale: s, drop, spine, keys: { chest } }: Animal, hare: number): void {
  const breast = spine.sections[chest]!.bottom.x;
  const y = drop * s;
  if (hare > 0.9) return;
  const share = 1 - hare;
  clay.ball(vec(breast + 0.06 * s, y + 0.62 * s, 0), [0.17 * share * s, 0.25 * share * s, 0.2 * share * s], { melt: 0.14 * s });
  clay.ball(vec(breast - 0.2 * s, y + 0.25 * s, 0), [0.26 * share * s, 0.2 * share * s, 0.17 * share * s], { melt: 0.08 * s });
}

/** Where the haunch ends and the elbow begins, seen from the side. */
const creaseAt = (legs: readonly Leg[]): number => mix(legs[2]!.joints[0].x, legs[0]!.joints[0].x, 0.36);

/** How near a place is to the shallow valley between haunch and ribs, 0 to 1. It leans back and runs out towards the back line. */
export function valleyOf({ scale, drop }: Animal, legs: readonly Leg[], hare: number): (at: V3, wide: number) => number {
  const foot = creaseAt(legs);
  return (at, wide) => {
    const h = at.y / scale - drop;
    const ahead = (at.x - foot) / scale + 0.45 * Math.max(h - 0.35, 0) ** 1.5;
    return (1 - hare) * Math.exp(-((ahead / wide) ** 2)) * smooth(0.72, 0.4, h) * smooth(0.05, 0.14, Math.abs(at.z) / scale);
  };
}
