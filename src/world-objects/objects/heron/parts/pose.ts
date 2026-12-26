import * as MATHS from "../../../maths/index.ts";
import { mix, smooth, type V3, vec } from "../../../kit/animal.ts";
import type { Bird } from "../../../kit/bird.ts";
import type { Pose } from "../../../kit/rig.ts";
import type { Wader } from "./form.ts";
import { jointOf, TOE_TURN } from "./legs.ts";
import { lineOf, type NeckShape, wayAt } from "./neck.ts";
import { type BirdBones, lookShare, NODES, neckLength, nodShare, restNeck, SIDES, type WaderBones } from "./rig.ts";

const [X, Y, Z] = [vec(1, 0, 0), vec(0, 1, 0), vec(0, 0, 1)];
const spin = (axis: V3, angle: number) => new MATHS.Quaternion().setFromAxisAngle(axis, angle);
/** The places of the kit's bones on a wing that flies, see flight.ts there. */
const [STATIONS, ARMS, TIPS] = [9, [-0.85, -0.4], [0.1, 0.55, 1]] as const;

export interface Foot {
  /** Where the ankle is, against its place on the ground, in metres. */
  shift: V3;
  /** How far the heel is up, in radians: 0 stands, and 3.1 points the toes back. */
  heel: number;
  /** 0 is spread, 1 closed. */
  closed?: number;
  /** How far the knee swings with it, in parts of the height unit. */
  knee?: readonly [number, number];
}
export interface Stance {
  /** In metres. */
  shift?: V3;
  /** How far the trunk tips up from the way it stands, and how far it rolls to a side. */
  tilt?: number;
  bank?: number;
  /** With the way of the bill, in radians over the ground. */
  neck?: Partial<NeckShape>;
  /** How far the head turns to the side. */
  look?: number;
  gape?: number;
  open?: number;
  raise?: number;
  bent?: number;
  tail?: number;
  plumes?: number;
  feet?: readonly [Foot, Foot];
}
export interface Actor {
  bird: Bird;
  bones: BirdBones;
  wader: Wader;
  own: WaderBones;
  /** One leg may be up while it stands. */
  resting: readonly [Foot, Foot];
  /** How bones were turned back when the bird was put into its rest, by name. */
  baked: Map<string, MATHS.Quaternion>;
}
export const STANDS: Foot = { shift: vec(0, 0), heel: 0 };

const at = (bones: BirdBones, index: number) => new MATHS.Vector3(...bones.list[index]!.at);

/** The bones of a wing for an opening. They go with the trunk. */
function wingsOf({ bones }: Actor, { open = bones.open, raise = 0, bent = 0 }: Stance, put: (name: string, at: V3, turn: MATHS.Quaternion) => void): void {
  for (const [s, wing] of bones.wings.entries()) {
    const [rest, now] = [wing(bones.open), wing(open, raise)];
    const turned = (a: number) => [rest.frame(a), now.frame(a)] as const;
    for (let i = 0; i < STATIONS; i++) {
      const [from, to] = turned(i / (STATIONS - 1));
      put(`${SIDES[s]}Wing${i + 1}`, to.at, to.turn.clone().multiply(from.turn.clone().invert()));
    }
    for (const [i, a] of ARMS.entries()) {
      const [from, to] = turned(a);
      put(`${SIDES[s]}Arm${i + 1}`, to.at, to.turn.clone().multiply(from.turn.clone().invert()));
    }
    for (const [i, a] of TIPS.entries()) {
      const [from, to] = turned(a);
      const back = from.turn.clone().invert();
      const name = `${SIDES[s]}Tip${i + 1}`;
      const middle = at(bones, bones.list.findIndex((bone) => bone.name === name)).sub(from.at).applyQuaternion(back);
      put(name, middle.applyQuaternion(to.turn).add(to.at), to.turn.clone().multiply(spin(Z, bent * (0.55 + 0.6 * a))).multiply(back));
    }
  }
}

/** How far the line from a to b turns until it goes as from c to d, at most half a round. */
function between(a: V3, b: V3, c: V3, d: V3): number {
  const turn = Math.atan2(d.y - c.y, d.x - c.x) - Math.atan2(b.y - a.y, b.x - a.x);
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

/** Shin, shank, foot and toes for an ankle that is given. */
function legPose({ wader: { legs }, bird: { scale, species: { toes } }, bones, own }: Actor, s: number, carried: (p: V3) => V3, { shift, heel, closed = 0, knee: swing = [0, 0] }: Foot) {
  const z = bones.list[own.legs[s]!.shin]!.at[2];
  const side = Math.sign(z);
  const place = ([x, y]: readonly [number, number]) => vec(x, y).multiplyScalar(scale).setZ(z);
  const [knee0, hock0, ankle0] = [place(legs.knee), place(legs.hock), place(legs.ankle)];
  // On the ground the foot turns over the end of its toes, and in the air about its ankle.
  const tip = ankle0.clone().add(vec((toes.length + toes.claw * 0.7) * scale * smooth(1.8, 0.9, heel), 0)).setY(ankle0.y * smooth(0.9, 1.8, heel));
  const ankle = ankle0.clone().sub(tip).applyQuaternion(spin(Z, -heel)).add(tip).add(shift);
  const knee = carried(knee0.clone().add(vec(swing[0], swing[1]).multiplyScalar(scale)));
  const hock = jointOf(knee, ankle, legs.shin * scale, legs.shank * scale);
  const [shin, shank] = [between(knee0, hock0, knee, hock), between(hock0, ankle0, hock, ankle)];
  const foot = spin(Z, -heel);
  const toe = (yaw: number) => foot.clone().multiply(spin(Y, -yaw * side * 0.86 * closed));
  return { knee, hock, ankle, shin: spin(Z, shin), bend: spin(Z, (shin + shank) / 2), shank: spin(Z, shank), turn: spin(Z, (shank - heel) / 2), foot, inner: toe(TOE_TURN.inner), outer: toe(TOE_TURN.outer) };
}

/** Where every bone is in a stance, against the bird that stands on both legs. */
export function poseOf(actor: Actor, stance: Stance): Pose {
  const { bird, bones, wader, own, resting } = actor;
  const { shift = vec(0, 0), tilt = 0, bank = 0, look = bird.build.headTurn * 1.1, gape = 0, tail = 0, plumes = 0, feet = resting } = stance;
  const pose: Pose = {};
  const hip = at(bones, 0);
  const trunk = spin(Z, tilt);
  const roll = spin(X, bank);
  const carried = (p: V3) => p.clone().sub(hip).applyQuaternion(trunk).add(hip).add(shift);
  const middle = hip.clone().add(shift);
  const put = (name: string, place: V3, turn: MATHS.Quaternion) => {
    pose[name] = bank === 0 ? { at: place, turn } : { at: place.clone().sub(middle).applyQuaternion(roll).add(middle), turn: roll.clone().multiply(turn) };
  };
  put("body", middle, trunk);
  // The neck starts where the trunk brings it, and every joint turns by what its way ahead turns.
  const shape: NeckShape = { ...wader.neck, ...stance.neck };
  const [line, rest] = [lineOf({ ...shape, long: 1 }), restNeck(bird, wader)];
  const long = neckLength(bird, shape);
  const root = carried(rest(0));
  const [turned, looked] = [bird.build.headTurn * 1.1, look];
  const onNeck = (s: number) => line(s).multiplyScalar(long).add(root);
  const facing = (share: number, by: number) => spin(Y, looked * share).multiply(spin(Z, by)).multiply(spin(Y, -turned * share));
  const nod = shape.bill - wader.neck.bill;
  // At both ends a joint turns with the trunk or the head, step by step, or the skin gets a kink there.
  const soft = Math.min(Math.max(0.25 / shape.long, 0.2), 0.42);
  const bend = (s: number) => mix(mix(tilt, wayAt(shape, s) - wayAt(wader.neck, s), smooth(-0.04, soft, s)), nod, nodShare(s));
  for (const [i, s] of NODES.entries()) put(bones.list[own.neck[i]!]!.name, onNeck(s), facing(lookShare(s), bend(s)));
  const head = facing(1, nod);
  put("head", onNeck(1), head);
  const hinge = at(bones, bones.list.findIndex(({ name }) => name === "jaw")).sub(rest(1)).applyQuaternion(head).add(onNeck(1));
  put("jaw", hinge, head.clone().multiply(spin(Z, -gape)));
  put("tail", carried(at(bones, 5)), trunk.clone().multiply(spin(Z, -tail)));
  put("plumes", carried(at(bones, own.plumes)), trunk.clone().multiply(spin(Z, -plumes)));
  wingsOf(actor, stance, (name, place, turn) => put(name, carried(place), trunk.clone().multiply(turn)));
  for (const [s, leg] of bird.legs.entries()) {
    const now = legPose(actor, s, carried, feet[s]!);
    const name = SIDES[s]!;
    put(`${name}Thigh`, carried(leg.hip), trunk);
    put(`${name}Shin`, now.knee, now.shin);
    put(`${name}Hock`, now.hock, now.bend);
    put(`${name}Shank`, now.hock, now.shank);
    put(`${name}Ankle`, now.ankle, now.turn);
    put(`${name}Foot`, now.ankle, now.foot);
    put(`${name}InnerToe`, now.ankle, now.inner);
    put(`${name}OuterToe`, now.ankle, now.outer);
  }
  for (const [name, back] of actor.baked) pose[name]!.turn!.multiply(back);
  return pose;
}

/** One foot up under the belly, as wading birds rest: the joint hangs down, the shank comes up in front of it, and the toes hang closed. */
export function lifted({ legs, species: { toes } }: Wader, scale: number, amount: number, { thick, webs }: { thick: number; webs: number }): Foot {
  if (amount < 0.02) return STANDS;
  const { knee, ankle, shin, shank } = legs;
  const up = smooth(0, 1, amount);
  const near = Math.abs(shin - shank) * 1.05 + 0.24;
  const goal = [mix(ankle[0], knee[0] + near * 0.42, up), Math.max(mix(ankle[1], knee[1] - near * 0.9, up), ankle[1])] as const;
  return { shift: vec(goal[0] - ankle[0], goal[1] - ankle[1]).multiplyScalar(scale), heel: up * 0.95, closed: up * mix(0.5, 0.36, webs) * smooth(0.16, 0.06, (toes.thick * thick) / toes.length) };
}

/** Puts the bird on one leg for good. The bones rest where that stance brings them, and all movements are worked out against it. */
export function restOnOneLeg(actor: Actor): Map<number, MATHS.Matrix4> {
  const moved = new Map<number, MATHS.Matrix4>();
  const { bones: { list }, resting, baked } = actor;
  if (resting[1] === STANDS) return moved;
  const pose = poseOf(actor, {});
  for (const part of ["Shin", "Hock", "Shank", "Ankle", "Foot", "InnerToe", "OuterToe"]) {
    const name = `${SIDES[1]}${part}`;
    const index = list.findIndex((bone) => bone.name === name);
    const { at: place, turn } = pose[name]!;
    const from = at(actor.bones, index);
    moved.set(index, new MATHS.Matrix4().makeTranslation(place!).multiply(new MATHS.Matrix4().makeRotationFromQuaternion(turn!)).multiply(new MATHS.Matrix4().makeTranslation(from.negate())));
    list[index] = { ...list[index]!, at: place!.toArray() };
    baked.set(name, turn!.clone().invert());
  }
  return moved;
}
