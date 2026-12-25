/** The ears of a fox: very large, upright, on the corners of the skull. They reach from the tall triangle of a red fox to the round ones of an arctic fox and the sails of a fennec. */
import { mix } from "../../../kit/animal.ts";
import { type Ear, earPair, type HeadFrame } from "../../../kit/creature.ts";

/** Half the width along the ear. */
const POINTED = [0.8, 0.98, 1.08, 1.1, 1.05, 0.93, 0.79, 0.6, 0.35, 0.02] as const;
const ROUND = [0.85, 1, 1.1, 1.15, 1.15, 1.09, 1, 0.84, 0.58, 0.02] as const;

export interface EarLook {
  length: number;
  width: number;
  /** 0 is a pointed ear, 1 a round one. */
  round: number;
  back: number;
}
export function earsOf(frame: HeadFrame, { length, width, round, back }: EarLook, headWidth: number): readonly [Ear, Ear] {
  return earPair(frame, {
    length: 7 * length, width,
    root: [[-4.8, 4.5, 1.75 * headWidth], [-8.4, 1.8, 4.8 * headWidth]],
    outline: POINTED.map((value, i) => mix(value, ROUND[i]!, round)),
    turn: 0.4 + back, lean: -0.15 - 0.25 * back, fold: 0,
  });
}
