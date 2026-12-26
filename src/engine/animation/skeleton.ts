import { keep, multiply, setAngles, turn } from './turns.ts';

/** A joint has a turn (x y z w) and a place (x y z), both relative to its parent. */
export const JOINT = 7;
/** A bone goes to the graphics card as the three rows of its matrix. */
export const BONE_FLOATS = 12;

/** `at` is the joint of the bone while the object is at rest. There all turns are zero. */
export interface Bone { name: string; parent: number; at: readonly [x: number, y: number, z: number] }

/** The joints of one actor at this moment. Joint `count` stands for the ground below the actor: relative to the camera. */
export class Pose {
  readonly bones: readonly Bone[];
  /** The number of the joint on the ground. */
  readonly ground: number;
  readonly joints: Float64Array;
  /** The joints in the space of the ground joint, after `solve`. */
  readonly solved: Float64Array;
  /** The joints in the space of the camera, after `write`. */
  private readonly seen: Float64Array;
  private readonly atRest: Float64Array;

  constructor(bones: readonly Bone[]) {
    this.bones = bones;
    this.ground = bones.length;
    this.joints = new Float64Array((bones.length + 1) * JOINT);
    this.solved = new Float64Array((bones.length + 1) * JOINT);
    this.seen = new Float64Array((bones.length + 1) * JOINT);
    for (const [b, { parent, at }] of bones.entries()) {
      const from = parent < 0 ? [0, 0, 0] : bones[parent].at;
      this.joints.set([0, 0, 0, 1, at[0] - from[0], at[1] - from[1], at[2] - from[2]], b * JOINT);
    }
    this.joints[this.ground * JOINT + 3] = 1;
    this.solved[this.ground * JOINT + 3] = 1;
    this.atRest = this.joints.slice();
  }

  find(name: string): number {
    const found = this.bones.findIndex((bone) => bone.name === name);
    if (found < 0) throw new Error(`There is no bone '${name}'.`);
    return found;
  }

  /** Turns a joint against its parent, away from rest. See `setAngles`. */
  bend(bone: number, yaw: number, roll: number, pitch: number): void { setAngles(this.joints, bone * JOINT, yaw, roll, pitch); }

  /** Moves a joint against its parent, away from rest. */
  shift(bone: number, x: number, y: number, z: number): void {
    const o = bone * JOINT + 4;
    this.joints[o] = this.atRest[o] + x;
    this.joints[o + 1] = this.atRest[o + 1] + y;
    this.joints[o + 2] = this.atRest[o + 2] + z;
  }

  /** Goes a share of the way to another pose of the same bones. */
  near(other: Pose, share: number): void {
    const { joints } = this;
    for (let o = 0; o < joints.length; o += JOINT) {
      let same = 0;
      for (let k = 0; k < 4; k++) same += joints[o + k] * other.joints[o + k];
      const side = same < 0 ? -1 : 1;
      let long = 0;
      for (let k = 0; k < JOINT; k++) joints[o + k] += (other.joints[o + k] * (k < 4 ? side : 1) - joints[o + k]) * share;
      for (let k = 0; k < 4; k++) long += joints[o + k] ** 2;
      long = Math.sqrt(long);
      for (let k = 0; k < 4; k++) joints[o + k] /= long;
    }
  }

  /** Where a joint is above the ground of the actor. Its parent must be solved. */
  solve(bone: number): void {
    const { parent } = this.bones[bone];
    chain(this.solved, parent < 0 ? this.ground : parent, this.joints, bone, this.solved);
  }

  /** Writes the matrix of each bone: it brings a corner of the object at rest to its place before the camera. */
  write(out: Float32Array, offset: number): void {
    const { bones, joints, seen, ground } = this;
    for (let k = 0; k < JOINT; k++) seen[ground * JOINT + k] = joints[ground * JOINT + k];
    for (let b = 0; b < bones.length; b++) {
      const { parent, at } = bones[b];
      chain(seen, parent < 0 ? ground : parent, joints, b, seen);
      const own = b * JOINT;
      const qx = seen[own], qy = seen[own + 1], qz = seen[own + 2], qw = seen[own + 3];
      const o = offset + b * BONE_FLOATS;
      out[o] = 1 - 2 * (qy * qy + qz * qz);
      out[o + 1] = 2 * (qx * qy - qw * qz);
      out[o + 2] = 2 * (qx * qz + qw * qy);
      out[o + 4] = 2 * (qx * qy + qw * qz);
      out[o + 5] = 1 - 2 * (qx * qx + qz * qz);
      out[o + 6] = 2 * (qy * qz - qw * qx);
      out[o + 8] = 2 * (qx * qz - qw * qy);
      out[o + 9] = 2 * (qy * qz + qw * qx);
      out[o + 10] = 1 - 2 * (qx * qx + qy * qy);
      for (let row = 0; row < 3; row++) {
        const r = o + row * 4;
        out[r + 3] = seen[own + 4 + row] - (out[r] * at[0] + out[r + 1] * at[1] + out[r + 2] * at[2]);
      }
    }
  }
}

/** out[bone] = the joint `bone` inside the joint `parent`. */
function chain(from: Float64Array, parent: number, joints: Float64Array, bone: number, out: Float64Array): void {
  const [p, b] = [parent * JOINT, bone * JOINT];
  turn(from, p, joints, b + 4);
  keep(out, b + 4, 3);
  for (let k = 4; k < JOINT; k++) out[b + k] += from[p + k];
  multiply(from, p, joints, b);
  keep(out, b, 4);
}
