/**
 * Heads read from their own photos, one exactly from the side and one from the front. The grid is a hundredth of the width of the photo, and y goes down
 * as in the picture. Half widths are parts of the way from poll to nose. The size of the head comes from the photo of the whole body.
 */
import type { Pair } from "../species.ts";

export interface CloseHead {
  eye: Pair;
  /** The way in which the face looks in this photo, in radians, up is more than 0. */
  look: number;
  /** From the poll to the end of the nose, and from the throat to the lips. */
  top: readonly Pair[];
  bottom: readonly Pair[];
  /** Station (-1 poll, 0 eye, 1 nose) and half the width there. */
  wide: readonly Pair[];
}
/** What a face has more or less of. All are numbers, so a mix has a part of them. */
export interface FaceTraits {
  /** Eyes and nostrils that stand on top, as in what lies in the water. */
  onTop: number;
  /** A bar of bone over the eyes. */
  brow: number;
  /** Pads with whiskers beside the nose, and the chin under them. */
  pads: number;
  chin: number;
  /** Teeth that show along a closed mouth. */
  teeth: number;
  /** Skin without hair around eyes, nose and mouth. */
  bare: number;
  /** How far the eyes of a face that looks ahead stand from its middle, in parts of half its width. */
  apart: number;
  /** The broad skull and the long muzzle of a bear. */
  bear: number;
  /** The high domed skull of an elephant, its trunk and its large ears. */
  elephant: number;
  /** The long wedge of a giraffe with its horns under the skin. */
  giraffe: number;
}
export const CALM: FaceTraits = { onTop: 0, brow: 0, pads: 0, chin: 0, teeth: 0, bare: 0, apart: 0.56, bear: 0, elephant: 0, giraffe: 0 };

export const CLOSE = {
  lion: {
    eye: [60, 46], look: -0.1,
    top: [[8, 3], [20, 1], [40, 3], [50, 7], [60, 16], [70, 26], [76, 36], [80, 47], [85, 56], [90, 63], [95, 69], [96, 73]], bottom: [[10, 88], [30, 87], [50, 88], [57, 94], [66, 97], [75, 97], [83, 92], [87, 87], [88, 82]],
    wide: [[-1, 0.195], [-0.45, 0.222], [0, 0.2], [0.3, 0.14], [0.6, 0.14], [0.87, 0.115], [1, 0.075]],
  },
  hare: {
    eye: [46, 100], look: -0.45,
    top: [[28, 75], [38, 79], [50, 84], [60, 92], [70, 104], [78, 113], [84, 121], [85, 127]], bottom: [[18, 132], [30, 142], [45, 146], [58, 146], [70, 143], [78, 137]],
    wide: [[-1, 0.19], [-0.4, 0.24], [0, 0.235], [0.4, 0.18], [0.75, 0.145], [1, 0.1]],
  },
  crocodile: {
    eye: [33, 9], look: 0,
    top: [[5, 9], [12, 7], [25, 6], [32, 4], [40, 9], [50, 12], [65, 13], [80, 13], [88, 11], [94, 13], [97, 18]], bottom: [[5, 46], [20, 42], [35, 36], [50, 32], [70, 29], [85, 27], [95, 25]],
    wide: [[-1, 0.25], [-0.5, 0.25], [0, 0.205], [0.3, 0.17], [0.6, 0.15], [0.8, 0.12], [0.93, 0.132], [1, 0.11]],
  },
  gorilla: {
    eye: [77, 60], look: -0.5,
    top: [[45, 10], [58, 19], [75, 27], [87, 37], [92, 47], [92, 56], [91, 66], [93, 78], [95, 90]], bottom: [[50, 100], [60, 104], [72, 106], [84, 102], [92, 97]],
    wide: [[-1, 0.24], [-0.4, 0.3], [0, 0.29], [0.4, 0.23], [0.75, 0.2], [1, 0.15]],
  },
  bear: {
    eye: [0, 0], look: 0,
    top: [[-52, -26], [-35, -29], [-24, -28], [-13, -25], [-2.6, -19.6], [8, -13], [17, -6], [23.5, -0.5], [32, 4], [41, 8.7], [49.5, 12], [54, 14], [56, 19.5]], bottom: [[-52, 64], [-30, 64], [-3, 57.5], [6, 54], [19, 52], [41, 48], [47, 43]],
    wide: [[-1, 0.31], [-0.5, 0.34], [0, 0.214], [0.3, 0.145], [0.6, 0.13], [0.87, 0.115], [1, 0.077]],
  },
  rhino: {
    eye: [53, 50], look: -0.8,
    top: [[40, 20], [50, 30], [57, 40], [62, 47], [70, 50], [76, 54], [78, 62], [77, 71]], bottom: [[30, 60], [40, 68], [50, 75], [62, 78], [73, 77]],
    wide: [[-1, 0.17], [-0.3, 0.21], [0, 0.21], [0.45, 0.165], [0.8, 0.175], [1, 0.16]],
  },
  camel: {
    eye: [40, 22], look: -0.15,
    top: [[18, 12], [30, 12], [40, 14], [50, 15], [65, 15], [78, 16], [88, 21], [95, 32], [97, 37]], bottom: [[25, 62], [45, 59], [52, 53], [65, 47], [76, 44], [85, 47], [92, 45]],
    wide: [[-1, 0.16], [-0.4, 0.19], [0, 0.19], [0.4, 0.125], [0.7, 0.115], [0.9, 0.12], [1, 0.09]],
  },
  giraffe: {
    eye: [690, 500], look: -0.65,
    top: [[400, 310], [450, 275], [500, 268], [560, 285], [620, 305], [700, 343], [740, 355], [790, 400], [830, 470], [860, 520], [930, 600], [1000, 690], [1060, 745], [1090, 800], [1112, 850], [1122, 895]],
    bottom: [[400, 740], [500, 740], [600, 768], [700, 803], [800, 826], [860, 832], [900, 855], [930, 890], [1000, 922], [1050, 918]],
    wide: [[-1, 0.1], [-0.5, 0.16], [0, 0.177], [0.4, 0.105], [0.75, 0.093], [1, 0.06]],
  },
  tortoise: {
    eye: [50, 23], look: -0.05,
    top: [[25, 13], [35, 11], [45, 10], [53, 11], [60, 16], [65, 20], [66, 25]], bottom: [[25, 51], [40, 46], [50, 42], [58, 38], [63, 32]],
    wide: [[-1, 0.34], [-0.4, 0.36], [0, 0.36], [0.5, 0.28], [1, 0.17]],
  },
} satisfies Record<string, CloseHead>;

export const TRAITS: Partial<Record<string, Partial<FaceTraits>>> = {
  cat: { pads: 0.6, chin: 0.4 },
  lion: { pads: 1, chin: 1, apart: 0.6 },
  hare: { pads: 0.55, chin: 0.2 },
  crocodile: { onTop: 1, teeth: 1 },
  gorilla: { brow: 1, bare: 1, apart: 0.42 },
  bear: { apart: 0.46, bear: 1 },
  elephant: { elephant: 1 },
  giraffe: { giraffe: 1 },
};
