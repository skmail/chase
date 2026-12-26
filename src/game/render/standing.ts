import { BONE_FLOATS, JOINT, type Pose } from '../../engine/animation/skeleton.ts';
import type { BakedObject } from '../objects/baked-file.ts';
import { actorStart } from './animals.ts';

/** Moves of the library for an actor that otherwise moves by itself: it stands and grazes with them. The bones of both lie in one list, so they mix. */
export class Standing {
  private readonly file: BakedObject;
  private readonly matrices: Float32Array;
  private readonly ground = new Float64Array(12);

  constructor(file: BakedObject) {
    const { head: { rig, id }, bytes } = file;
    if (!rig) throw new Error(`${id} has no bones.`);
    this.file = file;
    this.matrices = new Float32Array(bytes.buffer, bytes.byteOffset + rig.matrices[0], rig.matrices[1] / 4);
  }

  /** Mixes a moment of a move into the bones of an actor that are written already. */
  mix(bones: Float32Array, { pose, actor }: { pose: Pose; actor: number }, { move, seconds, share }: { move: string; seconds: number; share: number }): void {
    if (share <= 0) return;
    const { boneCount, moves } = this.file.head.rig!;
    const { first, frames, seconds: long } = moves[move];
    const place = (seconds / long - Math.floor(seconds / long)) * frames;
    const now = Math.floor(place) % frames;
    const t = place - Math.floor(place);
    this.setGround(pose);
    const { matrices, ground } = this;
    const from = actorStart(actor);
    for (let b = 0; b < boneCount; b++) {
      const [a, c] = [((first + now) * boneCount + b) * BONE_FLOATS, ((first + ((now + 1) % frames)) * boneCount + b) * BONE_FLOATS];
      for (let row = 0; row < 3; row++) for (let column = 0; column < 4; column++) {
        let sum = column === 3 ? ground[row * 4 + 3] : 0;
        for (let k = 0; k < 3; k++) sum += ground[row * 4 + k] * (matrices[a + k * 4 + column] * (1 - t) + matrices[c + k * 4 + column] * t);
        const o = from + b * BONE_FLOATS + row * 4 + column;
        bones[o] += (sum - bones[o]) * share;
      }
    }
  }

  /** The matrix of the ground joint of the actor. */
  private setGround({ joints, ground: joint }: Pose): void {
    const o = joint * JOINT;
    const [x, y, z, w] = [joints[o], joints[o + 1], joints[o + 2], joints[o + 3]];
    this.ground.set([1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), joints[o + 4], 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), joints[o + 5], 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y), joints[o + 6]]);
  }
}
