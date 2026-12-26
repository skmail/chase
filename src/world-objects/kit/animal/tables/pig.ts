/** A pig in numbers, in parts of the height of its withers. Body from a Middle White sow and a Landrace sow, head from a pot-bellied pig, all exactly from the side. */
import { type FootShape, type Gait, gait, GALLOP, graze, look, type Muscle, type Species, type Spot } from "../../animal.ts";

/** Short, quick steps: the legs are thin and the body hardly moves. */
const WALK: Gait = { seconds: 0.95, height: 0.85, stands: 0.66, lands: [0.25, 0.75, 0, 0.5], front: [0.16, 0.16], hind: [0.16, 0.15], fling: 0.7, lift: [0.035, 0.028], tip: [0.9, 0.6], beats: 2, bounce: 0, lowest: [0.06, 0.31], swing: [0.72, 0.9], neck: [0.35, 0.6, 0.015], tail: 0.05 };
const TROT: Gait = { seconds: 0.52, height: 0.85, stands: 0.45, lands: [0.5, 0, 0, 0.5], front: [0.17, 0.16], hind: [0.17, 0.15], fling: 0.75, lift: [0.055, 0.042], tip: [1.1, 0.8], beats: 2, bounce: 0.01, lowest: [0.22, 0.22], swing: [0.7, 0.92], neck: [0.4, 0.72, 0.008], tail: 0.2 };

const trunk = (key: number, level: number): Spot => ["trunk", key, level];
const leg = (key: number, fore: number): Spot => ["leg", key, fore];
const MUSCLES: readonly Muscle[] = [
  // The plate of the shoulder with the furrow behind it, and the round ham.
  { isFront: true, from: trunk(9.3, 0.4), to: leg(0.5, 0), wide: 0.12, push: 0.012 },
  { isFront: true, from: trunk(7.9, 0.3), to: trunk(8.1, -0.75), wide: 0.05, push: -0.011 },
  { isFront: false, from: trunk(2.6, 0.2), to: leg(0.8, -0.1), wide: 0.13, push: 0.014 },
  { isFront: false, from: trunk(4.6, 0), to: trunk(4.5, -0.75), wide: 0.05, push: -0.011 },
];

const FOOT: FootShape = {
  kind: "cloven",
  rows: [
    [0.01, 0.032, 0.031, 0.034],
    [-0.004, 0.036, 0.034, 0.037],
    [-0.02, 0.046, 0.036, 0.039],
    [-0.04, 0.058, 0.038, 0.041],
    [-0.047, 0.057, 0.037, 0.04],
  ],
  pastern: 0.045,
  angle: 0.5,
  fetlock: 0.087,
  toe: [0.058, -0.0485],
};

export const PIG: Species = {
  // A long barrel: the back is highest in the middle, and the ham is as wide as the shoulder.
  trunk: [
    [-0.715, 0.76, 0.56, 0.06, 0.1, 0.1],
    [-0.695, 0.845, 0.46, 0.125, 0.25, 0.1],
    [-0.645, 0.9, 0.4, 0.17, 0.25, 0.1],
    [-0.55, 0.958, 0.33, 0.2, 0.22, 0.1],
    [-0.41, 0.997, 0.225, 0.21, 0.2, 0.2],
    [-0.25, 1.026, 0.18, 0.218, 0.18, 0.2],
    [-0.05, 1.04, 0.198, 0.226, 0.18, 0.18],
    [0.14, 1.033, 0.212, 0.222, 0.2, 0.2],
    [0.3, 1.013, 0.262, 0.21, 0.24, 0.2],
    [0.44, 0.99, 0.29, 0.198, 0.28, 0.22],
  ],
  belly: [3.4, 5.4, 7.2, 9],
  hips: 5,
  elbow: 0.34,
  ribs: { from: 5, to: 8, first: 5.3, gap: 0.37, count: 7 },
  neck: {
    angles: [-0.86, 0, 1.02],
    hangs: 0.2,
    reach: [0.4, 0.06, 0.74],
    lean: [0.78, -0.7],
    face: [-1.5, -0.8, -1.42],
    throat: [[0.8, 0.3], [0.74, 0.27]],
    crest: { from: [0.3, -0.3, -0.3], to: [0.6, -0.85, -1.05], arch: [1, 1] },
    under: { from: [0.1, 0, -0.1], to: [0.1, 0.1, -0.5] },
    root: [
      { crest: 0.08, under: [[0.485, 0.315], [0.48, 0.31]], half: 0.195, narrowTop: 0.28, narrowBottom: 0.25, thick: 0 },
      { crest: 0.18, under: [[0.535, 0.342], [0.53, 0.33]], half: 0.19, narrowTop: 0.28, narrowBottom: 0.3, thick: 0 },
      { crest: 0.3, under: [[0.585, 0.366], [0.58, 0.35]], half: 0.182, narrowTop: 0.28, narrowBottom: 0.32, thick: 0.5 },
    ],
    rows: [
      [0.43, 0.22, 0.175, 0.26, 0.3, 1],
      [0.57, 0.42, 0.166, 0.24, 0.28, 1],
      [0.71, 0.63, 0.155, 0.22, 0.26, 1],
      [0.86, 0.83, 0.145, 0.2, 0.25, 1],
      [1, 1, 0.135, 0.18, 0.25, 0.5],
    ],
  },
  // Traced: a dished bridge, a jaw that runs level from the jowl to the lip.
  head: [
    [0.045, 0.002, 0.845, 0.256, 0.127, 0.14, 0.3],
    [0.146, 0.01, 0.879, 0.226, 0.121, 0.1, 0.3],
    [0.272, -0.004, 0.909, 0.201, 0.113, 0.06, 0.3],
    [0.382, -0.019, 0.929, 0.178, 0.103, 0.06, 0.3],
    [0.5, -0.029, 0.941, 0.156, 0.09, 0.1, 0.3],
    [0.64, -0.033, 0.957, 0.125, 0.075, 0.16, 0.26],
    [0.749, -0.025, 0.982, 0.097, 0.065, 0.16, 0.2],
    [0.823, -0.0165, 1.017, 0.081, 0.059, 0.12, 0.14],
    [0.874, -0.005, 1.05, 0.063, 0.055, 0.08, 0.1],
    [0.915, 0.012, 1.066, 0.044, 0.054, 0.06, 0.08],
  ],
  headLength: 0.4,
  bumps: [
    [2.9, -0.1, 1.5, 0.5, 0.014, "muscle"],
    [9.4, -0.3, 1.2, 0.45, 0.012, "muscle"],
    [4, 0.7, 0.5, 0.2, 0.014, "bone"],
    // Folds between neck and jowl, the jowl itself, the arch over the eye and the hollow in front of it.
    [15.6, -0.45, 0.45, 0.6, -0.01, "all"],
    [18.6, -0.6, 1.3, 0.4, 0.012, "head"],
    [18.9, 0.72, 0.6, 0.22, 0.007, "head"],
    [20.8, 0.15, 0.9, 0.3, 0.005, "head"],
    [21.6, 0.5, 0.9, 0.22, -0.006, "headBone"],
    [24.6, 0.1, 0.8, 0.35, 0.003, "head"],
  ],
  muscles: MUSCLES,
  bones: { pelvis: 3, back: 6.3, chest: 9.2, neck: [10.6, 11.8, 13, 14.3, 15.6], head: 17.4 },
  tail: { dock: 1.4, joints: [0, 0.35, 0.7] },
  stance: 0.115,
  front: {
    root: [0.43, 0.35],
    joint: [0.012, 0.192],
    fetlock: 0.006,
    pivot: [0.4, 0.66],
    carries: [0.1, 0.16],
    opening: [8, 10],
    aside: 0.008,
    rows: [
      [0, 0, 0.1, 0.105, 0.075],
      [0, 0.25, 0.098, 0.108, 0.072],
      [0, 0.55, 0.076, 0.088, 0.06],
      [0, 0.82, 0.06, 0.064, 0.05],
      [0, 0.98, 0.055, 0.053, 0.047],
      [1, 0.25, 0.043, 0.042, 0.04],
      [1, 0.5, 0.038, 0.039, 0.036],
      [1, 0.78, 0.037, 0.039, 0.036],
      [1, 0.98, 0.036, 0.042, 0.038],
      [2, 0.45, 0.033, 0.036, 0.036],
      [2, 0.82, 0.035, 0.035, 0.038],
      [2, 1.02, 0.028, 0.028, 0.029],
      [2, 1.12, 0.018, 0.02, 0.021],
    ],
    coarse: [1, 6, 9],
    foot: FOOT,
  },
  hind: {
    root: [-0.4, 0.4],
    joint: [-0.082, 0.232],
    fetlock: -0.062,
    pivot: [-0.42, 0.68],
    carries: [0.12, 0.2],
    opening: [2, 5],
    aside: 0.004,
    rows: [
      [0, 0, 0.15, 0.2, 0.1],
      [0, 0.3, 0.115, 0.15, 0.084],
      [0, 0.6, 0.095, 0.104, 0.066],
      [0, 0.86, 0.066, 0.068, 0.05],
      [0, 1, 0.056, 0.061, 0.047],
      [1, 0.2, 0.044, 0.05, 0.041],
      [1, 0.46, 0.039, 0.042, 0.036],
      [1, 0.76, 0.037, 0.041, 0.036],
      [1, 0.98, 0.036, 0.042, 0.038],
      [2, 0.45, 0.033, 0.036, 0.036],
      [2, 0.82, 0.035, 0.035, 0.038],
      [2, 1.02, 0.028, 0.028, 0.029],
      [2, 1.12, 0.018, 0.02, 0.021],
    ],
    coarse: [1, 6, 9],
    foot: FOOT,
  },
  ear: { at: 0.05, turn: 0.86, lean: -1.05, aside: 0.8, open: 0.35, rows: [[0, 0.02], [1, 0.005]] },
  eye: { at: 0.27, turn: 1.12, long: 0.0125, high: 0.0092, roll: 0.5, square: true, pupil: [0.6, 0.6] },
  mouth: { level: -0.5, line: [0.56, 0.62, 0.69, 0.76, 0.82, 0.865], rise: -0.12 },
  moves: { Walk: gait(WALK), Trot: gait(TROT), Gallop: GALLOP, "Root in the ground": graze({ seconds: 9, bites: 14 }), "Look around": look({ seconds: 8, neckRaise: 0.8 }) },
};
