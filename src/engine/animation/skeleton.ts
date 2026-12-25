/** A joint has a turn (x y z w) and a place (x y z), both relative to its parent. */
export const JOINT = 7;
/** A bone goes to the graphics card as the three rows of its matrix. */
export const BONE_FLOATS = 12;

export interface Bone { parent: number; at: readonly [x: number, y: number, z: number] }
/** Frames of a movement in the tracks, and where they begin. */
export interface Clip { first: number; frames: number }
/** Where the object stands: metres relative to the camera, and radians around the upright axis. */
export interface Place { x: number; y: number; z: number; yaw: number }

/** The turn of a matrix that only turns, as a quaternion. `m` holds rows of four numbers. */
function turnOf(m: ArrayLike<number>, o: number, out: Float64Array): void {
  const [a, b, c, d, e, f, g, h, i] = [m[o], m[o + 1], m[o + 2], m[o + 4], m[o + 5], m[o + 6], m[o + 8], m[o + 9], m[o + 10]];
  // The largest of the four numbers comes from its own root, so that nothing is divided by a small number.
  if (a + e + i > 0) out.set([h - f, c - g, d - b, a + e + i + 1]);
  else if (a > e && a > i) out.set([1 + a - e - i, b + d, c + g, h - f]);
  else if (e > i) out.set([b + d, 1 + e - a - i, f + h, c - g]);
  else out.set([c + g, f + h, 1 + i - a - e, d - b]);
  const long = Math.hypot(out[0], out[1], out[2], out[3]);
  for (let k = 0; k < 4; k++) out[k] /= long;
}

/** Worker job: the finished matrices of all frames as joints. Joints can be mixed and changed one by one, and a matrix cannot. */
export function tracksOf(bones: readonly Bone[], matrices: Float32Array): Float32Array<ArrayBuffer> {
  const frames = matrices.length / (bones.length * BONE_FLOATS);
  const tracks = new Float32Array(frames * bones.length * JOINT);
  const turns = bones.map(() => new Float64Array(4));
  const places = bones.map(() => [0, 0, 0]);
  for (let frame = 0; frame < frames; frame++) {
    for (const [b, { parent, at }] of bones.entries()) {
      const o = (frame * bones.length + b) * BONE_FLOATS;
      turnOf(matrices, o, turns[b]);
      for (let k = 0; k < 3; k++) places[b][k] = matrices[o + k * 4] * at[0] + matrices[o + k * 4 + 1] * at[1] + matrices[o + k * 4 + 2] * at[2] + matrices[o + k * 4 + 3];
      const to = (frame * bones.length + b) * JOINT;
      if (parent < 0) {
        tracks.set(turns[b], to);
        tracks.set(places[b], to + 4);
        continue;
      }
      const [x, y, z, w] = turns[parent];
      const back = [-x, -y, -z, w];
      multiply(back, 0, turns[b], 0, newTurn);
      turn(back, 0, places[b].map((metres, k) => metres - places[parent][k]), 0, newPlace);
      tracks.set(newTurn, to);
      tracks.set(newPlace, to + 4);
    }
  }
  return tracks;
}

type Numbers = ArrayLike<number>;
/** Answers of the two functions below. */
const newTurn = new Float64Array(4);
const newPlace = new Float64Array(3);

// These two run for each bone in each frame: plain numbers, and no list is made. The answer lies at the start of `out`.
function multiply(a: Numbers, i: number, b: Numbers, j: number, out: Float64Array): void {
  const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3];
  const bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3];
  out[0] = aw * bx + ax * bw + ay * bz - az * by;
  out[1] = aw * by - ax * bz + ay * bw + az * bx;
  out[2] = aw * bz + ax * by - ay * bx + az * bw;
  out[3] = aw * bw - ax * bx - ay * by - az * bz;
}

function turn(q: Numbers, i: number, v: Numbers, j: number, out: Float64Array): void {
  const x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3];
  const a = v[j], b = v[j + 1], c = v[j + 2];
  const tx = 2 * (y * c - z * b);
  const ty = 2 * (z * a - x * c);
  const tz = 2 * (x * b - y * a);
  out[0] = a + w * tx + y * tz - z * ty;
  out[1] = b + w * ty + z * tx - x * tz;
  out[2] = c + w * tz + x * ty - y * tx;
}

/** The joints of one actor at this moment. */
export class Pose {
  private readonly bones: readonly Bone[];
  private readonly tracks: Float32Array;
  private readonly joints: Float64Array;
  /** The same joints in the space of the camera, with the place of the actor as one more joint at the end. */
  private readonly solved: Float64Array;

  constructor(bones: readonly Bone[], tracks: Float32Array) {
    this.bones = bones;
    this.tracks = tracks;
    this.joints = new Float64Array(bones.length * JOINT);
    this.solved = new Float64Array((bones.length + 1) * JOINT);
  }

  /** Reads a movement that repeats. phase: 0 to 1. */
  play({ first, frames }: Clip, phase: number): void {
    const { joints, tracks } = this;
    const at = phase * frames;
    const share = at - Math.floor(at);
    const a = (first + (Math.floor(at) % frames)) * joints.length;
    const b = (first + ((Math.floor(at) + 1) % frames)) * joints.length;
    for (let j = 0; j < joints.length; j += JOINT) {
      // Two quaternions with opposite signs are the same turn. The way between them must be the short one.
      const same = tracks[a + j] * tracks[b + j] + tracks[a + j + 1] * tracks[b + j + 1] + tracks[a + j + 2] * tracks[b + j + 2] + tracks[a + j + 3] * tracks[b + j + 3];
      const next = same < 0 ? -share : share;
      let long = 0;
      for (let k = 0; k < 4; k++) {
        joints[j + k] = tracks[a + j + k] * (1 - share) + tracks[b + j + k] * next;
        long += joints[j + k] ** 2;
      }
      long = Math.sqrt(long);
      for (let k = 0; k < 4; k++) joints[j + k] /= long;
      for (let k = 4; k < JOINT; k++) joints[j + k] = tracks[a + j + k] * (1 - share) + tracks[b + j + k] * share;
    }
  }

  /** Writes the matrix of each bone: it brings a corner of the object at rest to its place before the camera. */
  write(out: Float32Array, offset: number, { x, y, z, yaw }: Place): void {
    const { bones, joints, solved } = this;
    const root = bones.length * JOINT;
    solved[root + 1] = Math.sin(yaw / 2);
    solved[root + 3] = Math.cos(yaw / 2);
    solved[root + 4] = x;
    solved[root + 5] = y;
    solved[root + 6] = z;
    for (let b = 0; b < bones.length; b++) {
      const { parent, at } = bones[b];
      const own = b * JOINT;
      const from = parent < 0 ? root : parent * JOINT;
      multiply(solved, from, joints, own, newTurn);
      turn(solved, from, joints, own + 4, newPlace);
      for (let k = 0; k < 4; k++) solved[own + k] = newTurn[k];
      for (let k = 0; k < 3; k++) solved[own + 4 + k] = solved[from + 4 + k] + newPlace[k];
      const qx = newTurn[0], qy = newTurn[1], qz = newTurn[2], qw = newTurn[3];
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
        out[r + 3] = solved[own + 4 + row] - (out[r] * at[0] + out[r + 1] * at[1] + out[r + 2] * at[2]);
      }
    }
  }
}
