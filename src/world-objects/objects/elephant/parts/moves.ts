/** What an elephant does: it walks slowly, brings grass and water to its mouth with the trunk, looks around with open ears, and rests from one side to the other. */
import * as MATHS from "../../../maths/index.ts";
import { type Animal, type Bones, clamp, type Gait, gait, type Leg, type Move, mix, smooth, type V3, vec } from "../../../kit/animal.ts";
import { clipOf, type Pose } from "../../../kit/rig.ts";
import type { PosedTrunk } from "./trunk.ts";

/** How far each bone of the trunk is turned ahead from hanging down, from the head to the tip. */
type Bend = readonly number[];
const OUT: Bend = [0.28, 0.36, 0.42, 0.46, 0.55, 0.72, 0.95];
/** The tip lies around a tuft and pulls. */
const GRIP: Bend = [0.1, 0.16, 0.24, 0.4, 0.8, 1.5, 2.2];
const WATER: Bend = [0.42, 0.44, 0.4, 0.32, 0.2, 0.08, -0.02];
const MOUTH: Bend = [0.46, 0.34, -0.2, -1.15, -2.1, -2.75, -3.1];
const RAISED: Bend = [0.62, 1.25, 1.85, 2.25, 2.48, 2.45, 2.2];

const STILL = new MATHS.Quaternion();
const around = (axis: V3, angle: number) => new MATHS.Quaternion().setFromAxisAngle(axis, angle);
/** Only the way in which the head looks goes on into trunk and ears. */
const yawOf = (turn: MATHS.Quaternion) => { const ahead = vec(1, 0).applyQuaternion(turn); return around(vec(0, 1), Math.atan2(-ahead.z, ahead.x)); };

/** Moves the trunk and the ears of one elephant. */
export class Hanging {
  private readonly names: string[];
  private readonly rest: MATHS.Quaternion[];
  private readonly steps: V3[];
  private readonly root: V3;
  private readonly trunk: PosedTrunk;
  readonly head: V3;
  /** How much further the ears can open. */
  private readonly room: number;

  constructor({ list }: Bones, trunk: PosedTrunk, spread: number) {
    this.room = clamp(1.25 - spread, 0.2, 1);
    this.trunk = trunk;
    const own = list.filter(({ name }) => name.startsWith("trunk"));
    const places = own.map(({ at }) => trunk.along(vec(...at)));
    this.names = own.map(({ name }) => name);
    this.rest = places.map((t) => trunk.turnAt(t).invert());
    this.steps = places.map((t, i) => trunk.hanging.middle(places[i + 1] ?? 1).sub(trunk.hanging.middle(t)));
    this.root = vec(...own[0]!.at);
    this.head = vec(...list.find(({ name }) => name === "head")!.at);
  }

  /** The joints and the tip of a trunk that is bent so, when the head looks up by `pitch`. */
  joints(bend: Bend, pitch: number): V3[] {
    const places = [this.root.clone().sub(this.head).applyQuaternion(around(this.trunk.side, pitch)).add(this.head)];
    this.steps.forEach((step, i) => places.push(step.clone().applyQuaternion(around(this.trunk.side, bend[i]!)).add(places[i]!)));
    return places;
  }

  /** The same bend, changed as little as possible, so that the tip comes to a place. */
  reach(bend: Bend, target: V3, pitch: number): Bend {
    const own = [...bend];
    const [side, up] = [this.trunk.side, vec(0, 1)];
    const ahead = up.clone().cross(side);
    const flat = (at: V3) => [at.dot(ahead), at.y] as const;
    for (let turn = 0; turn < 60; turn++) {
      const places = this.joints(own, pitch);
      const tip = places.at(-1)!;
      const [ex, ey] = flat(target.clone().sub(tip));
      if (Math.hypot(ex, ey) < 0.002) break;
      const ways = own.map((_, i) => flat(side.clone().cross(tip.clone().sub(places[i]!))));
      // The end keeps its form, and the thick parts do the way.
      const share = own.map((_, i) => mix(1, 0.15, i / 6));
      const sum = (pick: (way: readonly [number, number]) => number) => ways.reduce((all, way, i) => all + share[i]! * pick(way), 0) ;
      const [a, b, d] = [sum(([x]) => x * x) + 1e-3, sum(([x, y]) => x * y), sum(([, y]) => y * y) + 1e-3];
      const whole = a * d - b * b;
      const [fx, fy] = [(d * ex - b * ey) / whole, (a * ey - b * ex) / whole];
      ways.forEach(([x, y], i) => { own[i]! += clamp(share[i]! * (x * fx + y * fy), -0.2, 0.2); });
    }
    return own;
  }

  /** `more` is what each bone turns beside the bend, and `across` swings the whole trunk to a side. */
  bent(turn: MATHS.Quaternion, bend: Bend, across = 0): Pose {
    const yaw = yawOf(turn);
    const fore = vec(0, 1).cross(this.trunk.side).normalize();
    return Object.fromEntries(this.names.map((name, i) => [name, { turn: yaw.clone().multiply(around(fore, (across * (i + 1)) / 7)).multiply(around(this.trunk.side, bend[i]!)).multiply(this.rest[i]!) }]));
  }
  /** The bend in which it was built. Movements begin from it when the trunk is raised. */
  get built(): Bend {
    return this.rest.map((back) => { const way = vec(0, -1).applyQuaternion(back.clone().invert()); return Math.atan2(way.dot(vec(0, 1).cross(this.trunk.side).normalize()), -way.y); });
  }

  /** Carried at a walk: the same bend with its tip well over the ground. */
  carried(least: number): Bend {
    const tip = this.joints(this.built, 0).at(-1)!;
    return tip.y > least ? this.built : this.reach(this.built, tip.clone().setY(least), 0);
  }

  /** Both ears open by so much. The edge of each one comes a little later. */
  ears(turn: MATHS.Quaternion, by: number, edge: number): Pose {
    return Object.fromEntries([1, -1].flatMap((left) => {
      const name = left > 0 ? "rightEar" : "leftEar";
      return [[name, { turn: turn.clone().multiply(around(vec(0, 1), left * by * this.room)) }], [`${name}Edge`, { turn: turn.clone().multiply(around(vec(0, 1), left * (by + edge) * this.room)) }]] as const;
    }));
  }

  /** Ears that fan to cool the blood: `often` times, slowly out and quicker back. */
  fan(turn: MATHS.Quaternion, t: number, often: number, wide: number): Pose {
    const at = (late: number) => { const u = (((t * often - late) % 1) + 1) % 1; return u < 0.62 ? smooth(0, 0.62, u) : 1 - smooth(0.62, 1, u); };
    return this.ears(turn, wide * at(0), wide * 0.9 * (at(0.09) - at(0)));
  }
  sway(turn: MATHS.Quaternion, t: number, often: number, wide = 1, from = this.built): Pose {
    const late = (i: number) => Math.sin((t * often - i * 0.05) * Math.PI * 2);
    return this.bent(turn, from.map((own, i) => own + wide * 0.05 * late(i) * ((i + 1) / 4)), wide * 0.09 * Math.sin((t * often - 0.2) * Math.PI * 2));
  }
}

/** Four beats: a hind foot, then the front foot of that side. Two or three feet are always on the ground, and the legs stay nearly straight. */
const STEP: Gait = {
  seconds: 2.5, height: 3, stands: 0.67, lands: [0.22, 0.72, 0, 0.5],
  front: [0.215, 0.205], hind: [0.2, 0.22], fling: 0.6, lift: [0.07, 0.085], tip: [0.55, 0.4], roll: 0.32,
  beats: 2, bounce: 0.004, crouch: 0.004, lowest: [0.05, 0.3], swing: [0.75, 0.75], neck: [0, 0.5, 0.012], tail: 0.05,
};

// The kit turns a head by 0.4 of its way to the front in a step. A short neck does not follow that far.
const walk: Move = (animal, ...rest) => gait(STEP)({ ...animal, build: { ...animal.build, headTurn: animal.build.headTurn * 2.1 } }, ...rest);

const between = (a: Bend, b: Bend, t: number): Bend => a.map((own, i) => mix(own, b[i]!, t));
/** As near to a bend as the skin allows: against its form at rest no joint turns further than `most` beside the last one. */
function within(rest: Bend, wished: Bend, most: number): Bend {
  let last = 0;
  return rest.map((own, i) => { last = i === 0 ? wished[0]! - own : clamp(wished[i]! - own, last - most, last + most); return own + last; });
}
type Key = readonly [time: number, bend: Bend];
/** From one bend to the next, with a soft start and end. */
function bendAt(keys: readonly Key[], t: number): Bend {
  const next = keys.findIndex(([time]) => time > t);
  if (next <= 0) return keys[next === 0 ? 0 : keys.length - 1]![1];
  const [[from, a], [to, b]] = [keys[next - 1]!, keys[next]!];
  return between(a, b, smooth(0, 1, (t - from) / (to - from)));
}

/** The tail hangs and swings to both sides, its end a little later. */
const tailSwing = ({ tails }: Bones, swing: (late: number) => number): Pose =>
  Object.fromEntries(tails.map((name, i) => [name, { turn: around(vec(1, 0), swing(i * 0.07) * (0.55 + i * 0.3)) }]));

/** The body leans to one side by `far` metres over feet that stay where they are. */
function leaning({ list, pivots }: Bones, legs: readonly Leg[], far: number): Pose {
  const place = (name: string) => vec(...list.find((bone) => bone.name === name)!.at);
  const pose: Pose = {};
  let sunk = 0;
  for (const [i, leg] of (["rightFront", "leftFront", "rightHind", "leftHind"] as const).entries()) {
    const ankle = legs[i]!.joints[2];
    const angle = Math.asin(clamp(far / (pivots[i]!.y - ankle.y), -0.3, 0.3));
    const turn = around(vec(1, 0), angle);
    for (const joint of ["Shoulder", "Upper", "Lower"]) pose[leg + joint] = { at: place(leg + joint).sub(ankle).applyQuaternion(turn).add(ankle), turn };
    pose[`${leg}Foot`] = { at: ankle.clone(), turn: STILL };
    sunk += ((pivots[i]!.y - ankle.y) * (Math.cos(angle) - 1)) / 4;
  }
  for (const name of ["pelvis", "back", "chest"]) pose[name] = { at: place(name).add(vec(0, sunk, far)), turn: STILL };
  return pose;
}

export interface Places {
  /** Between the lower lip and the root of the trunk. */
  mouth: V3;
  /** Where the animal looks, along the ground. */
  ahead: V3;
  /** The end of a tusk, and how low it may come. */
  tusk: V3;
  floor: number;
}

interface Stance {
  /** The head looks up. */
  pitch: number;
  /** The head looks to the left. */
  yaw?: number;
  /** The body leans to a side, in parts of the height. */
  lean?: number;
  pose: (turn: MATHS.Quaternion) => Pose;
}

/** So far the head may sink before a long tusk touches the ground. */
function lowestFor(head: V3, side: V3, tusk: V3, floor: number): number {
  const least = Math.min(floor, tusk.y);
  return Math.max(...[-0.02, -0.04, -0.06, -0.08].filter((pitch) => liftedBy(tusk, head, side, pitch).y < least), -0.1) + 0.02;
}

export function movesFor(hanging: Hanging, { mouth, ahead, tusk, floor }: Places): Record<string, Move> {
  const calm = (more: (t: number) => Stance, seconds: number): Move => (animal, legs, bones) =>
    clipOf(bones.list, { seconds, frames: Math.round(seconds * 12) }, (t) => {
      const { pitch, pose, lean = 0, yaw = 0 } = more(t);
      const turn = around(vec(0, 1), yaw).multiply(around(sideOf(ahead), Math.max(pitch, lowest)));
      // The neck is short and goes along with the head by a part of the way.
      const neck = Object.fromEntries(bones.neck.slice(0, -1).map(({ name }, i, all) => [name, { turn: around(vec(0, 1), (yaw * (i + 1)) / (all.length + 1)) }]));
      return { ...leaning(bones, legs, lean * animal.scale), ...neck, head: { turn }, ...pose(turn), ...tailSwing(bones, (late) => 0.13 * Math.sin((t * Math.round(seconds / 2.6) - late) * Math.PI * 2)) };
    });
  /** A place on the ground in front of the head. */
  const ground = ({ scale }: Animal, far: number, high: number) => vec(mouth.x + ahead.x * far * scale, high * scale, mouth.z + ahead.z * far * scale);
  const start = hanging.built;
  const lowest = lowestFor(hanging.head, sideOf(ahead), tusk, floor);

  const graze: Move = (animal, ...rest) => {
    const [seconds, bites] = [18, 3];
    const [out, grip, up] = [hanging.reach(OUT, ground(animal, 0.34, 0.075), 0), hanging.reach(GRIP, ground(animal, 0.2, 0.07), 0), hanging.reach(MOUTH, mouth, 0.06)];
    const keys: Key[] = [[0, start], ...Array.from({ length: bites }, (_, i) => ([[0.16, out], [0.3, out], [0.42, grip], [0.52, grip], [0.72, up], [0.86, up]] as const).map(([u, bend]): Key => [(i + u) / bites, bend])).flat(), [1, start]];
    return calm((t) => {
      const u = (t * bites) % 1;
      return { pitch: 0.06 * smooth(0.5, 0.7, u) * (1 - smooth(0.86, 1, u)) - 0.03 * Math.sin(Math.PI * clamp(u / 0.5)), pose: (turn) => ({ ...hanging.bent(turn, bendAt(keys, t), 0.05 * Math.sin(t * Math.PI * 4)), ...hanging.fan(turn, t, 5, 0.22) }) };
    }, seconds)(animal, ...rest);
  };
  const drink: Move = (animal, ...rest) => {
    const PITCH = 0.2;
    const [down, up] = [hanging.reach(WATER, ground(animal, 0.42, 0.012), -0.05), hanging.reach(MOUTH, liftedBy(mouth, hanging.head, sideOf(ahead), PITCH), PITCH)];
    const keys: Key[] = [[0, start], [0.17, down], [0.42, down], [0.6, up], [0.8, up], [1, start]];
    return calm((t) => ({
      pitch: PITCH * smooth(0.44, 0.6, t) * (1 - smooth(0.8, 0.97, t)) - 0.05 * smooth(0.02, 0.16, t) * (1 - smooth(0.4, 0.5, t)),
      pose: (turn) => ({ ...hanging.bent(turn, bendAt(keys, t)), ...hanging.fan(turn, t, 4, 0.2) }),
    }), 14)(animal, ...rest);
  };
  const raised = within(start, RAISED, 0.72);
  const salute = calm((t) => {
    const high = smooth(0.04, 0.32, t) * (1 - smooth(0.72, 0.98, t));
    const bend = between(start, raised, high).map((own, i) => own + high * 0.05 * Math.sin((t * 3 - i * 0.07) * Math.PI * 2));
    return { pitch: 0.22 * high, pose: (turn) => ({ ...hanging.bent(turn, bend), ...hanging.ears(turn, 0.6 * high, 0.1 * high * Math.sin(t * Math.PI * 6)) }) };
  }, 8);
  const idle = calm((t) => ({
    pitch: 0.025 * Math.sin(t * Math.PI * 4),
    // From one side to the other, with a rest on each.
    lean: 0.017 * (smooth(0.06, 0.3, t) - 2 * smooth(0.5, 0.74, t) + smooth(0.88, 1, t)),
    pose: (turn) => ({ ...hanging.sway(turn, t, 3), ...hanging.fan(turn, t, 5, 0.42) }),
  }), 15);
  // As far to both sides as a short neck goes, wherever the head looks from the start.
  const from = Math.atan2(-ahead.z, ahead.x);
  const [left, right] = [Math.min(0.42, Math.max(0.62 - from, 0)), -Math.min(0.42, Math.max(0.62 + from, 0))];
  const gaze = calm((t) => {
    const open = smooth(0.05, 0.2, t) * (1 - smooth(0.82, 0.97, t));
    return {
      pitch: 0.05 * open,
      yaw: left * (smooth(0.06, 0.24, t) - smooth(0.42, 0.62, t)) + right * (smooth(0.42, 0.62, t) - smooth(0.8, 0.96, t)),
      pose: (turn) => ({ ...hanging.sway(turn, t, 3, 0.8), ...hanging.ears(turn, 0.75 * open + 0.06 * Math.sin(t * Math.PI * 8), 0.05 * Math.sin((t * 4 - 0.12) * Math.PI * 2)) }),
    };
  }, 14);
  return { Walk: walk, Graze: graze, Drink: drink, "Look around": gaze, Idle: idle, "Raise trunk": salute };
}

const sideOf = (ahead: V3): V3 => ahead.clone().cross(vec(0, 1)).normalize();
/** A place of the head after it looks up. */
const liftedBy = (at: V3, head: V3, side: V3, pitch: number): V3 => at.clone().sub(head).applyQuaternion(around(side, pitch)).add(head);
