/** How a frog moves: it breathes with its throat, hops, swims and calls. All places are in lengths of the frog. */
import { Matrix4, Quaternion } from "../../../maths/index.ts";
import { clamp, mix, smooth, type V3, vec } from "../../../kit/animal.ts";
import { type Bone, type Clip, clipOf, type Placed, type Pose } from "../../../kit/rig.ts";
import { FIRST } from "./bones.ts";
import { bend, type Frame, type Limb } from "./frame.ts";

export interface Mover { frame: Frame; bones: readonly Bone[]; scale: number; floor: number; sac: { way: V3; reach: number; /** Its lowest place at rest. */ low: V3 }; hop: number; high: number; breath: number; tail: number; thick: number; /** From the root of the toes to the end of the longest one. */ toes: number }
interface Leg { palm: V3; /** How far the heel stands up, and how far the toes point back. */ heel: number; point: number }
interface Arm { end: V3; point: number }
interface Moment { at: V3; pitch: number; look?: number; /** The knees stay level with the body. */ isFlat?: boolean; throat?: number; sac?: number; legs?: readonly Leg[]; arms?: readonly Arm[] }

const Z = vec(0, 0, 1);
function basis(way: V3, side: V3): Matrix4 {
  const along = way.clone().normalize();
  const out = side.clone().addScaledVector(along, -side.dot(along)).normalize();
  return new Matrix4().makeBasis(along, out, along.clone().cross(out));
}
/** Turns a bone with its joint: it keeps the side to which the joint bends, so nothing twists. */
function turned(way: V3, hinge: V3, wayNow: V3, hingeNow: V3): Quaternion {
  return new Quaternion().setFromRotationMatrix(basis(wayNow, hingeNow).multiply(basis(way, hinge).transpose()));
}
const hingeOf = (root: V3, joint: V3, end: V3): V3 => joint.clone().sub(root).cross(end.clone().sub(joint));
/** A leaning trunk stays over the ground. */
function lifted({ frame, tail, sac }: Mover, carried: (place: V3) => V3, blown: number): number {
  const end = frame.at(0.03).at.clone().add(vec(-0.02 - 0.62 * tail, 0, 0)).setY(tail > 0.03 ? 0.016 : 1);
  const low = (move: (place: V3) => V3) => Math.min(move(end).y, move(sac.low.clone().addScaledVector(sac.way, sac.reach * blown)).y, ...frame.sections.map(({ at, up, under }) => move(at.clone().addScaledVector(up, -under)).y));
  return Math.max(Math.min(low((place) => place), 0.01) - low(carried), 0);
}
const between = (from: V3, to: V3) => new Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize());

/** Knee and elbow turn up around their limb until they are over the ground. */
function bendOver(low: number, ...[root, end, first, second, pole]: Parameters<typeof bend>): ReturnType<typeof bend> {
  let own = bend(root, end, first, second, pole);
  for (let i = 1; i <= 6 && own.joint.y < low; i++) own = bend(root, end, first, second, pole.clone().lerp(vec(0, 1, 0), i / 6));
  return own;
}

/** Toes that point back or down, as far as they have room over the ground. */
function pointed(full: Quaternion, way: V3, point: number, high: number, long: number): Quaternion {
  for (let share = point; share > 0.05; share *= 0.75) {
    const turn = new Quaternion().slerp(full, share);
    if (high + way.clone().applyQuaternion(turn).y * long > 0.02) return turn;
  }
  return new Quaternion();
}

function poseOf(mover: Mover, moment: Moment): Pose {
  const { frame, bones, scale, floor, sac } = mover;
  const pose: Record<string, Placed> = {};
  const set = (bone: number, at: V3, turn: Quaternion) => {
    pose[bones[bone]!.name] = { at: at.clone().multiplyScalar(scale).setY(at.y * scale - floor), turn };
  };
  const rest = (bone: number) => vec(...bones[bone]!.at).setY(bones[bone]!.at[1] + floor).multiplyScalar(1 / scale);
  const pivot = rest(0);
  const trunk = new Quaternion().setFromAxisAngle(Z, moment.pitch);
  const carriedTo = (at: V3) => (place: V3) => place.clone().sub(pivot).applyQuaternion(trunk).add(pivot).add(at);
  const carried = carriedTo(moment.at.clone().add(vec(0, lifted(mover, carriedTo(moment.at), moment.sac ?? 0), 0)));
  set(0, carried(pivot), trunk);
  const head = trunk.clone().multiply(new Quaternion().setFromAxisAngle(Z, moment.look ?? 0));
  const nape = rest(1);
  const onHead = (place: V3) => place.clone().sub(nape).applyQuaternion(head).add(carried(nape));
  set(1, carried(nape), head);
  const { up } = frame.at(0.8);
  set(2, onHead(rest(2).addScaledVector(up, -0.02 * (moment.throat ?? 0))), head);
  set(3, onHead(rest(3).addScaledVector(sac.way, sac.reach * (moment.sac ?? 0))), head);

  frame.hind.forEach((leg, i) => {
    const { palm, heel, point } = moment.legs?.[i] ?? { palm: leg.palm, heel: 0, point: 0 };
    const root = carried(leg.root);
    const back = leg.end.clone().sub(leg.palm);
    const long = back.length();
    const ankle = palm.clone().addScaledVector(back.normalize().lerp(root.clone().sub(palm).normalize(), heel).normalize(), long);
    const { thigh, shank } = lengthsOf(leg);
    const pole = moment.isFlat ? vec(0.3, 0.05, Math.sign(leg.root.z)) : poleOf(leg).applyQuaternion(trunk);
    const { joint, end } = bendOver(Math.min(mover.thick, leg.joint.y), root, ankle, thigh, shank, pole);
    const [first, way] = [FIRST[i as 0], palm.clone().sub(end).normalize()];
    const [hinge, now] = [hingeOf(leg.root, leg.joint, leg.end), hingeOf(root, joint, end)];
    set(first, root, turned(leg.joint.clone().sub(leg.root), hinge, joint.clone().sub(root), now));
    set(first + 1, joint, turned(leg.end.clone().sub(leg.joint), hinge, end.clone().sub(joint), now));
    set(first + 2, end, turned(leg.palm.clone().sub(leg.end), hinge, way, now));
    set(first + 3, end.clone().addScaledVector(way, long), pointed(between(leg.way, way), leg.way, point, end.y + way.y * long, mover.toes));
  });
  frame.front.forEach((arm, i) => {
    const { end: wish, point } = moment.arms?.[i] ?? { end: arm.end, point: 0 };
    const root = carried(arm.root);
    const { thigh, shank } = lengthsOf(arm);
    const { joint, end } = bendOver(Math.min(mover.thick * 1.1, arm.joint.y), root, wish, thigh, shank, poleOf(arm));
    const first = FIRST[(i + 2) as 2];
    const [hinge, now] = [hingeOf(arm.root, arm.joint, arm.end), hingeOf(root, joint, end)];
    set(first, root, turned(arm.joint.clone().sub(arm.root), hinge, joint.clone().sub(root), now));
    set(first + 1, joint, turned(arm.end.clone().sub(arm.joint), hinge, end.clone().sub(joint), now));
    set(first + 2, end, pointed(between(arm.way, end.clone().sub(joint).normalize()), arm.way, point, end.y, mover.toes * 0.62));
  });
  return pose;
}
const lengthsOf = (limb: Limb) => ({ thigh: limb.root.distanceTo(limb.joint), shank: limb.joint.distanceTo(limb.end) });
/** The side to which knee or elbow stands out at rest. */
const poleOf = (limb: Limb): V3 => {
  const way = limb.end.clone().sub(limb.root).normalize();
  const out = limb.joint.clone().sub(limb.root);
  return out.addScaledVector(way, -out.dot(way)).normalize();
};
const wave = (t: number) => 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
const still = (): V3 => vec(0, 0, 0);

function hop(mover: Mover): Clip {
  const { frame, hop: far, high } = mover;
  const seconds = 0.95;
  const reach = frame.lengths.thigh + frame.lengths.shank + frame.lengths.tarsus;
  return clipOf(mover.bones, { seconds, frames: 30, speed: (far * mover.scale) / seconds, leaps: true }, (t) => {
    const gone = far * t;
    const up = clamp((t - 0.3) / 0.44, 0, 1);
    const crouch = smooth(0, 0.14, t) * smooth(0.24, 0.16, t) + 0.8 * smooth(0.7, 0.8, t) * smooth(1, 0.84, t);
    const start = Math.min(reach * 0.62, far * 0.4);
    const x = t < 0.32 ? start * smooth(0.16, 0.36, t) * 1.05 : mix(start * 0.98, far, Math.sin((clamp((t - 0.32) / 0.46, 0, 1) * Math.PI) / 2) ** 1.15);
    const y = high * 4 * up * (1 - up) + 0.1 * smooth(0.16, 0.3, t) * smooth(0.74, 0.6, t) - 0.018 * crouch;
    const at = vec(x, y, 0);
    const pitch = 0.45 * smooth(0.14, 0.32, t) * smooth(0.62, 0.42, t) - 0.3 * smooth(0.5, 0.68, t) * smooth(0.95, 0.76, t);
    const left = smooth(0.34, 0.46, t);
    const lands = smooth(0.5, 0.8, t);
    const legs = frame.hind.map((leg): Leg => {
      const side = Math.sign(leg.root.z);
      const trail = leg.root.clone().add(at).add(vec(-reach * 0.7, -0.1, side * 0.05));
      const palm = leg.palm.clone().lerp(trail, left);
      const home = leg.palm.clone().add(vec(far, 0.16 * smooth(0.8, 0.6, t), 0));
      palm.lerp(home, lands);
      palm.y = Math.max(palm.y, leg.palm.y);
      return { palm, heel: 0.9 * smooth(0.18, 0.32, t) * smooth(0.78, 0.58, t), point: 0.85 * left * smooth(0.76, 0.56, t) };
    });
    const arms = frame.front.map((arm): Arm => {
      const side = Math.sign(arm.root.z);
      const tucked = arm.root.clone().add(at).add(vec(-0.16, -0.12, side * 0.1));
      const end = arm.end.clone().lerp(tucked, smooth(0.2, 0.34, t)).lerp(arm.end.clone().add(vec(far, 0.02 * smooth(0.74, 0.7, t), 0)), smooth(0.48, 0.74, t));
      return { end, point: 0.7 * smooth(0.22, 0.34, t) * smooth(0.68, 0.5, t) };
    });
    // The frame of the object goes along with the mean speed.
    const back = vec(-gone, 0, 0);
    at.add(back);
    for (const { palm } of legs) palm.add(back);
    for (const { end } of arms) end.add(back);
    return poseOf(mover, { at, pitch, look: -0.6 * pitch, legs, arms });
  });
}

function swim(mover: Mover): Clip {
  const { frame } = mover;
  const reach = frame.lengths.thigh + frame.lengths.shank + frame.lengths.tarsus;
  const { along } = frame.at(0.35);
  const level = -Math.asin(clamp(along.y, -1, 1));
  return clipOf(mover.bones, { seconds: 1.4, frames: 32, speed: 2.2 * mover.scale, leaps: true }, (t) => {
    // Out in a short time, then it glides, and draws the legs in slowly.
    const kick = smooth(0, 0.2, t) * smooth(1, 0.55, t);
    const at = vec(0.1 * kick - 0.05, 0.42 + 0.02 * Math.sin(t * Math.PI * 2), 0);
    const pitch = level + 0.06 * Math.sin(t * Math.PI * 2);
    const legs = frame.hind.map((leg): Leg => {
      const side = Math.sign(leg.root.z);
      const wide = Math.sin(Math.PI * clamp(kick, 0, 1)) * 0.16 * (t < 0.3 ? 1 : 0.3);
      const palm = leg.root.clone().add(at).add(vec(mix(-0.14, -reach * 0.74, kick), mix(-0.03, 0, kick), side * (mix(0.36, 0.1, kick) + wide)));
      return { palm, heel: mix(0.15, 1, kick), point: mix(0.1, 0.9, kick) };
    });
    const arms = frame.front.map((arm): Arm => ({ end: arm.root.clone().add(at).add(vec(mix(0.12, -0.3 * (frame.lengths.fore / 0.23), kick), -0.09, Math.sign(arm.root.z) * mix(0.22, 0.12, kick))), point: 0.9 * kick }));
    return poseOf(mover, { at, pitch, look: -0.14 * level, isFlat: true, legs, arms });
  });
}

export const frogMoves = (mover: Mover): Record<string, Clip> => ({
  // The throat pumps fast and small, and rests now and then.
  Idle: clipOf(mover.bones, { seconds: 4, frames: 96 }, (t) => poseOf(mover, { at: vec(0, 0.004 * wave(t * 2), 0), pitch: 0.012 * wave(t * 2), look: 0.05 * smooth(0.55, 0.62, t) * smooth(0.96, 0.88, t), throat: mover.breath * wave(t * 11) * (1 - 0.8 * smooth(0.5, 0.56, t) * smooth(0.68, 0.62, t)) })),
  Hop: hop(mover),
  Swim: swim(mover),
  Croak: clipOf(mover.bones, { seconds: 2.4, frames: 60 }, (t) => {
    const u = (t * 3) % 1;
    const full = smooth(0.05, 0.3, u) * smooth(0.95, 0.62, u);
    return poseOf(mover, { at: still(), pitch: 0.03 * smooth(0, 0.1, t) * smooth(1, 0.9, t) + 0.015 * full, look: 0.08 * full, throat: 0.7 * full, sac: full });
  }),
});
