import type { Bone } from '../../engine/animation/skeleton.ts';
import type { Mood } from '../chase/attention.ts';
import { actorStart } from './animals.ts';
import { FACE_BONE } from './hair.wgsl.ts';

/** Radians by which the ends of the mane are behind the head: to the left, and up. */
export interface Late { aside: number; up: number }
/** The joint of the head on the object at rest, and the size of the face against that of the lion. */
export interface Face { bone: number; joint: Bone['at']; size: number; /** 1 where the fur of the cheeks goes over into a mane. */ mane: number }

export function faceIn(bones: readonly Bone[], { size, mane }: { size: number; mane: number }): Face {
  const bone = bones.findIndex(({ name }) => name === 'head');
  return { bone, joint: bones[bone].at, size, mane };
}

/** The skeleton has one bone for the whole head. What moves in a face goes to the shader in the places after the last bone. */
export function writeFace(bones: Float32Array, actor: number, { face, mood, late }: { face: Face; mood: Mood; late: Late }): void {
  let o = actorStart(actor) + FACE_BONE * 12;
  const add = (a: number, b: number, c: number, d: number): void => { bones[o] = a; bones[o + 1] = b; bones[o + 2] = c; bones[o + 3] = d; o += 4; };
  add(mood.blink, mood.squint, mood.aside, mood.up);
  add(mood.jaw, mood.smile, mood.brow, mood.flare);
  add(mood.earRight, mood.earLeft, mood.flat, 1);
  add(...face.joint, face.size);
  add(late.aside, late.up, face.bone, face.mane);
}
