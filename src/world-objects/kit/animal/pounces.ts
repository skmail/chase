/** The last jump of a hunt: low on all paws, a push of the hind legs, both front paws ahead, and down on them. The game moves the animal while it flies: from 0.42 to 0.62 of the time. */
import * as MATHS from "../../maths/index.ts";
import { clipOf, type Pose } from "../rig.ts";
import { LEGS } from "./bones.ts";
import { down } from "./legs.ts";
import { standing } from "./rears.ts";
import { frontLeg } from "./rests.ts";
import { clamp, mix, smooth, type V3, vec } from "./skin.ts";
import type { Leg, Move } from "./species.ts";

const AXIS = vec(0, 0, 1);
const turnedBy = (angle: number) => new MATHS.Quaternion().setFromAxisAngle(AXIS, angle);

type Keys = readonly (readonly [t: number, value: number])[];
/** Goes softly from each value to the next one. */
function along(keys: Keys, t: number): number {
  const i = Math.max(keys.findIndex(([at]) => at >= t), 1);
  const [[from, a], [to, b]] = [keys[i - 1]!, keys[i]!];
  return mix(a, b, smooth(from, to, t));
}
/** The body: turn in radians, height and way ahead in parts of the height of the withers, and how far the hips bend under it. */
const PITCH: Keys = [[0, 0], [0.24, -0.06], [0.42, 0.34], [0.54, 0.08], [0.66, -0.3], [0.76, -0.2], [0.96, 0], [1, 0]];
const RISE: Keys = [[0, 0], [0.24, -0.2], [0.3, -0.18], [0.5, 0.3], [0.66, 0.02], [0.74, -0.13], [0.95, 0], [1, 0]];
const AHEAD: Keys = [[0, 0], [0.24, -0.1], [0.42, 0.12], [0.62, 0.02], [0.74, 0.08], [0.96, 0], [1, 0]];
const BEND: Keys = [[0, 0], [0.24, 0.22], [0.42, -0.24], [0.56, -0.12], [0.74, 0.42], [0.96, 0], [1, 0]];
/** The room that the legs need for the whole crouch, in parts of the height of the withers. */
const DEEP = 0.36;
const LEAST_SWING = 0.5;
/** Directions of the legs in the air, from straight down to the front: over the knee, under it, and the paw. */
const REACH = { upper: [[0.3, 0.5], [0.5, 1.15], [0.64, 0.75], [1, 0.4]], lower: [[0.3, -0.9], [0.5, 0.95], [0.64, 0.6], [1, 0]], paw: [[0.3, -0.6], [0.5, 1.3], [0.64, 0.8], [1, 0.4]] } as const;
const PUSH = { upper: [[0.36, -0.45], [0.5, -0.75], [0.66, 0.5], [1, 0.4]], lower: [[0.36, -0.85], [0.5, -1.25], [0.66, -0.35], [1, 0]], paw: [[0.36, -0.9], [0.5, -1.5], [0.66, 0.2], [1, 0]] } as const;
/** How far a leg is in the air: the front paws leave the ground first and come down first. */
const isUp = (isFront: boolean, t: number) => (isFront ? smooth(0.26, 0.36, t) * (1 - smooth(0.58, 0.67, t)) : smooth(0.36, 0.45, t) * (1 - smooth(0.68, 0.79, t)));

function anglesOf(leg: Leg, root: V3, scale: number, t: number, folds: number): readonly number[] {
  const { joints: [first, second, fetlock], lengths: [a, b] } = leg;
  const onFoot = (place: V3) => { const own = { ...leg, joints: [first, second, place] as const }; return leg.isFront ? frontLeg(own, root, 0, scale) : standing(own, root, scale); };
  const on = onFoot(fetlock);
  const { upper, lower, paw } = leg.isFront ? REACH : PUSH;
  // One paw is a little ahead of the other.
  const late = leg.left ? 0.02 : 0;
  // Short hind legs swing less, or they pull the flank with them.
  const up = isUp(leg.isFront, t - late) * (leg.isFront ? 1 : mix(LEAST_SWING, 1, folds));
  const angles = [upper, lower, paw].map((keys, j) => mix(on[j]!, along(keys, Math.max(t - late, 0)), up));
  const foot = root.clone().add(down(angles[0]!, a)).add(down(angles[1]!, b)).multiplyScalar(scale);
  // A paw never goes through the ground, and a tipped one reaches deeper than a flat one.
  const { pastern, toe } = leg.shape.foot;
  const deep = (tip: number) => down(leg.turns[2] + tip, pastern).add(vec(...toe).applyAxisAngle(AXIS, tip)).y;
  const least = fetlock.y + Math.max(deep(0) - deep(angles[2]! - leg.turns[2]), 0) * scale;
  if (foot.y >= least) return angles;
  const [above, under] = onFoot(foot.setY(least));
  return [above, under, angles[2]!];
}

interface Pounce {
  seconds: number;
  /** How far the bones of the tail stay over the ground, in parts of the height of the withers: half of a thick brush. */
  tail?: number;
}
export const pounce = ({ seconds, tail = 0.075 }: Pounce): Move => (animal, legs, bones) => {
  const { scale } = animal;
  const pivots = bones.pivots.map((pivot) => pivot.clone().setZ(0));
  const restOf = (name: string) => vec(...bones.list.find((bone) => bone.name === name)!.at);
  const [hip, waist] = [pivots[2]!, restOf("back").setZ(0)];
  // From each bone of the tail to the next one, and the tuft after the last.
  const tailAt = bones.tails.map(restOf);
  const tailParts = tailAt.map((at, i) => (tailAt[i + 1] ?? at.clone().multiplyScalar(2.2).addScaledVector(tailAt[i - 1] ?? at, -1.2)).clone().sub(at));
  const tailFloor = tailAt.map((at, i) => Math.min(at.y + tailParts[i]!.y, tail * scale));
  // Short legs do not fold as far, so the body stays higher over them.
  const room = Math.min(...legs.map(({ joints: [root, , fetlock], lengths: [a, b] }) => (root.y - fetlock.y) / scale - Math.abs(a - b)));
  const folds = clamp(room / DEEP);
  const riseAt = (t: number) => { const rise = along(RISE, t); return rise < 0 ? rise * folds : rise; };
  // A larger animal takes longer, as in its steps.
  return clipOf(bones.list, { seconds: seconds * Math.sqrt(scale), frames: 64, leaps: true }, (t) => {
    const [pitch, bend] = [along(PITCH, t) * mix(0.6, 1, folds), along(BEND, t) * folds];
    const shift = vec(along(AHEAD, t) * scale, riseAt(t) * scale);
    const middle = hip.clone().add(pivots[0]!).multiplyScalar(0.5);
    const carry = (point: V3) => point.clone().sub(middle).applyAxisAngle(AXIS, pitch).add(middle).add(shift);
    const bent = (point: V3) => carry(point.clone().sub(waist).applyAxisAngle(AXIS, bend).add(waist));
    const pose: Pose = {
      pelvis: { at: bent(restOf("pelvis")), turn: turnedBy(pitch + bend) },
      back: { at: carry(restOf("back")), turn: turnedBy(pitch + bend * 0.45) },
      chest: { at: carry(restOf("chest")), turn: turnedBy(pitch) },
    };
    // The eyes stay on the prey: the neck takes the turn of the body back.
    bones.neck.forEach(({ name }, i) => (pose[name] = { turn: turnedBy(pitch * (1 - (0.95 * (i + 1)) / bones.neck.length)) }));
    let end = bones.tails.length > 0 ? bent(restOf(bones.tails[0]!)) : null;
    bones.tails.forEach((name, i) => {
      const long = tailParts[i]!;
      let turn = pitch * 0.4 + bend * 0.3 - 0.25 * smooth(0.3, 0.5, t - i * 0.03) * (1 - smooth(0.7, 0.95, t));
      const reach = () => long.clone().applyAxisAngle(AXIS, turn).add(end!);
      // It lies on the ground and does not go through it.
      for (let k = 0; k < 40 && reach().y < tailFloor[i]!; k++) turn -= 0.05;
      end = reach();
      pose[name] = { turn: turnedBy(turn) };
    });
    for (const [i, leg] of legs.entries()) {
      const pivot = leg.isFront ? carry(pivots[i]!) : bent(pivots[i]!);
      const up = isUp(leg.isFront, t);
      const swing = leg.isFront ? pitch * 0.6 + up * 0.45 : pitch * 0.4 + bend * 0.7 - up * 0.25 * folds * (1 - smooth(0.55, 0.68, t));
      const root = leg.joints[0].clone().setZ(0).sub(pivots[i]!).applyAxisAngle(AXIS, swing).add(pivot).divideScalar(scale);
      const angles = anglesOf(leg, root, scale, t, folds);
      const name = LEGS[i]!;
      pose[`${name}Shoulder`] = { at: pivot.setZ(leg.joints[0].z), turn: turnedBy(swing) };
      (["Upper", "Lower", "Foot"] as const).forEach((joint, j) => (pose[name + joint] = { turn: turnedBy(angles[j]! - leg.turns[j]!) }));
    }
    return pose;
  });
};
