/** Bodies with another plan: legs that stand out to the sides, two legs and a tail that carries, a shell, a crouching jumper, and an ape on its hands. Read from one side photo each, see giants.ts. */
import { CANINE } from "../../creature/canine-body.ts";
import type { FootShape } from "../species.ts";
import type { Traced } from "../traced.ts";
import { CAT } from "./cat.ts";
import { COW } from "./cow.ts";
import { SOLE } from "./giants.ts";

const PAW = CANINE.front.foot;
/** A long foot that lies flat on the ground, as in a hare. The heel is where other animals have the fetlock. */
const flat = (long: number): FootShape => ({ ...CANINE.hind.foot, rows: CANINE.hind.foot.rows.map(([y, toe, heel, half]) => [y, toe * 1.3, heel * 1.3, half * 1.15]), pastern: long, angle: 1.36, fetlock: PAW.fetlock * 0.45 + long * Math.cos(1.36) });
/** The hand of an ape between the knuckles and the ground, and its hind foot ahead of the ball. */
const FIST: FootShape = { ...PAW, angle: 0.1, pastern: 0.03, fetlock: 0.065, toe: [0.05, -0.035] };
const TOES: FootShape = { ...PAW, heeled: true, pastern: 0.02, fetlock: 0.045, toe: [0.07, -0.0326] };
/** A hand that hangs at this height. */
const hand = (high: number): FootShape => ({ ...PAW, fetlock: high });

export const CROCODILE: Traced = {
  // It walks low: the belly is a fifth of the height of the withers over the ground, and the feet stand far out to the sides.
  like: CANINE, photo: [112, 33, 55], dock: 0.9, stance: 0.3,
  back: [[64, 88], [84, 91], [109, 92], [138, 90], [160, 88]],
  belly: [[64, 51], [78, 47], [109, 44], [140, 45], [160, 49]],
  half: [0.34, 0.47, 0.55, 0.52, 0.42],
  crest: [[160, 88], [175, 87], [190, 87], [201.2, 86.3]], under: [[171, 50], [185, 48], [198, 49], [210.7, 52.0]], neckHalf: [0.38, 0.33],
  head: { eye: [217.6, 87.2], look: -0.09, top: [[201.2, 86.3], [209.2, 87.5], [215.8, 89.9], [224.3, 85.5], [235.8, 81.4], [252.8, 79.9], [272.0, 77.9], [280.0, 79.1], [287.6, 74.0]], bottom: [[213.7, 52.5], [230.2, 52.9], [258.4, 59.6], [279.2, 63.3], [287.6, 66.7]], half: [0.32, 0.26, 0.15, 0.135] },
  front: { root: [160, 68.0], joint: [167, 50], ankle: [162, 33 + PAW.fetlock * 55], pivot: [158, 78], edges: [[68, 146, 176, 0.16], [58, 151, 175, 0.13], [49, 155, 174, 0.1], [43, 157, 169, 0.08], [38, 156, 170, 0.085]], foot: PAW, spread: [0.46, 0.6] },
  hind: { root: [84, 68.0], joint: [77, 50], ankle: [84, 33 + PAW.fetlock * 55], pivot: [82, 78], edges: [[68, 66, 102, 0.19], [58, 70, 100, 0.155], [49, 72, 91, 0.115], [43, 77, 90, 0.085], [38, 78, 91, 0.09]], foot: PAW, spread: [0.48, 0.64] },
};
export const KANGAROO: Traced = {
  like: CANINE, photo: [86, 10, 71], dock: 0.7, stance: 0.12,
  back: [[58, 42], [61, 53], [66, 63], [73, 72], [83, 78], [93, 81], [101, 81], [108, 80]],
  belly: [[58, 34], [66, 33], [75, 36], [85, 41], [93, 47], [101, 54], [108, 60]],
  half: [0.15, 0.22, 0.2, 0.15, 0.1],
  crest: [[108, 80], [112, 81], [116, 84], [119, 88]], under: [[111, 63], [115, 67], [118, 72]], neckHalf: [0.09, 0.07],
  head: { eye: [127, 81], look: -0.5, top: [[119, 88], [124, 88], [129, 84], [134, 79], [138, 74]], bottom: [[118, 74], [124, 70], [131, 66.5], [136, 66]], half: [0.07, 0.077, 0.055, 0.046] },
  front: { root: [106, 63], joint: [108, 52], ankle: [113, 44], pivot: [103, 74], edges: [[66, 101, 114, 0.05], [58, 103, 112, 0.036], [52, 106, 113, 0.028], [44, 111, 115.5, 0.023]], foot: hand(34 / 71) },
  hind: { root: [90, 45], joint: [92, 30], ankle: [88, 14], pivot: [77, 60], edges: [[52, 66, 103, 0.11], [45, 74, 102, 0.09], [37, 85, 100, 0.06], [28, 88, 97, 0.042], [18, 85, 92, 0.034], [13, 84, 91, 0.034]], foot: flat(0.34) },
};
export const TORTOISE: Traced = {
  like: COW, photo: [78, 5, 56], dock: 0.7, stance: 0.4,
  back: [[18, 54], [25, 62], [45, 68], [78, 70], [110, 68], [130, 63], [138, 61]],
  belly: [[18, 42], [30, 32], [60, 27], [100, 27], [125, 32], [138, 40]],
  half: [0.3, 0.54, 0.62, 0.56, 0.36],
  crest: [[138, 61], [150, 61], [165, 63], [176, 65]], under: [[140, 40], [150, 46], [165, 50], [174, 51]], neckHalf: [0.17, 0.13],
  head: { eye: [187, 61], look: -0.08, top: [[176, 65], [184, 66.5], [190, 64], [194, 60], [195.5, 56]], bottom: [[175, 51], [184, 50], [190, 50], [194, 52]], half: [0.14, 0.14, 0.1, 0.065] },
  front: { root: [124, 42], joint: [128, 25], ankle: [126, 10.6], pivot: [120, 55], edges: [[45, 112, 141, 0.17], [30, 116, 141, 0.15], [20, 117, 138, 0.135], [10, 116, 138, 0.14]], foot: SOLE, spread: [0.1, 0.06] },
  hind: { root: [36, 42], joint: [32, 25], ankle: [33, 10.6], pivot: [38, 55], edges: [[45, 20, 52, 0.17], [30, 21, 46, 0.15], [20, 22, 43, 0.135], [10, 22, 44, 0.14]], foot: SOLE, spread: [0.06, 0.04] },
};
export const LION: Traced = {
  like: CAT, photo: [42, 0, 43.5], dock: 1.4, stance: 0.085,
  back: [[16, 34], [17.5, 36.5], [20, 38], [25, 39.3], [30, 40], [40, 40.5], [50, 40.8], [58, 41.8], [63, 43], [68, 43.5]],
  belly: [[16, 27], [22, 24], [32, 23.5], [37, 22.6], [45, 19.6], [52, 18.2], [60, 17.8], [68, 18]],
  half: [0.1, 0.15, 0.158, 0.172, 0.155],
  crest: [[68, 43.5], [73, 44.2], [78, 45], [83, 44.7]], under: [[73, 19.5], [77, 23.5], [80.5, 27.5], [84, 31]], neckHalf: [0.14, 0.12],
  head: { eye: [91.3, 39.5], look: -0.1, top: [[83, 44.7], [89, 45], [92, 40], [96.3, 34]], bottom: [[84, 31], [90, 30], [94, 31]], half: [0.115, 0.122, 0.095, 0.08] },
  front: { root: [66, 20], joint: [65.5, 12.6], ankle: [64.5, PAW.fetlock * 43.5], pivot: [64.5, 36], edges: [[21, 59.5, 72.5, 0.082], [17, 60.6, 70.4, 0.066], [12.6, 61.8, 68.6, 0.054], [8, 61.8, 67.4, 0.048], [4, 61.6, 67.6, 0.05]], foot: PAW },
  hind: { root: [25, 22], joint: [20, 11.4], ankle: [22, PAW.fetlock * 43.5], pivot: [25, 35], edges: [[25, 16.5, 34.5, 0.094], [20, 17.8, 30, 0.075], [15.5, 17.6, 26, 0.056], [12, 17, 23.2, 0.045], [8, 18.4, 23, 0.04], [4, 19.4, 24, 0.044]], foot: CANINE.hind.foot },
};
export const HARE: Traced = {
  like: CAT, photo: [40, 2, 54], dock: 1, stance: 0.13,
  back: [[9, 22], [10, 32], [15, 43], [25, 53], [35, 58], [50, 58], [62, 56], [72, 56]],
  belly: [[9, 14], [15, 11], [30, 11], [45, 14], [60, 20], [72, 27]],
  half: [0.12, 0.25, 0.27, 0.22, 0.15],
  crest: [[72, 56], [77, 59], [81, 64], [83, 69]], under: [[78, 30], [84, 38], [88, 46], [90, 51]], neckHalf: [0.13, 0.1],
  head: { eye: [92, 64], look: -0.3, top: [[83, 69], [88, 70.5], [94, 69], [99, 64], [103, 57]], bottom: [[89, 51], [94, 47.5], [99, 47], [102, 50]], half: [0.1, 0.115, 0.09, 0.065] },
  front: { root: [69, 29], joint: [66, 17], ankle: [69, 2 + PAW.fetlock * 54], pivot: [66, 44], edges: [[32, 58, 78, 0.075], [24, 60, 74, 0.055], [17, 62, 71, 0.042], [9, 65, 73, 0.04]], foot: PAW },
  hind: { root: [36, 21], joint: [27, 11], ankle: [22, 6.4], pivot: [30, 32], edges: [[28, 12, 52, 0.13], [20, 17, 50, 0.11], [12, 17, 38, 0.075], [6, 16, 27, 0.05]], foot: flat(0.36) },
};
export const GORILLA: Traced = {
  like: CANINE, photo: [42, 3, 86], dock: 4, stance: 0.18,
  back: [[3, 52], [4.5, 62], [10, 70], [20, 73], [35, 73.7], [45, 72.8], [57, 75.5], [62, 78], [70, 83], [75, 88]],
  belly: [[3, 46], [15, 36], [30, 32.5], [45, 28.5], [56, 27.5], [68, 30.5], [75, 34]],
  half: [0.17, 0.24, 0.27, 0.3, 0.3],
  crest: [[75, 88], [84, 94], [92, 99], [99, 101]], under: [[90, 52], [97, 57], [103, 62]], neckHalf: [0.25, 0.13],
  head: { eye: [109, 82], look: -0.6, top: [[99, 101], [106, 97], [111, 89], [114, 81], [117, 71]], bottom: [[101, 64], [106, 60], [111, 60], [115, 63]], half: [0.115, 0.11, 0.1, 0.085] },
  // As in other animals the root of a leg is the elbow and the knee, and under it are the wrist and the heel. See creature/gorilla-body.ts for the form.
  front: { root: [94, 38], joint: [102, 16], ankle: [104, 3 + FIST.fetlock * 86], pivot: [92, 68], edges: [[60, 80, 106, 0.1], [45, 82, 105, 0.09], [30, 87, 107, 0.085], [18, 93, 105, 0.06], [9, 95, 107, 0.06]], foot: FIST, spread: [0.04, 0.03] },
  hind: { root: [26, 38], joint: [18, 15], ankle: [27, 3 + TOES.fetlock * 86], pivot: [20, 57], edges: [[46, 5, 36, 0.11], [32, 10, 35, 0.09], [22, 10, 28, 0.08], [12, 11, 23, 0.055], [6, 18, 34, 0.055]], foot: TOES, spread: [0.03, 0.04] },
};
