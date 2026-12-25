/** How birds move: the feet stand still on the ground, and on a walk the head stands still too, and then goes forward in one step. */
import * as MATHS from "../../maths/index.ts";
import { clamp, mix, smooth, type V3, vec } from "../animal/skin.ts";
import { type Clip, clipOf, type Pose } from "../rig.ts";
import { type BirdBones, legBone, lowest, NECK, SIDES } from "./bones.ts";
import { type Bird, hockFor } from "./species.ts";
import { flightPose } from "./flight.ts";
import { STATIONS } from "./wing.ts";

const [X, Y, Z] = [vec(1, 0, 0), vec(0, 1, 0), vec(0, 0, 1)];
const spin = (axis: V3, angle: number) => new MATHS.Quaternion().setFromAxisAngle(axis, angle);
const wrap = (t: number) => t - Math.floor(t);

export interface Stance {
  /** Where the trunk goes, in metres, and how far it tips up. */
  shift?: V3;
  tilt?: number;
  /** The bend of the neck, as in `bendOf`. */
  bend?: number;
  /** The head goes there on top of it, in metres, and the neck follows. */
  head?: V3;
  /** The head to the side and down, in radians. */
  look?: number;
  nod?: number;
  /** How far the bill is open, in radians. */
  gape?: number;
  open?: number;
  raise?: number;
  tail?: number;
  /** How far the trunk rolls to a side, how far the ends of the wings bend up, and where the feet are in the air: under the tail. */
  bank?: number;
  bent?: number;
  tucked?: number;
  /** For each foot: how far it is from its place, and how far the heel is up. */
  feet?: readonly [Step, Step];
}
interface Step {
  shift: V3;
  heel: number;
}

/** The bones of one wing, on a trunk that is turned and carried. */
function wingPose(bird: Bird, bones: BirdBones, s: number, { open, raise, bent }: { open: number; raise: number; bent: number }, trunk: MATHS.Quaternion, carried: (p: V3) => V3): Pose {
  const pose: Pose = {};
  const name = SIDES[s]!;
  const [rest, now] = [bones.wings[s]!(bones.open), bones.wings[s]!(open, raise)];
  for (let i = 0; i < STATIONS; i++) {
    const [from, to] = [rest.frame(i / (STATIONS - 1)), now.frame(i / (STATIONS - 1))];
    pose[`${name}Wing${i + 1}`] = { at: carried(to.at), turn: trunk.clone().multiply(to.turn).multiply(from.turn.clone().invert()) };
  }
  if (bird.species.wing.flies) for (const [bone, { at, turn }] of Object.entries(flightPose(bird, name, rest, now, bent))) pose[bone] = { at: carried(at), turn: trunk.clone().multiply(turn) };
  return pose;
}

/** How far the foot turns under the tail, in radians. */
const TUCKED = 2.8;
/** All bones of a bird for a stance. */
export function poseOf(bird: Bird, bones: BirdBones, { shift = vec(0, 0), tilt = 0, bend = bird.bend, head = vec(0, 0), look = 0, nod = 0, gape = 0, open = bones.open, raise = 0, tail = 0, bank = 0, bent = 0, tucked = 0, feet }: Stance): Pose {
  const { neck, toes, wing: { flies: { pitch, tucks = 1 } = { pitch: 0 } } } = bird.species;
  const pose: Pose = {};
  const hip = vec(...bones.list[0]!.at);
  const trunk = spin(X, bank).multiply(spin(Z, tilt));
  const carried = (p: V3) => p.clone().sub(hip).applyQuaternion(trunk).add(hip).add(shift);
  pose.body = { at: hip.clone().add(shift), turn: trunk };
  for (const [i, key] of [...neck.joints, neck.head].entries()) {
    const [now, rest] = [bird.neckAt(key, bend), bird.neckAt(key, bird.bend)];
    const share = [0.12, 0.42, 0.78, 1][i]!;
    const own = spin(Z, now.turn - rest.turn + (i === 3 ? nod : i === 2 ? nod * 0.4 : 0));
    pose[NECK[i]!] = { at: carried(now.at).addScaledVector(head, share), turn: trunk.clone().multiply(spin(Y, look * [0, 0.12, 0.5, 1][i]!)).multiply(own) };
  }
  if (gape > 0) pose.jaw = { turn: pose.head!.turn!.clone().multiply(spin(Z, -gape)) };
  pose.tail = { turn: trunk.clone().multiply(spin(Z, -tail)) };
  for (const [s, leg] of bird.legs.entries()) {
    const hipAt = carried(leg.hip);
    // In the air the knee goes back and up into the feathers of the belly.
    const knee = carried(leg.knee.clone().add(vec(-0.15, 0.12, -0.05 * leg.side).multiplyScalar(tucked * tucks * bird.scale)));
    // The foot turns over the end of its toes.
    const tip = leg.ankle.clone().add(vec((toes.length + toes.claw * 0.75) * bird.scale, 0)).setY(0);
    const over = (heel: number) => leg.ankle.clone().sub(tip).applyQuaternion(spin(Z, -heel)).add(tip);
    // Tucked, the leg lies along the belly and the toes point to the tail.
    const under = carried(leg.knee).add(vec(-0.44, 0.08).applyQuaternion(spin(Z, tilt + pitch * 0.92 - 0.1)).multiplyScalar(bird.scale)).sub(over(TUCKED));
    const step = tucked > 0 ? { shift: under.multiplyScalar(tucked), heel: TUCKED * tucked } : (feet?.[s] ?? { shift: vec(0, 0), heel: 0 });
    const ankle = over(step.heel).add(step.shift);
    const hock = hockFor(knee, ankle, leg.knee.distanceTo(leg.hock), leg.hock.distanceTo(leg.ankle));
    const turned = (a: V3, b: V3, c: V3, d: V3) => spin(Z, Math.atan2(d.y - c.y, d.x - c.x) - Math.atan2(b.y - a.y, b.x - a.x));
    const name = SIDES[s]!;
    pose[`${name}Thigh`] = { at: hipAt, turn: trunk };
    pose[`${name}Shin`] = { at: knee, turn: turned(leg.knee, leg.hock, knee, hock) };
    pose[`${name}Shank`] = { at: hock, turn: turned(leg.hock, leg.ankle, hock, ankle) };
    pose[`${name}Foot`] = { at: ankle, turn: spin(Z, -step.heel) };
    Object.assign(pose, wingPose(bird, bones, s, { open, raise, bent }, trunk, carried));
  }
  return pose;
}
/** The numbers of the bones of one leg: shank and foot. */
export const legHolds = (side: number) => ({ shank: [[legBone(side) + 2, 1]] as const, foot: [[legBone(side) + 3, 1]] as const });
/** How far a sitting bird has to go up to stand. */
export const rising = (bird: Bird) => vec(0, bird.build.floats ? 0 : Math.max(bird.standing - bird.lift, 0));

export interface Stride {
  seconds: number;
  /** The length of a full step, in parts of the height. */
  long: number;
  stands: number;
  lift: number;
  /** The part of half a step in which the head stands still. */
  holds: number;
  /** How far the trunk goes from side to side, in parts of the height. */
  sway?: number;
}
export const stride = ({ seconds, long, stands, lift, holds, sway = 0.012 }: Stride) => (bones: BirdBones) => (bird: Bird): Clip => {
  const { scale } = bird;
  const reach = long * scale * stands;
  const speed = (long * scale) / seconds;
  const up = rising(bird);
  const foot = (t: number): Step => {
    const p = wrap(t);
    if (p < stands) {
      const s = p / stands;
      return { shift: vec(reach * (0.5 - s), 0), heel: 0.55 * smooth(0.68, 1, s) };
    }
    const s = (p - stands) / (1 - stands);
    return { shift: vec(mix(-reach / 2, reach / 2, smooth(0, 1, s)), lift * scale * Math.sin(Math.PI * s) ** 1.2), heel: 0.55 * (1 - smooth(0, 0.55, s)) + 0.35 * Math.sin(Math.PI * Math.min(s * 1.3, 1)) };
  };
  return clipOf(bones.list, { seconds, frames: 40, speed }, (t) => {
    const h = wrap(t * 2);
    // While the head stands still in the world, it goes back on the body.
    const far = (long * scale * holds) / 2;
    const head = h < holds ? mix(far / 2, -far / 2, h / holds) : mix(-far / 2, far / 2, smooth(0, 1, (h - holds) / (1 - holds)));
    const beat = Math.sin(t * Math.PI * 4 - 0.5);
    return poseOf(bird, bones, { shift: up.clone().add(vec(0, 0.012 * scale * beat - 0.012 * scale, sway * scale * Math.sin(t * Math.PI * 2))), tilt: 0.02 * beat, head: vec(head, -0.012 * scale * beat), tail: 0.04 * beat, feet: [foot(t), foot(t + 0.5)] });
  });
};

interface Peck {
  seconds: number;
  tilt: number;
  /** How far the neck may bend: a thick one gets folds before a slim one. */
  most: number;
  /** How far the trunk may sink for it, in parts of the height. A bird with long thighs would kneel on the ground. */
  sink: number;
  pecks: number;
}
type Reach = Pick<Peck, "tilt" | "most" | "sink">;
/** The stance in which the bill is on the ground, and how far the bill is over it, in metres. */
function reachDown(bird: Bird, bones: BirdBones, { tilt, most, sink }: Reach) {
  const { scale, species: { head, neck } } = bird;
  // A sitting bird stays low.
  const up = rising(bird).multiplyScalar(0.8);
  // A low round bird has no room to tip over: its neck does more of the way.
  const room = clamp((lowest(bird).y + up.y - 0.05 * scale) / (0.17 * scale));
  const rest = bird.onHead(...head.upper.at(-1)![1]).sub(bird.neckAt(neck.head, bird.bend).at);
  // A flat bill has to turn further down than a steep one, or the wattles come to the ground first.
  const [eye, end] = [head.eye.at, head.upper.at(-1)![1]];
  const NOD = 1.35 + Math.atan2(end[1] - eye[1], end[0] - eye[0]);
  const stance = (bend: number, more: number): Stance => ({ shift: vec(0, -sink * (0.4 + 0.6 * more) * scale * room).add(up), tilt: -tilt * mix(0.35, 1, room) - 0.22 * more * room, bend, nod: NOD });
  const over = (bend: number, more: number) => {
    const { head: own } = poseOf(bird, bones, stance(bend, more));
    return own!.at!.y + rest.clone().applyQuaternion(own!.turn!).y;
  };
  // The first bend that brings the bill to the ground. Beyond it the neck would curl under the bird, so then the trunk goes down.
  let [low, more] = [bird.bend, 0];
  for (; more <= 1; more += 0.25) {
    for (let bend = bird.bend; bend < most && over(low, more) > 0.012 * scale; bend += 0.03) if (over(bend, more) < over(low, more)) low = bend;
    if (over(low, more) <= 0.012 * scale) break;
  }
  more = Math.min(more, 1);
  return { stance: stance(low, more), gap: over(low, more) };
}
/** If the bill comes to the ground. A bird that is too stiff or too high does not get the move. */
export const reachesGround = (bird: Bird, bones: BirdBones, way: Reach): boolean => reachDown(bird, bones, way).gap < 0.03 * bird.scale;

/** Down to the ground with the bill, two or three quick pecks, and up again to look around. */
export const peck = ({ seconds, pecks, ...way }: Peck) => (bones: BirdBones) => (bird: Bird): Clip => {
  const { stance: low } = reachDown(bird, bones, way);
  const up = rising(bird).multiplyScalar(0.8);
  return clipOf(bones.list, { seconds, frames: 60 }, (t) => {
    const down = smooth(0.08, 0.26, t) * smooth(0.92, 0.74, t);
    const s = clamp((t - 0.26) / 0.48);
    const by = clamp(down - down * 0.16 * (0.5 - 0.5 * Math.cos(s * Math.PI * 2 * pecks)));
    return poseOf(bird, bones, { shift: up.clone().lerp(low.shift!, down), tilt: low.tilt! * by, bend: mix(bird.bend, low.bend!, by), nod: low.nod! * by, tail: 0.1 * down });
  });
};

/** Stretches up with the neck forward, opens the bill, holds the call, and sinks down again. */
export const crow = ({ seconds, tail = 0.12 }: { seconds: number; /** How far the tail goes down with it. A long one takes less than 0, so that it stays off the ground. */ tail?: number }) => (bones: BirdBones) => (bird: Bird): Clip => {
  const { scale } = bird;
  const up = rising(bird);
  return clipOf(bones.list, { seconds, frames: 72 }, (t) => {
    const breath = smooth(0.04, 0.16, t) * smooth(0.3, 0.2, t);
    const stretch = smooth(0.18, 0.34, t) * smooth(0.95, 0.76, t);
    const call = smooth(0.26, 0.34, t) * smooth(0.8, 0.7, t);
    const shiver = 0.012 * Math.sin(t * Math.PI * 2 * 16) * call;
    return poseOf(bird, bones, {
      shift: up.clone().add(vec(0.02 * stretch, 0.03 * stretch - 0.03 * breath, 0).multiplyScalar(scale)),
      tilt: 0.16 * stretch - 0.06 * breath,
      bend: bird.bend - 0.24 * stretch + 0.3 * breath + shiver,
      head: vec(0.05, 0.05).multiplyScalar(scale * stretch),
      nod: 0.1 * stretch - 0.15 * breath,
      gape: 0.55 * call * (0.88 + 0.12 * Math.cos(t * Math.PI * 14)),
      tail: -tail * stretch,
    });
  });
};

/** Birds look with one eye and then with the other: quick turns, and still between them. */
export const lookAround = ({ seconds }: { seconds: number }) => (bones: BirdBones) => (bird: Bird): Clip => {
  const stops = [[0, 0, 0], [0.12, 0.9, 0.05], [0.34, 0.55, -0.1], [0.5, -0.8, 0], [0.7, -1, 0.12], [0.86, 0, 0], [1, 0, 0]] as const;
  return clipOf(bones.list, { seconds, frames: 60 }, (t) => {
    const i = Math.max(stops.findIndex(([at]) => at > t) - 1, 0);
    const [a, b] = [stops[i]!, stops[i + 1]!];
    const k = smooth(b[0] - 0.05, b[0], t);
    return poseOf(bird, bones, { look: mix(a[1], b[1], k), nod: mix(a[2], b[2], k), bend: bird.bend - 0.12 * smooth(0, 0.12, t) * smooth(1, 0.88, t) });
  });
};

/** On the water: the body rides the waves, the tail wags, and the head goes a little to and fro. */
export const swim = ({ seconds }: { seconds: number }) => (bones: BirdBones) => (bird: Bird): Clip =>
  clipOf(bones.list, { seconds, frames: 60 }, (t) => {
    const wave = Math.sin(t * Math.PI * 4);
    const wag = Math.sin(t * Math.PI * 24) * smooth(0.55, 0.62, t) * smooth(0.8, 0.72, t);
    return poseOf(bird, bones, { shift: vec(0, 0.005 * (1 + wave), 0.006 * Math.sin(t * Math.PI * 2)).multiplyScalar(bird.scale), tilt: 0.025 * Math.cos(t * Math.PI * 4), head: vec(0.025 * Math.sin(t * Math.PI * 8) * bird.scale, 0), look: 0.35 * Math.sin(t * Math.PI * 2), tail: 0.1 * wag });
  });

/** Down on the belly, a rest, and up again. */
export const settle = ({ seconds }: { seconds: number }) => (bones: BirdBones) => (bird: Bird): Clip => {
  const far = Math.max(lowest(bird).y - 0.02 * bird.scale, 0);
  return clipOf(bones.list, { seconds, frames: 60 }, (t) => {
    const down = smooth(0.05, 0.3, t) * smooth(0.95, 0.72, t);
    return poseOf(bird, bones, { shift: vec(0, -far * down), tilt: 0.05 * Math.sin(down * Math.PI), bend: bird.bend + 0.12 * down });
  });
};

/** A goose that warns: the neck goes low and forward, the bill opens, the wings come half open, and the head swings a little. */
export const hiss = ({ seconds, low = 1.3, open: wide = 0.45 }: { seconds: number; /** How far the neck bends. */ low?: number; open?: number }) => (bones: BirdBones) => (bird: Bird): Clip => {
  const up = rising(bird);
  return clipOf(bones.list, { seconds, frames: 72 }, (t) => {
    const out = smooth(0.03, 0.24, t) * smooth(0.97, 0.78, t);
    const breath = smooth(0.2, 0.28, t) * smooth(0.8, 0.72, t);
    const swing = Math.sin(t * Math.PI * 6) * breath;
    const bend = mix(bird.bend, Math.max(low, bird.bend), out);
    return poseOf(bird, bones, {
      shift: up.clone().add(vec(0.02, -0.02).multiplyScalar(out * bird.scale)),
      tilt: -0.1 * out,
      bend: bend + 0.05 * swing,
      // The bill stays level, however far the neck bends.
      nod: 0.95 * (bend - bird.bend),
      look: 0.16 * swing,
      gape: 0.34 * breath * (0.9 + 0.1 * Math.cos(t * Math.PI * 20)),
      open: mix(bones.open, Math.max(wide, bones.open), out),
      raise: out * (0.3 + 0.06 * swing),
      tail: -0.12 * out,
    });
  });
};

/** Stretches up, opens both wings, beats them, and folds them again. */
export const flap = ({ seconds, beats, up: high, down: low, tail = 0.15 }: { seconds: number; beats: number; up: number; down: number; tail?: number }) => (bones: BirdBones) => (bird: Bird): Clip => {
  const up = rising(bird);
  return clipOf(bones.list, { seconds, frames: 72 }, (t) => {
    const open = smooth(0.04, 0.2, t) * smooth(0.98, 0.82, t);
    const s = clamp((t - 0.14) / 0.72);
    const wave = Math.cos(s * Math.PI * 2 * beats);
    return poseOf(bird, bones, { shift: up, tilt: 0.14 * open, bend: bird.bend - 0.12 * open, open: mix(bones.open, 1, open) * (1 - 0.12 * open * Math.max(-Math.sin(s * Math.PI * 2 * beats), 0)), raise: open * mix(-low, high, 0.5 + 0.5 * wave), tail: -tail * open });
  });
};

interface Hop {
  seconds: number;
  /** How far and how high one hop goes, in parts of the height, and the part of the time on the ground. */
  long: number;
  high: number;
  stands: number;
}
/** Both feet push together, and the bird flies a short way over the ground. */
export const hop = ({ seconds, long, high, stands }: Hop) => (bones: BirdBones) => (bird: Bird): Clip => {
  const { scale } = bird;
  const reach = long * scale * stands;
  const up = rising(bird);
  return clipOf(bones.list, { seconds, frames: 32, speed: (long * scale) / seconds }, (t) => {
    const s = Math.min(t / stands, 1);
    const air = t > stands ? (t - stands) / (1 - stands) : 0;
    const arc = 4 * air * (1 - air);
    const foot = (late: number): Step => {
      const over = smooth(0, 1, air);
      return { shift: vec(t < stands ? reach * (0.5 - s) : mix(-reach / 2, reach / 2, over), (high + 0.05 + late) * scale * arc), heel: 0.5 * smooth(0.6, 1, s) * (1 - smooth(0, 0.6, air)) };
    };
    // It lands with bent legs, sinks a little and pushes off.
    const sinks = Math.sin(Math.PI * s) * (t < stands ? 1 : 0);
    return poseOf(bird, bones, {
      shift: up.clone().add(vec(0, (high * arc - 0.05 * sinks - 0.012) * scale)),
      tilt: 0.1 * smooth(0.5, 1, s) * (1 - air) - 0.06 * sinks,
      bend: bird.bend + 0.12 * sinks,
      tail: 0.12 * arc,
      feet: [foot(0), foot(0.012)],
    });
  });
};
