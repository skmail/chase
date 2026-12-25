/**
 * Brings a rabbit into a pose from what one sees of it: where hips and feet are, how the back bends, where the head looks. The legs are
 * worked out from the feet, as thigh, shank and long flat foot, so a foot that stands is exactly where the pose says.
 */
import * as MATHS from "../../../maths/index.ts";
import { type Animal, type Bones, clamp, type FootShape, type Leg, mix, type Pair, type V3, vec } from "../../../kit/animal.ts";
import type { Pose } from "../../../kit/rig.ts";
import { RUMP } from "./hold.ts";

/** The point of the toe against its place at rest, and how far the foot is tipped around it: below 0 the heel is up. Lengths are parts of the withers. */
export interface Step { x: number; y: number; tip: number }
/** A paw in the air: the place it reaches for, the ways of forearm and paw from straight down to the front, and how far it goes to the middle. */
export interface Reach { at: V3; fore: number; paw: number; inward: number; share: number }
export interface Posture {
  /** How far the hips are from their place at rest. */
  hip: Pair;
  /** How far the chest is turned up, and how much further the pelvis is turned under the body: above 0 the back is round, below 0 stretched. */
  pitch: number;
  bend: number;
  /** How much longer the back is. */
  long: number;
  /** How far the low rump is pulled up into the body, 0 to 1. */
  tuck: number;
  /** Turn of the neck and of the head against the world. */
  neck: number;
  head: number;
  tail: number;
  /** In the order of the legs: right and left. */
  front: readonly [Step, Step];
  hind: readonly [Step, Step];
  /** What the front paws do when they are off the ground, once the place of the head is known. */
  reach?: (i: 0 | 1, body: Body, chest: Turned, head: Turned) => Reach;
}
export interface Turned { at: V3; angle: number }

const LEGS = ["rightFront", "leftFront", "rightHind", "leftHind"] as const;
const AXIS = vec(0, 0, 1);
const turnedBy = (angle: number) => new MATHS.Quaternion().setFromAxisAngle(AXIS, angle);
/** A bone of this length, at an angle from straight down. */
const down = (angle: number, length: number) => vec(Math.sin(angle) * length, -Math.cos(angle) * length);
const angleOf = ({ x, y }: V3) => Math.atan2(x, -y);
const flat = (at: V3, scale: number) => at.clone().setZ(0).divideScalar(scale);
/** The heel over a toe, when the foot is tipped around it. */
const heelOver = (toe: V3, { toe: [x, y], pastern, angle }: FootShape, tip: number) => toe.clone().sub(vec(x, y).applyAxisAngle(AXIS, tip)).sub(down(angle + tip, pastern));

/** Two bones between two places: `side` 1 has the joint in front of the line, -1 behind it. */
function bent(from: V3, to: V3, [a, b]: Pair, side: number): Pair {
  const way = to.clone().sub(from);
  const far = clamp(way.length(), Math.abs(a - b) + 0.02, (a + b) * 0.9995);
  const first = angleOf(way) + side * Math.acos(clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1));
  return [first, angleOf(way.setLength(far).sub(down(first, a)))];
}

/** One leg as three bones. The hind one is thigh, shank and foot. The front one is upper arm, forearm and wrist, and the paw keeps its own way. */
interface Limb { leg: Leg; name: string; pivot: V3; heel: V3; lengths: Pair; rest: Pair; toe: V3 }

export class Body {
  readonly scale: number;
  readonly hip: V3;
  readonly shoulder: V3;
  /** Height of hips and shoulders over the floor. */
  readonly tall: Pair;
  /** How freely the body stretches, 0 to 1. A long animal on high legs does it fully, a short ball only a little. */
  private readonly free: number;
  /** Is 1 for the trunk that stretches best, and less for a shorter one and for one that is long over short legs. */
  private readonly room: number;
  private readonly rests: ReadonlyMap<string, V3>;
  private readonly bones: Bones;
  private readonly limbs: readonly Limb[];

  constructor({ scale, drop }: Animal, legs: readonly Leg[], bones: Bones) {
    this.scale = scale;
    this.bones = bones;
    this.rests = new Map(bones.list.map(({ name, at }) => [name, vec(...at).divideScalar(scale)]));
    this.limbs = legs.map((leg, i) => {
      const [root, joint, heel] = leg.joints.map((at) => flat(at, scale)) as [V3, V3, V3];
      const pivot = flat(bones.pivots[i]!, scale);
      const [upper, lower] = [root.clone().sub(pivot), (leg.isFront ? joint : heel).clone().sub(root)];
      const toe = heel.clone().add(down(leg.shape.foot.angle, leg.shape.foot.pastern)).add(vec(...leg.shape.foot.toe));
      return { leg, name: LEGS[i]!, pivot, heel, lengths: [upper.length(), lower.length()], rest: [angleOf(upper), angleOf(lower)], toe };
    });
    [this.shoulder, this.hip] = [this.limbs[0]!.pivot, this.limbs[2]!.pivot];
    this.tall = [this.hip.y - drop, this.shoulder.y - drop];
    this.free = clamp((this.tall[0] - 0.64) / 0.14);
    const long = (this.shoulder.x - this.hip.x) / 0.55;
    this.room = Math.min(long, 1 / long) ** 1.4;
  }

  /** What is left of a full movement, when a round body has only this share of it. */
  share(round: number): number {
    return mix(round * this.room, 0.7, this.free);
  }

  /** x of a toe at rest, seen from the hips or the shoulders. */
  ahead(isFront: boolean): number {
    const { toe, pivot } = this.limbs[isFront ? 0 : 2]!;
    return toe.x - pivot.x;
  }
  private rest(name: string): V3 {
    return this.rests.get(name)!;
  }

  /** How much a leg on the ground is too short for its hip or shoulder. */
  private missing({ lengths: [a, b] }: Limb, pivot: V3, to: V3): number {
    const long = (a + b) * 0.998;
    const most = to.y + Math.sqrt(Math.max(long * long - (pivot.x - to.x) ** 2, 0));
    return Math.max(pivot.y - most, 0);
  }
  /** Where the two long bones of a leg end, for a foot at its place: the heel, or the wrist. */
  private endOf({ leg, toe, pivot }: Limb, { x, y, tip }: Step, from: V3): { end: V3; fore: number } {
    const to = toe.clone().add(vec(x, y));
    const heel = heelOver(to, leg.shape.foot, tip);
    if (!leg.isFront) return { end: heel, fore: 0 };
    const lean = angleOf(to.clone().sub(from)) - angleOf(toe.clone().sub(pivot));
    const fore = leg.turns[1] + lean * 0.75 + tip * 0.45;
    return { end: heel.sub(down(fore, leg.lengths[1])), fore };
  }

  poseOf(posture: Posture, t: number): Pose {
    const { bones, scale } = this;
    const { hip: [x, y], bend, long } = posture;
    let { pitch } = posture;
    const hip = this.hip.clone().add(vec(x, y));
    const [waist, chest] = [this.rest("back"), this.rest("chest")];
    for (const [i, step] of posture.hind.entries()) {
      const limb = this.limbs[i + 2]!;
      if (step.y < 0.004) hip.y -= this.missing(limb, hip, this.endOf(limb, step, hip).end);
    }
    const trunk = () => {
      const middle = waist.clone().sub(this.hip).applyAxisAngle(AXIS, pitch + bend).add(hip);
      const at = chest.clone().sub(waist).multiplyScalar(1 + long).applyAxisAngle(AXIS, pitch + bend * 0.3).add(middle);
      return { middle, at, shoulder: this.shoulder.clone().sub(chest).applyAxisAngle(AXIS, pitch).add(at) };
    };
    // A front leg that stands holds the chest down when it would be too long for it.
    for (let turn = 0; turn < 4; turn++) {
      const { shoulder } = trunk();
      const most = Math.max(...posture.front.map((step, i) => (step.y < 0.004 && !posture.reach ? this.missing(this.limbs[i]!, shoulder, this.endOf(this.limbs[i]!, step, shoulder).end) : 0)));
      if (most === 0) break;
      pitch -= most / Math.max(shoulder.x - hip.x, 0.2);
    }
    const { middle, at, shoulder } = trunk();
    const pelvis = this.rest("pelvis").clone().sub(this.hip).applyAxisAngle(AXIS, pitch + bend).add(hip);
    const pose: Pose = {
      pelvis: { at: pelvis.multiplyScalar(scale), turn: turnedBy(pitch + bend) },
      back: { at: middle.multiplyScalar(scale), turn: turnedBy(pitch + bend * 0.45) },
      chest: { at: at.clone().multiplyScalar(scale), turn: turnedBy(pitch) },
    };
    const low = this.rest(RUMP).clone().add(vec(0.1, 0.24).multiplyScalar(posture.tuck));
    pose[RUMP] = { at: low.sub(this.hip).applyAxisAngle(AXIS, pitch + bend).add(hip).multiplyScalar(scale), turn: turnedBy(pitch + bend) };
    const head = this.neck(pose, { at, angle: pitch }, posture);
    bones.tails.forEach((name) => (pose[name] = { turn: turnedBy(pitch + bend - posture.tail) }));
    for (const [i, limb] of this.limbs.entries()) {
      const steps = limb.leg.isFront ? posture.front : posture.hind;
      const reach = limb.leg.isFront ? posture.reach?.(i as 0 | 1, this, { at, angle: pitch }, head) : undefined;
      this.leg(pose, limb, steps[i % 2]!, { root: limb.leg.isFront ? shoulder : hip, reach });
    }
    return { ...pose, ...bones.hanging?.(t, turnedBy(posture.head)) };
  }

  /** Each bone of the neck takes a share of the way from the chest to the head. */
  private neck(pose: Pose, chest: Turned, { neck, head }: Posture): Turned {
    let before: Turned = chest;
    let place = this.rest("chest");
    const { length } = this.bones.neck;
    this.bones.neck.forEach(({ name }, i) => {
      const at = this.rest(name).clone().sub(place).applyAxisAngle(AXIS, before.angle).add(before.at);
      before = { at, angle: i === length - 1 ? head : mix(chest.angle, neck, (i + 1) / (length - 1)) };
      place = this.rest(name);
      pose[name] = { turn: turnedBy(before.angle) };
    });
    return before;
  }

  private leg(pose: Pose, limb: Limb, step: Step, { root, reach }: { root: V3; reach: Reach | undefined }): void {
    const { leg, name, lengths, rest } = limb;
    const { angle, pastern } = leg.shape.foot;
    const { end, fore } = this.endOf(limb, step, root);
    const angles = bent(root, end, lengths, leg.isFront ? -1 : 1);
    let [upper, lower, wrist, foot] = [angles[0] - rest[0], angles[1] - rest[1], leg.isFront ? fore - leg.turns[1] : angles[1] - rest[1], step.tip];
    const inward = new MATHS.Quaternion();
    if (reach) {
      const to = reach.at.clone().setZ(0).sub(down(reach.paw, pastern)).sub(down(reach.fore, leg.lengths[1]));
      const own = bent(root, to, lengths, -1);
      const { share } = reach;
      upper = mix(upper, own[0] - rest[0], share);
      lower = mix(lower, own[1] - rest[1], share);
      wrist = mix(wrist, reach.fore - leg.turns[1], share);
      foot = mix(foot, reach.paw - angle, share);
      const way = reach.at.clone().setZ(0).sub(root).normalize();
      inward.setFromAxisAngle(vec(-way.y, way.x), (leg.left ? 1 : -1) * reach.inward * share);
    }
    const turn = (by: number) => inward.clone().multiply(turnedBy(by));
    pose[`${name}Shoulder`] = { at: root.clone().multiplyScalar(this.scale).setZ(leg.joints[0].z), turn: turn(upper) };
    pose[`${name}Upper`] = { turn: turn(lower) };
    pose[`${name}Lower`] = { turn: turn(wrist) };
    pose[`${name}Foot`] = { turn: turn(foot) };
  }
}
