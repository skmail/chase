/** How four-legged animals move. The timing of the feet comes from the species, measured on photo series. */
import * as MATHS from "../../maths/index.ts";
import { clipOf, type Pose } from "../rig.ts";
import { middleOf, shapeAnimal } from "./body.ts";
import { LEGS } from "./bones.ts";
import { down, fetlockOver } from "./legs.ts";
import { clamp, mix, type Section, smooth, type V3, vec } from "./skin.ts";
import { atPace } from "./pace.ts";
import type { Animal, Bones, Build, Leg, Move, Pair } from "./species.ts";

const AXIS = vec(0, 0, 1);
const turnedBy = (angle: number) => new MATHS.Quaternion().setFromAxisAngle(AXIS, angle);
export const still = (point: V3) => point;
const wrap = (t: number) => t - Math.floor(t);

export interface Gait {
  /** Seconds of one full step of an animal of this height in metres. */
  seconds: number;
  height: number;
  /** The part of the time that a front foot stands. A hind foot that goes further stands longer, or it would slide: see `standsOf`. */
  stands: number;
  /** When each foot comes down, in the order of LEGS. */
  lands: readonly [number, number, number, number];
  /** How far a foot comes down before its resting place, and how far behind it leaves the ground: front and hind, in parts of the height. */
  front: readonly [number, number];
  hind: readonly [number, number];
  /** How far a foot in the air goes on behind the body and reaches out before it comes down. */
  fling: number;
  /** How high the toe comes, and how far the foot tips back in the air. */
  lift: readonly [front: number, hind: number];
  tip: readonly [front: number, hind: number];
  /** How often the body goes up and down in a full step, and how far: into the legs, and up when it flies. */
  beats: 1 | 2;
  bounce: number;
  /** The moment when the body is lowest, over the front and over the hind legs. */
  lowest: readonly [front: number, hind: number];
  /** How much of the reach comes from shoulder blade and thigh. */
  swing: readonly [front: number, hind: number];
  /** The neck: how far it goes to its height in this movement, that height, and how much it nods. */
  neck: readonly [to: number, height: number, nod: number];
  /** How far the neck may go below its own height: the skin of a soft throat gives way only so far. Not given: as far as `neck` says. */
  sinks?: number;
  /** The tail lifts in the wind. */
  tail: number;
  /** How far the foot rolls over its toe before it leaves the ground, 0.6 when nothing is said. A leg without room to fold rolls less. */
  roll?: number;
  /** The back bends in a gallop: how far the hips turn against the chest, in radians, and when they are furthest under the body. */
  flex?: Pair;
  /** How much lower the body goes than it stands, in parts of the height. A leg that cannot fold further holds it up. */
  crouch?: number;
}
/** Moments of one step. A foot that stands only for a short time needs more of them. */
const framesOf = ({ stands }: Gait) => Math.max(32, Math.ceil(5 / stands / 4) * 4);
/** The smallest angle between the two long bones of a leg. */
const FOLDED = 1.15;
/** From the root of a leg to its fetlock when it is folded. */
export const foldedTo = ([a, b]: Pair) => Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(FOLDED));

interface Foot {
  fetlock: V3;
  tip: number;
  stands: boolean;
}

/** The ground moves with one speed under all feet, so the time that a foot stands goes with its way over the ground. */
export const standsOf = ({ front, hind, stands }: Gait, isFront: boolean): number => (isFront ? stands : (stands * (hind[0] + hind[1])) / (front[0] + front[1]));

/** Where a foot is at a moment of its own step. 0 is when it comes down. It stands still on the ground, and the ground moves back. */
function footAt(gait: Gait, { isFront, shape, neutral: rest }: Leg, long: number, ground: number, p: number): Foot {
  const [ahead, behind] = (isFront ? gait.front : gait.hind).map((part) => part * long) as [number, number];
  const n = isFront ? 0 : 1;
  const { roll = 0.6 } = gait;
  const stands = standsOf(gait, isFront);
  const s = p / stands;
  if (s < 1) {
    // The heel comes up first, and the foot rolls over the toe.
    const tip = -roll * smooth(0.72, 1.12, s);
    return { fetlock: fetlockOver(vec(rest.x + mix(ahead, -behind, s), ground), shape.foot, tip), tip, stands: true };
  }
  const u = (p - stands) / (1 - stands);
  // The foot leaves and comes down with the speed of the ground.
  const slope = -(ahead + behind) * Math.min((1 - stands) / stands, gait.fling);
  const x = (2 * u ** 3 - 3 * u * u + 1) * -behind + (u ** 3 - 2 * u * u + u) * slope + (-2 * u ** 3 + 3 * u * u) * ahead + (u ** 3 - u * u) * slope;
  // In a fast step the foot comes down steeply, or it would brush over the ground before it stands.
  const high = gait.lift[n]! * long * Math.sin(Math.PI * u ** 0.8) ** mix(0.9, 1.4, smooth(0.1, 0.2, stands));
  const start = -roll * smooth(0.72, 1.12, 1);
  const tip = mix(start, -gait.tip[n]!, smooth(0, 0.34, u)) * (1 - smooth(0.4, 0.92, u)) + 0.12 * Math.sin(Math.PI * clamp((u - 0.7) / 0.3));
  return { fetlock: fetlockOver(vec(rest.x + x, ground + high), shape.foot, tip), tip, stands: false };
}

const round = (list: readonly number[], i: number) => list[(i + list.length) % list.length]!;
/** Lowest and then average of the neighbours, so a line stays under the given one and has no corner. */
function under(line: readonly number[], reach: number): number[] {
  const window = Array.from({ length: reach * 2 + 1 }, (_, k) => k - reach);
  const low = line.map((_, i) => Math.min(...window.map((k) => round(line, i + k))));
  return low.map((_, i) => window.reduce((sum, k) => sum + round(low, i + k) * (reach + 1 - Math.abs(k)), 0) / (reach + 1) ** 2);
}

const flexAt = ({ flex }: Gait, t: number) => (flex ? flex[0] * Math.cos((t - flex[1]) * Math.PI * 2) : 0);
/** A point of the hips after the back bends. Its height over the feet changes too. */
const bentBack = (point: V3, waist: V3, angle: number) => (angle === 0 ? point.clone() : point.clone().sub(waist).applyAxisAngle(AXIS, angle).add(waist));

/** Puts the feet where the step wants them, and finds the joints between body and foot. In parts of the height, as the body was measured. */
class Walker {
  private readonly animal: Animal;
  private readonly legs: readonly Leg[];
  private readonly pivots: V3[];
  private readonly gait: Gait;
  private readonly frames: number;
  /** The place in the back where it bends. */
  private readonly waist: V3;
  private readonly heights: { front: number[]; hind: number[] };

  constructor(animal: Animal, legs: readonly Leg[], pivots: readonly V3[], waist: V3, gait: Gait) {
    this.animal = animal;
    this.legs = legs;
    this.gait = gait;
    this.frames = framesOf(gait);
    this.waist = waist.clone().divideScalar(animal.scale);
    this.pivots = pivots.map((pivot) => pivot.clone().divideScalar(animal.scale));
    const heightsOf = (isFront: boolean) => {
      const free = Array.from({ length: this.frames }, (_, f) => {
        const t = f / this.frames;
        const rooms = legs.flatMap((leg, i) => (leg.isFront === isFront ? [this.roomOver(i, t)] : []));
        // The legs are springs: they give way under the body and then throw it up.
        const bounce = gait.bounce * -Math.cos((t - gait.lowest[isFront ? 0 : 1]) * Math.PI * 2 * gait.beats);
        return Math.min(animal.drop + bounce - (gait.crouch ?? 0), ...rooms);
      });
      // A leg that cannot fold any further holds the body up.
      const held = free.map((_, f) => Math.max(...legs.flatMap((leg, i) => (leg.isFront === isFront ? [this.floorOver(i, f / this.frames)] : []))));
      return under(free, 2).map((rise, f) => Math.min(Math.max(rise, held[f]!), free[f]! + gait.bounce + (gait.crouch ?? 0)));
    };
    this.heights = { front: heightsOf(true), hind: heightsOf(false) };
  }

  private foot(i: number, t: number): Foot {
    const leg = this.legs[i]!;
    return footAt(this.gait, leg, this.animal.build.legLength, this.animal.drop, wrap(t - this.gait.lands[i]!));
  }
  /** Shoulder blade and thigh swing with the foot, so the whole leg takes the step. */
  private swing(i: number, { fetlock }: Foot): number {
    const { isFront, neutral, shape } = this.legs[i]!;
    const rest = fetlockOver(neutral, shape.foot, 0).x;
    return Math.atan2(fetlock.x - rest, this.pivots[i]!.y - this.animal.drop) * this.gait.swing[isFront ? 0 : 1]!;
  }
  /** Where the shoulder blade or thigh turns, with the bend of the back. */
  private pivotAt(i: number, t: number): V3 {
    const pivot = this.pivots[i]!;
    return this.legs[i]!.isFront ? pivot : bentBack(pivot, this.waist, flexAt(this.gait, t));
  }
  private rootAt(i: number, swing: number, pivot: V3): V3 {
    const root = this.legs[i]!.joints[0].clone().divideScalar(this.animal.scale);
    return root.sub(this.pivots[i]!).setZ(0).applyAxisAngle(AXIS, swing).add(pivot);
  }
  /** How much the body may rise before a standing leg is straight. */
  private roomOver(i: number, t: number): number {
    const foot = this.foot(i, t);
    if (!foot.stands) return Infinity;
    const root = this.rootAt(i, this.swing(i, foot), this.pivotAt(i, t));
    const [a, b] = this.legs[i]!.lengths;
    const long = (a + b) * 0.9985;
    return foot.fetlock.y + Math.sqrt(Math.max(long * long - (root.x - foot.fetlock.x) ** 2, 0)) - root.y;
  }

  /** How low the body may come before a leg is folded as far as it can. */
  private floorOver(i: number, t: number): number {
    const foot = this.foot(i, t);
    const root = this.rootAt(i, this.swing(i, foot), this.pivotAt(i, t));
    const least = foldedTo(this.legs[i]!.lengths) * 1.002;
    return foot.fetlock.y + Math.sqrt(Math.max(least ** 2 - (root.x - foot.fetlock.x) ** 2, 0)) - root.y;
  }

  /** Rise of the body over the front and the hind legs. */
  risesAt(t: number): { front: number; hind: number } {
    const at = ({ length, ...list }: number[]) => list[Math.round(wrap(t) * this.frames) % length]!;
    return { front: at(this.heights.front), hind: at(this.heights.hind) };
  }

  /** `carry` brings a point of the resting body to its place now. */
  legsAt(t: number, carry: (point: V3, isFront: boolean) => V3): Pose {
    const pose: Pose = {};
    const { scale } = this.animal;
    for (const [i, { isFront, shape, joints, turns, lengths: [a, b] }] of this.legs.entries()) {
      const foot = this.foot(i, t);
      const swing = this.swing(i, foot);
      const pivot = carry(this.pivots[i]!.clone().multiplyScalar(scale), isFront).divideScalar(scale);
      const root = this.rootAt(i, swing, pivot).setZ(0);
      const way = foot.fetlock.clone().sub(root);
      const far = clamp(way.length(), foldedTo([a, b]), (a + b) * 0.9998);
      const open = Math.acos(clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1));
      const upper = Math.atan2(way.x, -way.y) + (isFront ? open : -open);
      const knee = root.clone().add(down(upper, a));
      const rest = root.clone().add(way.setLength(far)).sub(knee);
      const angles = [upper, Math.atan2(rest.x, -rest.y), shape.foot.angle + foot.tip];
      const name = LEGS[i]!;
      pose[`${name}Shoulder`] = { at: pivot.clone().multiplyScalar(scale).setZ(joints[0].z), turn: turnedBy(swing) };
      (["Upper", "Lower", "Foot"] as const).forEach((joint, j) => (pose[name + joint] = { turn: turnedBy(angles[j]! - turns[j]!) }));
    }
    return pose;
  }
}

const basisOf = ({ top, bottom, side }: Section): MATHS.Quaternion => {
  const up = top.clone().sub(bottom).normalize();
  const across = side.clone().addScaledVector(up, -side.dot(up)).normalize();
  return new MATHS.Quaternion().setFromRotationMatrix(new MATHS.Matrix4().makeBasis(up.clone().cross(across), up, across));
};

/** Neck and head as the form itself has them: raised or in the grass, straight or turned to a side. */
export function neckOf(animal: Animal, bones: Bones, build: Partial<Build>, carry: (point: V3) => V3, turn: MATHS.Quaternion, t: number): Pose {
  const other = shapeAnimal(animal.species, { ...animal.build, ...build });
  const pose: Pose = Object.fromEntries(
    bones.neck.map(({ name, key }) => {
      const [now, rest] = [other.spine.section(key), animal.spine.section(key)];
      return [name, { at: carry(middleOf(now)), turn: turn.clone().multiply(basisOf(now)).multiply(basisOf(rest).invert()) }];
    })
  );
  return { ...pose, ...bones.hanging?.(t, pose.head!.turn!) };
}

/** The tail swings from its root, and its end comes later. */
export function tailOf({ tails }: Bones, swing: (late: number) => number, lift: number): Pose {
  return Object.fromEntries(
    tails.map((name, n) => {
      // However many bones it has, the whole tail moves the same.
      const i = (n / Math.max(tails.length - 1, 1)) * 3;
      return [name, { turn: new MATHS.Quaternion().setFromEuler(new MATHS.Euler(swing(i * 0.09) * (0.5 + i * 0.35), 0, -lift * (1 - i * 0.2))) }];
    })
  );
}

export const gait = (usual: Gait): Move => (animal, legs, bones, pace) => {
  const { build, scale } = animal;
  // A larger animal takes slower steps.
  const slower = usual.seconds * Math.sqrt((build.height * build.legLength) / usual.height);
  const speedOf = (own: Gait, seconds: number) => ((own.front[0] + own.front[1]) * build.legLength * scale) / (own.stands * seconds);
  const { gait, seconds } = pace ? atPace(usual, { speed: speedOf(usual, slower), seconds: slower }, pace) : { gait: usual, seconds: slower };
  const placeOf = (name: string) => vec(...bones.list.find((bone) => bone.name === name)!.at);
  const waist = placeOf("back");
  const walker = new Walker(animal, legs, bones.pivots, waist, gait);
  const [hip, breast] = [bones.pivots[2]!, bones.pivots[0]!];
  return clipOf(bones.list, { seconds, frames: framesOf(gait), speed: speedOf(gait, seconds) }, (t) => {
    const { front, hind } = walker.risesAt(t);
    const pitch = Math.atan2((front - hind) * scale, breast.x - hip.x);
    const body = turnedBy(pitch);
    const bend = flexAt(gait, t);
    const carry = (point: V3) => {
      const over = point.clone().sub(hip).applyAxisAngle(AXIS, pitch).add(hip);
      return over.setY(over.y + hind * scale);
    };
    const [to, high, nod] = gait.neck;
    // The head goes down when a front leg takes the weight. No animal runs with its nose in the grass.
    // The skin of the throat gives way only so far: a high head sinks a part of the way.
    const own = Math.max(build.neckRaise, 0.4);
    const neckRaise = Math.max(mix(own, high, to), own - (gait.sinks ?? 1)) - Math.cos((t - gait.lands[0] - gait.stands / 2) * Math.PI * 2 * gait.beats) * nod;
    const pose: Pose = {
      ...neckOf(animal, bones, { neckRaise: clamp(neckRaise), headTurn: build.headTurn * 0.4 }, carry, body, t),
      ...tailOf(bones, (late) => Math.sin((t - late) * Math.PI * 2) * 0.1, gait.tail),
      ...walker.legsAt(t, (point, isFront) => carry(isFront ? point : bentBack(point, waist, bend))),
      pelvis: { at: carry(bentBack(placeOf("pelvis"), waist, bend)), turn: turnedBy(pitch + bend) },
      back: { at: carry(waist), turn: turnedBy(pitch + bend * 0.45) },
      chest: { at: carry(placeOf("chest")), turn: body },
    };
    return pose;
  });
};

/** How much of the spreading each bone of a front leg takes: the hoof stays flat on the ground. */
const SPLAYED = { Shoulder: 0.25, Upper: 1, Lower: 1, Foot: 0 } as const;
/** The front legs go out to both sides by `angle`, and the body tips down over the hips by as much as that lifts their feet. */
function splayOf({ list }: Bones, angle: number) {
  const place = (name: string) => vec(...list.find((bone) => bone.name === name)!.at);
  const hip = place("pelvis");
  const sides = LEGS.slice(0, 2).map((name) => ({ name, joints: (["Shoulder", "Upper", "Lower", "Foot"] as const).map((joint) => ({ joint, at: place(name + joint) })) }));
  const { joints } = sides[0]!;
  const turnAt = (side: number, joint: keyof typeof SPLAYED) => new MATHS.Quaternion().setFromAxisAngle(vec(1, 0), -Math.sign(side) * angle * SPLAYED[joint]);
  const lifted = joints.slice(1).reduce((sum, { at }, i) => {
    const { joint, at: over } = joints[i]!;
    const bone = at.clone().sub(over);
    return sum + bone.clone().applyQuaternion(turnAt(joints[0]!.at.z, joint)).y - bone.y;
  }, 0);
  const pitch = -lifted / (joints[0]!.at.x - hip.x);
  const body = turnedBy(pitch);
  const carry = (point: V3) => point.clone().sub(hip).applyQuaternion(body).add(hip);
  const pose: Pose = { pelvis: { turn: turnedBy(pitch * 0.5) }, back: { at: carry(place("back")), turn: turnedBy(pitch * 0.8) }, chest: { at: carry(place("chest")), turn: body } };
  for (const { name, joints: own } of sides) for (const { joint, at } of own) pose[name + joint] = { ...(joint === "Shoulder" && { at: carry(at) }), turn: turnAt(own[0]!.at.z, joint) };
  return { pose, body, carry };
}

/** Down into the grass, some bites, and up again. An animal whose neck is shorter than its legs spreads them by `splay` radians, and holds its neck at `lowest`. */
export const graze = ({ seconds, bites: count, splay = 0, lowest = 0 }: { seconds: number; bites: number; splay?: number; lowest?: number }): Move => (animal, _legs, bones) => {
  const { neckRaise, headTurn } = animal.build;
  return clipOf(bones.list, { seconds, frames: Math.round(seconds * 12) }, (t) => {
    const low = smooth(0.02, 0.2, t) * (1 - smooth(0.84, 1, t));
    const bites = smooth(0.2, 0.26, t) * (1 - smooth(0.78, 0.84, t));
    const bite = 0.5 - 0.5 * Math.cos(t * Math.PI * 2 * count);
    const wide = splay > 0 ? splayOf(bones, splay * smooth(0.01, 0.13, t) * (1 - smooth(0.89, 1, t))) : undefined;
    return {
      ...wide?.pose,
      ...neckOf(animal, bones, { neckRaise: mix(neckRaise, lowest, low) + bites * bite * 0.045, headTurn: mix(headTurn, 0.16 * Math.sin(t * Math.PI * 4), low) }, wide?.carry ?? still, wide?.body ?? new MATHS.Quaternion(), t),
      ...tailOf(bones, (late) => Math.sin((t - late * 0.3) * Math.PI * 10) * 0.24 * smooth(0.3, 0.4, t) * (1 - smooth(0.6, 0.7, t)), 0),
    };
  });
};

/** The tail beats from side to side, whatever way it points. */
function wagOf({ list, tails }: Bones, swing: (late: number) => number): Pose {
  const places = tails.map((name) => vec(...list.find((bone) => bone.name === name)!.at));
  const way = places.at(-1)!.clone().sub(places[0]!).setZ(0).normalize();
  const axis = vec(way.y, -way.x);
  return Object.fromEntries(tails.map((name, i) => [name, { turn: new MATHS.Quaternion().setFromAxisAngle(axis, swing(i * 0.05) * (0.6 + i * 0.2)) }]));
}

/** Lifts the head and looks to one side and then to the other. `wag` is how far the tail beats meanwhile, in radians. */
export const look = ({ seconds, neckRaise: high, wag = 0 }: { seconds: number; neckRaise: number; wag?: number }): Move => (animal, _legs, bones) => {
  const { neckRaise, headTurn } = animal.build;
  return clipOf(bones.list, { seconds, frames: Math.round(seconds * 10) }, (t) => {
    const away = smooth(0.04, 0.16, t) * (1 - smooth(0.86, 0.98, t));
    const side = mix(0.8, -0.75, smooth(0.42, 0.58, t));
    return {
      ...neckOf(animal, bones, { neckRaise: mix(neckRaise, Math.max(neckRaise, high), away), headTurn: mix(headTurn, side, away) }, still, new MATHS.Quaternion(), t),
      ...(wag > 0 ? wagOf(bones, (late) => Math.sin(t * Math.PI * 2 * Math.round(seconds * 1.6) - late * 12) * wag * away) : tailOf(bones, (late) => Math.sin((t - late * 0.3) * Math.PI * 4) * 0.08, 0)),
    };
  });
};

/** What an animal does while it stands: it breathes with its head, and `more` moves what hangs on it. */
export const stand = ({ seconds, nod, more }: { seconds: number; nod: number; more: NonNullable<Bones["hanging"]> }): Move => (animal, _legs, bones) => {
  const { neckRaise, headTurn } = animal.build;
  return clipOf(bones.list, { seconds, frames: Math.round(seconds * 10) }, (t) => {
    const pose = neckOf(animal, bones, { neckRaise: clamp(neckRaise + nod * Math.sin(t * Math.PI * 2)), headTurn: headTurn + nod * Math.sin(t * Math.PI * 4) }, still, new MATHS.Quaternion(), t);
    return { ...pose, ...more(t, pose.head!.turn!), ...tailOf(bones, (late) => Math.sin((t - late * 0.3) * Math.PI * 6) * 0.13, 0) };
  });
};
