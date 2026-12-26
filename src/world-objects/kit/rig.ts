/** Bones and movements of an object, as plain data. So a worker can make them, a style can reshape them, and a game can take them. */
import * as MATHS from "../maths/index.ts";

export type Triple = readonly [number, number, number];
export interface Bone {
  name: string;
  /** The number of the bone that carries it, or -1. A parent stands before its children. */
  parent: number;
  /** Where it turns, in the metres of the object at rest. At rest no bone is turned. */
  at: Triple;
}
/** Frames at even steps. After the last one comes the first one again, but not with `once`. */
export interface Clip {
  seconds: number;
  /** Metres that the object goes forward in one second, when its feet stand still on the ground. */
  speed: number;
  /** It leaves the ground on purpose, though it comes back to the same place: a bird that takes off and lands. */
  leaps?: boolean;
  /** It ends in another stance than it begins with. A game plays it one time and holds the last frame, and never goes from there to the first one. */
  once?: boolean;
  /** A step whose left foot comes down in the first frame. All movements with it can be mixed by speed at the same moment of their steps. */
  phase?: boolean;
  /** It sits. This high over the origin is the upper side of the seat, and so far behind the origin is the back, in metres. */
  seat?: { height: number; back: number };
  frames: number;
  /** For each frame and bone a quaternion against the parent. */
  turns: Float32Array;
  /** For each frame and bone how far it is from its place at rest, seen from the parent. */
  shifts: Float32Array;
}
export interface Rig {
  bones: Bone[];
  /** By name, as the sidebar shows them: `{ Walk: … }`. */
  clips: Record<string, Clip>;
  /** The names of all movements that it can have, when `clips` are only those that somebody asked for. */
  names?: readonly string[];
}

/** A movement by its name. Of a step a game can also say how fast it goes, in metres a second, and how long one round of all its feet takes. A walk, a run and the gallop of an animal are such steps. */
export interface MoveOrder {
  name: string;
  /** The feet are true to it. For a high speed the steps grow and get quicker. A run is then longer in the air, and a walk of two legs keeps a foot on the ground. */
  speed?: number;
  /** When the legs are too short for this speed in this time, the steps are quicker. */
  seconds?: number;
  /** Its name in the finished object, so that it can have the same step at several speeds. */
  as?: string;
}
/** `true` is what the object has without any wish, "all" is each one that it can have, and a list is only these: it saves time and memory. */
export type MoveWish = true | "all" | readonly (string | MoveOrder)[];
/** The wish as a generator reads it. */
export type Plays = "usual" | "all" | readonly MoveOrder[];
export const playsOf = (wish: MoveWish | undefined): Plays => (wish === undefined || wish === true ? "usual" : wish === "all" ? wish : wish.map((one) => (typeof one === "string" ? { name: one } : one)));
/** The bones that a point follows, and how strongly. */
export type Hold = readonly (readonly [bone: number, weight: number])[];
export const HOLDS = 4;

/** Keeps the bones that count, because a graphics card takes four for each corner. */
export function strongest(weights: ArrayLike<number>): Hold {
  const found: [number, number][] = [];
  for (let bone = 0; bone < weights.length; bone++) if (weights[bone]! > 0.004) found.push([bone, weights[bone]!]);
  if (found.length > HOLDS) found.sort((a, b) => b[1] - a[1]).length = HOLDS;
  const sum = found.reduce((all, [, weight]) => all + weight, 0) || 1;
  return found.map(([bone, weight]) => [bone, weight / sum]);
}

/** Where a bone is in a movement, in the space of the object. What it does not say comes from its parent. */
export interface Placed {
  at?: MATHS.Vector3;
  turn?: MATHS.Quaternion;
}
export type Pose = Record<string, Placed>;

/** All bones of a pose in the space of the object. */
export function solved(bones: readonly Bone[], pose: Pose): Required<Placed>[] {
  const all: Required<Placed>[] = [];
  for (const { name, parent, at } of bones) {
    const own = pose[name];
    const above = all[parent];
    const from = parent < 0 ? new MATHS.Vector3() : new MATHS.Vector3(...bones[parent]!.at);
    const carried = new MATHS.Vector3(...at).sub(from);
    if (above) carried.applyQuaternion(above.turn).add(above.at);
    all.push({ at: own?.at?.clone() ?? carried, turn: own?.turn?.clone() ?? above?.turn.clone() ?? new MATHS.Quaternion() });
  }
  return all;
}

/** Makes a movement from its poses. `poseAt` gets the time from 0 to 1, and 1 is 0 again. */
export function clipOf(bones: readonly Bone[], { seconds, frames, speed = 0, leaps, once, phase }: Partial<Clip> & Pick<Clip, "seconds" | "frames">, poseAt: (t: number) => Pose): Clip {
  const turns = new Float32Array(frames * bones.length * 4);
  const shifts = new Float32Array(frames * bones.length * 3);
  for (let f = 0; f < frames; f++) {
    const all = solved(bones, poseAt(f / frames));
    for (const [i, { parent, at }] of bones.entries()) {
      const k = f * bones.length + i;
      const { at: place, turn } = all[i]!;
      const above = all[parent];
      const back = above ? above.turn.clone().invert() : new MATHS.Quaternion();
      const rest = new MATHS.Vector3(...at).sub(parent < 0 ? new MATHS.Vector3() : new MATHS.Vector3(...bones[parent]!.at));
      place.clone().sub(above?.at ?? new MATHS.Vector3()).applyQuaternion(back).sub(rest).toArray(shifts, k * 3);
      const own = back.multiply(turn);
      // The shorter way round from the frame before.
      const before = f > 0 ? new MATHS.Quaternion().fromArray(turns, (k - bones.length) * 4) : own;
      if (own.dot(before) < 0) own.set(-own.x, -own.y, -own.z, -own.w);
      own.toArray(turns, k * 4);
    }
  }
  return { seconds, speed, ...(leaps && { leaps }), ...(once && { once }), ...(phase && { phase }), frames, turns, shifts };
}

/** The same rig after every point of the object moved. `size` is how much larger it became along each axis. */
export function reshapeRig({ bones, clips, ...rig }: Rig, move: (at: Triple) => Triple, size: Triple = [1, 1, 1]): Rig {
  return {
    ...rig,
    bones: bones.map((bone) => ({ ...bone, at: move(bone.at) })),
    clips: Object.fromEntries(Object.entries(clips).map(([name, clip]) => [name, { ...clip, speed: clip.speed * size[0], shifts: clip.shifts.map((shift, i) => shift * size[i % 3]!) }])),
  };
}

/** The matrix of every bone at one frame: it brings a point at rest to its place in the movement. */
export function matricesAt({ bones }: Rig, { turns, shifts }: Clip, frame: number): MATHS.Matrix4[] {
  const world: MATHS.Matrix4[] = [];
  for (const [i, { parent, at }] of bones.entries()) {
    const k = frame * bones.length + i;
    const from = parent < 0 ? new MATHS.Vector3() : new MATHS.Vector3(...bones[parent]!.at);
    const place = new MATHS.Vector3(...at).sub(from).add(new MATHS.Vector3().fromArray(shifts, k * 3));
    const own = new MATHS.Matrix4().compose(place, new MATHS.Quaternion().fromArray(turns, k * 4), new MATHS.Vector3(1, 1, 1));
    world.push(parent < 0 ? own : own.premultiply(world[parent]!));
  }
  return world.map((matrix, i) => matrix.clone().multiply(new MATHS.Matrix4().makeTranslation(-bones[i]!.at[0], -bones[i]!.at[1], -bones[i]!.at[2])));
}

/** Gives an object its rig. The bones are in the space of the object, with its own position in it. */
export function setRig(object: MATHS.Object3D, rig: Rig): void {
  object.userData.rig = rig;
}
/** What has no weights of its own, such as an object in a place, goes along with one bone. */
export function setBone(object: MATHS.Object3D, bone: number): MATHS.Object3D {
  object.userData.bone = bone;
  return object;
}
export const rigOf = (object: MATHS.Object3D): Rig | null => (object.userData.rig as Rig | undefined) ?? null;
export function boneOf(object: MATHS.Object3D): number {
  for (let node: MATHS.Object3D | null = object; node; node = node.parent) if (node.userData.bone !== undefined) return node.userData.bone as number;
  return 0;
}
