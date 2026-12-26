/** Sitting and lying down: the body sinks and turns, the hind legs fold under it, and the animal gets up again. */
import * as MATHS from "../../maths/index.ts";
import { clipOf, type Pose } from "../rig.ts";
import { LEGS } from "./bones.ts";
import { down } from "./legs.ts";
import { neckOf } from "./moves.ts";
import { clamp, mix, smooth, type V3, vec } from "./skin.ts";
import type { Bones, Leg, Move } from "./species.ts";

export interface Rest {
  seconds: number;
  /** How far the body turns up at the front, in radians. */
  pitch: number;
  /** How far the shoulder sinks, as a part of the height of the elbow. An animal that lies sinks until its breast is on the ground: there it is how much lower the hips go, as a part of the height (below 0 for long hair on the thighs). */
  sink: number;
  /** How far the thigh turns to the front against the ground. */
  thigh: number;
  /** 1 when the front legs lie on the ground from the elbow. */
  flat: number;
  /** The height of the neck while it rests, as the setting of an animal has it: a low head that watches slowly from side to side. */
  head?: number;
}
const AXIS = vec(0, 0, 1);
const turnedBy = (angle: number) => new MATHS.Quaternion().setFromAxisAngle(AXIS, angle);

/** The front leg: its foot stays in its place, or slides to the front on the ground until the lower leg lies down. */
export function frontLeg({ joints, turns, lengths: [a, b], shape: { foot } }: Leg, root: V3, flat: number, scale: number): readonly [number, number, number] {
  const stands = joints[2].clone().divideScalar(scale);
  const reach = Math.sqrt(Math.max((a + b) ** 2 * 0.998 - (root.y - foot.fetlock) ** 2, 0));
  const way = vec(mix(stands.x - root.x, Math.max(reach, stands.x - root.x), flat), stands.y - root.y);
  const far = clamp(way.length(), Math.abs(a - b) + 0.01, (a + b) * 0.9998);
  const open = Math.acos(clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1));
  const upper = Math.atan2(way.x, -way.y) + open;
  const rest = way.setLength(far).sub(down(upper, a));
  return [upper, Math.atan2(rest.x, -rest.y), turns[2]];
}

/** The hind leg folds: the bone over the foot lies on the ground, and the hock comes under the thigh. */
function hindLeg({ turns, lengths: [a, b], shape: { foot } }: Leg, stifle: V3, share: number): readonly [number, number, number] {
  const lower = mix(turns[1], foot.heeled ? turns[1] : 1.42, smooth(0.1, 1, share));
  const hock = foot.fetlock + Math.cos(lower) * b;
  return [-Math.acos(clamp((stifle.y - hock) / a, -0.2, 1)), lower, turns[2]];
}

/** The tail goes down to the ground and lies on it. */
function tailOnGround({ list, tails }: Bones, root: V3, share: number, turn: number, floor: number): Pose {
  const pose: Pose = {};
  const places = tails.map((name) => vec(...list.find((bone) => bone.name === name)!.at));
  const at = root.clone();
  for (const [i, name] of tails.entries()) {
    const [from, to] = i + 1 < places.length ? [places[i]!, places[i + 1]!] : [places[i - 1]!, places[i]!];
    const step = to.clone().sub(from);
    const flat = Math.hypot(step.x, step.y);
    const rest = Math.atan2(step.y, step.x);
    const sink = clamp((floor - at.y) / Math.max(flat, 1e-4), -0.93, 0.5);
    // Turned the short way round, over the back of the animal.
    let more = Math.PI - Math.asin(sink) - rest;
    more -= Math.round(more / (Math.PI * 2)) * Math.PI * 2;
    let way = rest + more * share + turn * (1 - share);
    // On the way down it never goes through the ground.
    if (at.y + Math.sin(way) * flat < floor) way = Math.PI - Math.asin(clamp((floor - at.y) / Math.max(flat, 1e-4), -1, 0.9));
    pose[name] = { turn: turnedBy(way - rest) };
    at.add(vec(Math.cos(way) * flat, Math.sin(way) * flat));
  }
  return pose;
}

export const rest = ({ seconds, pitch, sink, thigh, flat, head }: Rest): Move => (animal, legs, bones) => {
  const { species: { elbow, tail }, build: { legLength }, scale } = animal;
  const thick = tail.thick ?? 0.035;
  const pivots = bones.pivots.map((pivot) => pivot.clone().setZ(0));
  const [breast, hip] = [pivots[0]!, pivots[2]!];
  const restOf = (name: string) => vec(...bones.list.find((bone) => bone.name === name)!.at);
  const high = elbow * legLength * scale;
  // Short legs need less of a turn until the rump is on the ground.
  // Short legs fold less.
  const fold = thigh * clamp(0.2 + legLength, 0.6, 1);
  const lowestOf = (from: number, to: number) => Math.min(...animal.spine.sections.slice(from, to).map(({ bottom }) => bottom.y));
  const sinks = flat > 0 ? [lowestOf(5, animal.keys.chest) - (0.055 + 0.07 * clamp(1 - legLength) + (thick - 0.035) * 0.5) * scale, lowestOf(0, 6) - (0.155 - sink) * scale] as const : [sink * high, 0] as const;
  const seat = animal.spine.sections.slice(0, 5).map(({ bottom }) => bottom.clone().setZ(0).sub(breast));
  const lowest = (angle: number) => Math.min(...seat.map(({ x, y }) => x * Math.sin(angle) + y * Math.cos(angle))) + breast.y - sinks[1];
  // On short legs the thighs need room below the rump.
  const short = 0.05 * clamp((0.85 - legLength) / 0.35);
  let steep = pitch;
  while (steep > 0 && lowest(steep) < (0.025 + thick * 0.68 + short) * scale) steep -= 0.01;
  return clipOf(bones.list, { seconds, frames: Math.round(seconds * 12) }, (t) => {
    const share = smooth(0.04, 0.24, t) * (1 - smooth(0.8, 0.98, t));
    const angle = steep * share;
    const carry = (point: V3) => {
      const own = point.clone().sub(breast).applyAxisAngle(AXIS, angle).add(breast);
      const back = clamp((breast.x - point.x) / (breast.x - hip.x));
      return own.setY(own.y - mix(sinks[0], sinks[1], back) * share);
    };
    const body = turnedBy(angle);
    const pose: Pose = {};
    for (const name of ["pelvis", "back", "chest"]) pose[name] = { at: carry(restOf(name)), turn: body };
    // The neck takes the turn of the body back, so the animal still looks ahead.
    bones.neck.forEach(({ name }, i) => (pose[name] = { turn: turnedBy(angle * (1 - (0.94 * (i + 1)) / bones.neck.length)) }));
    if (head !== undefined) {
      const { neckRaise, headTurn } = animal.build;
      const watched = Math.sin((t - 0.24) * Math.PI * 4) * 0.22;
      Object.assign(pose, neckOf(animal, bones, { neckRaise: mix(neckRaise, Math.min(head, neckRaise), share), headTurn: mix(headTurn, watched, share) }, carry, body, t));
    }
    for (const [i, leg] of legs.entries()) {
      const swing = leg.isFront ? angle * 0.35 : fold * share;
      const pivot = carry(pivots[i]!);
      const root = leg.joints[0].clone().setZ(0).sub(pivots[i]!).applyAxisAngle(AXIS, swing).add(pivot).divideScalar(scale);
      const angles = leg.isFront ? frontLeg(leg, root, flat * share, scale) : hindLeg(leg, root, share);
      const name = LEGS[i]!;
      pose[`${name}Shoulder`] = { at: pivot.clone().setZ(leg.joints[0].z), turn: turnedBy(swing) };
      (["Upper", "Lower", "Foot"] as const).forEach((joint, j) => (pose[name + joint] = { turn: turnedBy(angles[j]! - leg.turns[j]!) }));
    }
    return { ...pose, ...tailOnGround(bones, carry(restOf(bones.tails[0]!)), share, angle, thick * scale) };
  });
};
