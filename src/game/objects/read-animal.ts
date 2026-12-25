import { tracksOf } from '../../engine/animation/skeleton.ts';
import { readBaked, type BakedObject, type BakedRig } from './baked-file.ts';
import { makeFeetTrue } from './true-feet.ts';

export interface Animal extends BakedObject {
  rig: BakedRig;
  /** The joints of all frames, see `Pose`. */
  tracks: Float32Array<ArrayBuffer>;
  /** Metres from the zero of the object up to its soles. The zero of a lion is the end of its longest hair. */
  sole: number;
}

/** Worker job: an animal, ready to move. */
export async function readAnimal(url: string): Promise<Animal> {
  const { head, bytes } = await readBaked(url);
  const { rig } = head;
  if (!rig) throw new Error(`${head.id} has no bones.`);
  const [start, length] = rig.matrices;
  const matrices = new Float32Array(bytes.slice(start, start + length).buffer);
  makeFeetTrue(rig, matrices);
  // The low end of the box is the 22nd number of a part, see `Part` in world-objects/pack/reader.ts.
  const lows = head.levels[0].parts.flatMap(({ strands, part: [at] }) => (strands ? [] : [new DataView(bytes.buffer, bytes.byteOffset + at).getFloat32(21 * 4, true)]));
  return { head, bytes, rig, tracks: tracksOf(rig.skeleton, matrices), sole: Math.min(...lows) };
}
