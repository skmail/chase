/** What an animal does with a mouth that opens: it roars, it snarls, and it pants. */
import * as MATHS from "../../maths/index.ts";
import { clipOf, type Pose } from "../rig.ts";
import { neckOf, still, tailOf } from "./moves.ts";
import { clamp, mix, smooth, type V3 } from "./skin.ts";
import type { Animal, Bones, Move } from "./species.ts";

export interface Face {
  /** How far the jaw is open, in radians. */
  jaw?: number;
  /** How far the tongue goes up, in radians. */
  tongue?: number;
  /** How far the ears lie back, 0 to 1. */
  back?: number;
  /** How far the upper lids are closed, 0 to 1. */
  lids?: number;
  /** The eyes look to the side, in radians. */
  aside?: number;
}
const about = (axis: V3, angle: number) => new MATHS.Quaternion().setFromAxisAngle(axis, angle);

/** The small bones of the face, when the head turned so far. An animal has only some of them. */
export function faceOf(animal: Animal, bones: Bones, turn: MATHS.Quaternion, { jaw = 0, tongue = 0, back = 0, lids = 0, aside = 0 }: Face): Pose {
  const { top, bottom, side } = animal.spine.section(bones.neck.at(-1)!.key);
  const over = top.clone().sub(bottom).normalize();
  const own: Record<string, MATHS.Quaternion> = {
    jaw: about(side, -jaw),
    tongue: about(side, tongue - jaw),
    rightEar: about(side, 0.75 * back).multiply(about(over, -0.5 * back)),
    leftEar: about(side, 0.75 * back).multiply(about(over, 0.5 * back)),
    rightEye: about(over, aside),
    leftEye: about(over, aside),
    rightLid: about(side, -1.2 * lids),
    leftLid: about(side, -1.2 * lids),
  };
  return Object.fromEntries(bones.list.filter(({ name }) => name in own).map(({ name }) => [name, { turn: turn.clone().multiply(own[name]!) }]));
}

/** `raise` is how far the neck goes up, and `face` the face at each moment. The head shakes by `shake`, so many times. */
interface Voice { seconds: number; raise: (t: number) => number; face: (t: number) => Face; shake?: (t: number) => number }
const voice = ({ seconds, raise, face, shake = () => 0 }: Voice): Move => (animal, _legs, bones) => {
  const { neckRaise, headTurn } = animal.build;
  return clipOf(bones.list, { seconds, frames: Math.round(seconds * 15) }, (t) => {
    const pose = neckOf(animal, bones, { neckRaise: clamp(neckRaise + raise(t)), headTurn: headTurn + shake(t) }, still, new MATHS.Quaternion(), t);
    return { ...pose, ...faceOf(animal, bones, pose.head!.turn!, face(t)), ...tailOf(bones, (late) => Math.sin((t - late * 0.3) * Math.PI * 4) * 0.1, 0) };
  });
};

const held = (t: number, from: number, full: number, until: number, end: number) => smooth(from, full, t) * (1 - smooth(until, end, t));
export const VOICES: Readonly<Record<string, Move>> = {
  // It breathes in, opens wide, holds the sound with a tremble, and closes slowly.
  Roar: voice({
    seconds: 3.6,
    raise: (t) => 0.3 * held(t, 0.08, 0.3, 0.68, 0.96) - 0.08 * held(t, 0, 0.1, 0.1, 0.24),
    shake: (t) => 0.02 * Math.sin(t * Math.PI * 34) * held(t, 0.26, 0.36, 0.6, 0.74),
    face: (t) => {
      const open = held(t, 0.12, 0.32, 0.62, 0.9);
      return { jaw: open * (0.6 + 0.035 * Math.sin(t * Math.PI * 44)), tongue: 0.12 * open, back: 0.8 * open, lids: 0.45 * open };
    },
  }),
  // The mouth is half open, the ears lie flat, and the eyes stay wide.
  Snarl: voice({
    seconds: 2.4,
    raise: (t) => -0.12 * held(t, 0.02, 0.2, 0.8, 0.98),
    shake: (t) => 0.012 * Math.sin(t * Math.PI * 40) * held(t, 0.1, 0.25, 0.7, 0.9),
    face: (t) => {
      const open = held(t, 0.04, 0.18, 0.76, 0.96);
      return { jaw: open * (0.3 + 0.05 * Math.sin(t * Math.PI * 12)), back: open, lids: 0.12 * open };
    },
  }),
  Pant: voice({
    seconds: 3,
    raise: (t) => 0.012 * Math.sin(t * Math.PI * 14),
    face: (t) => ({ jaw: 0.2 + 0.05 * Math.sin(t * Math.PI * 14), tongue: 0.06 + 0.05 * Math.sin(t * Math.PI * 14 - 0.8), lids: mix(0.18, 1, held(t, 0.46, 0.49, 0.5, 0.54)) }),
  }),
};
