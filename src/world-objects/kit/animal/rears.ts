/** Up on the hind legs, as a goat stands at a branch: the hind feet stay where they are, and the front legs fold in the air. */
import * as MATHS from "../../maths/index.ts";
import { clipOf, type Pose } from "../rig.ts";
import { LEGS } from "./bones.ts";
import { down } from "./legs.ts";
import { clamp, mix, smooth, type V3, vec } from "./skin.ts";
import type { Leg, Move } from "./species.ts";

export interface Rear {
  seconds: number;
  /** How far the body turns up at the front, in radians. */
  pitch: number;
  /** How far the hips go back over the feet and how far they sink, as parts of the height. */
  back: number;
  sink: number;
  /** Directions of the front leg in the air, from straight down to the front: over the knee, and under it. The left one hangs a little lower. */
  fold: readonly [upper: number, lower: number];
}
const AXIS = vec(0, 0, 1);
const turnedBy = (angle: number) => new MATHS.Quaternion().setFromAxisAngle(AXIS, angle);

/** Hip, hock and foot of a leg that stands still while the body moves. */
export function standing({ joints, turns, lengths: [a, b] }: Leg, root: V3, scale: number): readonly [number, number, number] {
  const way = joints[2].clone().divideScalar(scale).sub(root).setZ(0);
  const far = clamp(way.length(), Math.abs(a - b) + 0.01, (a + b) * 0.9998);
  const upper = Math.atan2(way.x, -way.y) - Math.acos(clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1));
  const rest = way.setLength(far).sub(down(upper, a));
  return [upper, Math.atan2(rest.x, -rest.y), turns[2]];
}

export const rear = ({ seconds, pitch, back, sink, fold }: Rear): Move => (animal, legs, bones) => {
  const { scale } = animal;
  const pivots = bones.pivots.map((pivot) => pivot.clone().setZ(0));
  const hip = pivots[2]!;
  const restOf = (name: string) => vec(...bones.list.find((bone) => bone.name === name)!.at);
  return clipOf(bones.list, { seconds, frames: Math.round(seconds * 14) }, (t) => {
    const share = smooth(0.06, 0.3, t) * (1 - smooth(0.74, 0.96, t));
    const angle = pitch * share * (1 + 0.03 * Math.sin(t * Math.PI * 8));
    const carry = (point: V3) => point.clone().sub(hip).applyAxisAngle(AXIS, angle).add(hip).add(vec(-back * share * scale, -sink * share * scale));
    const pose: Pose = {};
    for (const name of ["pelvis", "back", "chest"]) pose[name] = { at: carry(restOf(name)), turn: turnedBy(angle) };
    // The neck takes most of the turn back, so the animal looks at what it wants to eat.
    bones.neck.forEach(({ name }, i) => (pose[name] = { turn: turnedBy(angle * (1 - (0.8 * (i + 1)) / bones.neck.length)) }));
    for (const [i, leg] of legs.entries()) {
      const pivot = carry(pivots[i]!);
      const swing = leg.isFront ? angle * 0.95 : angle * 0.42;
      const root = leg.joints[0].clone().setZ(0).sub(pivots[i]!).applyAxisAngle(AXIS, swing).add(pivot).divideScalar(scale);
      const lower = leg.left ? 0.82 : 1;
      // The feet leave the ground only when the body carries them up.
      const up = smooth(0, 0.6, share);
      const angles = leg.isFront ? ([mix(leg.turns[0], fold[0] * lower, up), mix(leg.turns[1], fold[1], up), mix(leg.turns[2], fold[1] - 0.5, up)] as const) : standing(leg, root, scale);
      const name = LEGS[i]!;
      pose[`${name}Shoulder`] = { at: pivot.setZ(leg.joints[0].z), turn: turnedBy(swing) };
      (["Upper", "Lower", "Foot"] as const).forEach((joint, j) => (pose[name + joint] = { turn: turnedBy(angles[j]! - leg.turns[j]!) }));
    }
    return pose;
  });
};
