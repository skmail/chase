import { JOINT, type Pose } from './skeleton.ts';
import { keep, multiply, setAngles, turn } from './turns.ts';

export interface LegStyle {
  /** The joint in the middle bulges ahead (1, front leg) or back (-1, hind leg). */
  bulge: 1 | -1;
  /** How much of the angle to the foot the first bone takes, and how far it lifts when the leg folds: radians for a leg folded to nothing. */
  follow: number;
  fold: number;
}

/** The last bones cannot be completely straight: near it a small step of the foot turns the knee far. */
const STRAIGHT = 0.992;
/** Metres before its full length in which a leg becomes stiff. */
const GIVES = 0.006;
/** Nor folded flat: a part of the two bones together. */
const FLAT = 0.42;

const local = new Float64Array(3);
const q = new Float64Array(4);
const legTurn = new Float64Array(4);

/** Never above `most`, and close to `value` far below it: without a corner, so that a leg at its limit does not jerk. */
const softLow = (value: number, most: number) => (most <= 1e-6 ? 0 : value / (1 + (Math.max(value, 0) / most) ** 6) ** (1 / 6));

/** Four bones of a leg: the first from the body to elbow or knee, two more to the foot, and the foot. It brings the foot joint exactly to a place. */
export class Leg {
  readonly bones: readonly [number, number, number, number];
  readonly body: number;
  private readonly pose: Pose;
  private readonly style: LegStyle;
  private readonly long: readonly [number, number, number];
  private readonly rest: readonly [number, number, number];
  private readonly aside: number;
  /** Metres that the foot joint was too far away in the last call. 0 while the leg reaches it. */
  missed = 0;

  constructor(pose: Pose, name: string, style: LegStyle) {
    const at = (bone: number) => pose.bones[bone].at;
    this.pose = pose;
    this.style = style;
    this.bones = [pose.find(`${name}Shoulder`), pose.find(`${name}Upper`), pose.find(`${name}Lower`), pose.find(`${name}Foot`)];
    const [a, b, c, d] = this.bones;
    this.body = pose.bones[a].parent;
    const lengths = [[a, b], [b, c], [c, d]].map(([from, to]) => Math.hypot(at(to)[0] - at(from)[0], at(to)[1] - at(from)[1]));
    // From straight down, positive ahead.
    const angles = [[a, b], [b, c], [c, d]].map(([from, to]) => Math.atan2(at(to)[0] - at(from)[0], at(from)[1] - at(to)[1]));
    this.long = [lengths[0], lengths[1], lengths[2]];
    this.rest = [angles[0], angles[1], angles[2]];
    this.aside = at(d)[2] - at(a)[2];
  }

  /** The body bone and the first joint of the leg must be solved. target: the foot joint, footTurn: the turn of the foot, both over the ground of the actor. lead: radians that the first bone is ahead of where it would be. */
  reach(target: Float64Array, footTurn: Float64Array, lead: number): void {
    const { pose: { solved, joints }, long: [one, two, three], rest, style, aside } = this;
    const [a, b, c, d] = this.bones;
    const body = this.body * JOINT;
    const from = a * JOINT;
    for (let k = 0; k < 3; k++) local[k] = target[k] - solved[from + 4 + k];
    turn(solved, body, local, 0, -1);
    keep(local, 0, 3);
    // The plane of the leg turns around the axis ahead until the foot lies in it.
    const down = Math.sqrt(Math.max(local[1] * local[1] + local[2] * local[2] - aside * aside, 1e-6));
    const roll = Math.atan2(local[2] * down + local[1] * aside, aside * local[2] - local[1] * down) * -1;
    const wanted = Math.hypot(local[0], down);
    const most = (two + three) * STRAIGHT;
    // A leg never snaps straight: in the last bit of its reach it comes to its end more and more slowly.
    const soft = one + most - 0.001 - GIVES;
    const far = wanted < soft ? wanted : soft + GIVES * (1 - Math.exp((soft - wanted) / GIVES));
    this.missed = wanted - far;
    const line = Math.atan2(local[0], down);
    const [footX, footDown] = [Math.sin(line) * far, Math.cos(line) * far];

    // The first bone, as an angle ahead of the line to the foot: only where the two others can still reach the foot.
    const limit = (rest3: number) => Math.acos(Math.min(Math.max((one * one + far * far - rest3 * rest3) / (2 * one * far), -1), 1));
    const [near, wide] = [limit((two + three) * FLAT), limit(most)];
    const wish = lead + rest[0] + style.follow * line + style.fold * Math.max(1 - far / (one + two + three), 0) - line;
    const lifted = near + Math.log1p(Math.exp((wish - near) * 14)) / 14;
    const first = line + softLow(lifted, wide);

    const [kneeX, kneeDown] = [footX - Math.sin(first) * one, footDown - Math.cos(first) * one];
    const left = Math.min(Math.hypot(kneeX, kneeDown), two + three - 1e-4);
    const open = Math.acos(Math.min(Math.max((two * two + left * left - three * three) / (2 * two * left), -1), 1));
    const second = Math.atan2(kneeX, kneeDown) + style.bulge * open;
    const third = Math.atan2(kneeX - Math.sin(second) * two, kneeDown - Math.cos(second) * two);

    setAngles(joints, from, 0, roll, first - rest[0]);
    setAngles(joints, b * JOINT, 0, 0, second - rest[1] - (first - rest[0]));
    setAngles(joints, c * JOINT, 0, 0, third - rest[2] - (second - rest[1]));
    // The foot keeps its own turn, whatever the leg does.
    setAngles(q, 0, 0, roll, third - rest[2]);
    multiply(solved, body, q, 0);
    keep(legTurn, 0, 4);
    multiply(legTurn, 0, footTurn, 0, -1);
    keep(joints, d * JOINT, 4);
  }
}
