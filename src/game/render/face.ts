import type { Bone, Pose } from '../../engine/animation/skeleton.ts';
import type { Mood } from '../chase/attention.ts';
import { actorStart } from './animals.ts';
import { FACE_BONE } from './hair.wgsl.ts';

/** Radians by which the ends of the mane are behind the head: to the left, and up. */
export interface Late { aside: number; up: number; /** The stride from 0 to 1, how much it runs, and the metres that the body has just fallen. */ phase: number; runs: number; fallen: number }
type Pair = readonly [right: number, left: number];
/** The bones of a face, the joint of the head on the object at rest, and the size of the face against that of the lion. */
export interface Face { jaw: number; tongue: number; ears: Pair; eyes: Pair; lids: Pair; bone: number; joint: Bone['at']; size: number; /** 1 where the fur of the cheeks goes over into a mane. */ mane: number }

/** Radians of a bone when its number in the mood is 1. */
const OPEN = 0.5;
const CLOSED = 0.95;
const EAR_OUT = 0.75;
const EAR_BACK = 0.95;

export function faceIn(pose: Pose, { size, mane }: { size: number; mane: number }): Face {
  const pair = (name: string): Pair => [pose.find(`right${name}`), pose.find(`left${name}`)];
  const bone = pose.find('head');
  return { jaw: pose.find('jaw'), tongue: pose.find('tongue'), ears: pair('Ear'), eyes: pair('Eye'), lids: pair('Lid'), bone, joint: pose.bones[bone].at, size, mane };
}

/** Jaw, ears, eyes and lids are bones of the animal. */
export function poseFace(pose: Pose, { jaw, tongue, ears, eyes, lids }: Face, mood: Mood): void {
  pose.bend(jaw, 0, 0, -mood.jaw * OPEN);
  pose.bend(tongue, 0, 0, mood.jaw * 0.12);
  for (const side of [0, 1]) {
    pose.bend(ears[side], (side === 0 ? -mood.earRight : mood.earLeft) * EAR_OUT, 0, mood.flat * EAR_BACK);
    pose.bend(eyes[side], -mood.aside, 0, mood.up);
    // The lid goes a little with the eye.
    pose.bend(lids[side], 0, 0, mood.up * 0.4 - Math.max(mood.blink, mood.squint * 0.3) * CLOSED);
  }
}

/** The soft skin has no bones: its numbers go to the shader in the places after the last bone. */
export function writeFace(bones: Float32Array, actor: number, { face, mood, late }: { face: Face; mood: Mood; late: Late }): void {
  let o = actorStart(actor) + FACE_BONE * 12;
  const add = (a: number, b: number, c: number, d: number): void => { bones[o] = a; bones[o + 1] = b; bones[o + 2] = c; bones[o + 3] = d; o += 4; };
  add(mood.squint, mood.smile, mood.brow, mood.flare);
  add(1, late.phase, late.runs, late.fallen);
  add(0, 0, 0, 0);
  add(...face.joint, face.size);
  add(late.aside, late.up, face.bone, face.mane);
}
