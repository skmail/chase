/**
 * The horse family in numbers, in parts of the height of the withers: a horse, measured on photos of real horses from the side. Zebra and
 * donkey have the same sections, muscles and hooves, and other numbers in the tables.
 */
import { type Gait, gait, graze, look } from "./moves.ts";
import type { FootShape, Muscle, Species, Spot } from "./species.ts";

const WALK: Gait = { seconds: 1.12, height: 1.6, stands: 0.62, lands: [0.25, 0.75, 0, 0.5], front: [0.24, 0.23], hind: [0.26, 0.21], fling: 0.9, lift: [0.045, 0.03], tip: [1.25, 0.85], beats: 2, bounce: 0, lowest: [0.06, 0.31], swing: [0.72, 0.95], neck: [0.2, 0.7, 0.03], tail: 0.06 };
const TROT: Gait = { seconds: 0.74, height: 1.6, stands: 0.42, lands: [0.5, 0, 0, 0.5], front: [0.28, 0.25], hind: [0.29, 0.25], fling: 0.9, lift: [0.1, 0.07], tip: [1.55, 1.15], beats: 2, bounce: 0.014, lowest: [0.21, 0.21], swing: [0.72, 0.95], neck: [0.2, 0.9, 0.008], tail: 0.3 };
/** Both hind legs, then the front legs one after the other, and then it flies. */
const GALLOP: Gait = { seconds: 0.5, height: 1.6, stands: 0.26, lands: [0.27, 0.47, 0, 0.14], front: [0.3, 0.32], hind: [0.34, 0.33], fling: 1.7, lift: [0.21, 0.16], tip: [1.9, 1.5], beats: 1, bounce: 0.055, lowest: [0.44, 0.24], swing: [1.15, 1.2], neck: [0.75, 0.5, 0.05], tail: 0.85 };

const trunk = (key: number, level: number): Spot => ["trunk", key, level];
const leg = (key: number, fore: number): Spot => ["leg", key, fore];

const MUSCLES: readonly Muscle[] = [
  // Shoulder: two long muscles along the blade with its ridge between them, and the large one over the elbow.
  { isFront: true, from: trunk(10.1, 0.62), to: trunk(11.2, -0.15), wide: 0.052, push: 0.011 },
  { isFront: true, from: trunk(8.7, 0.6), to: trunk(10, -0.1), wide: 0.05, push: 0.009 },
  { isFront: true, from: trunk(9.4, 0.62), to: trunk(10.6, -0.2), wide: 0.024, push: -0.009 },
  { isFront: true, from: trunk(8.5, 0.05), to: leg(0.4, -0.4), wide: 0.075, push: 0.016 },
  { isFront: true, from: trunk(7.7, 0.25), to: trunk(7.9, -0.55), wide: 0.034, push: -0.009 },
  // Breast, and the band from the head down to the arm with the furrow of the vein under it.
  { isFront: true, from: trunk(11.9, -0.5), to: leg(0, 0.8), wide: 0.055, push: 0.013 },
  { isFront: true, from: trunk(16.2, -0.3), to: trunk(11.6, -0.2), wide: 0.042, push: 0.009 },
  { isFront: true, from: trunk(16, -0.68), to: trunk(12.4, -0.6), wide: 0.026, push: -0.008 },
  { isFront: true, from: trunk(15.5, 0.35), to: trunk(11, 0.5), wide: 0.05, push: 0.006 },
  // Croup and thigh, with the furrow that shows on every fit horse.
  { isFront: false, from: trunk(4.5, 0.62), to: trunk(2.3, 0.4), wide: 0.09, push: 0.011 },
  { isFront: false, from: trunk(2.5, 0.35), to: leg(1.6, -0.2), wide: 0.062, push: 0.013 },
  { isFront: false, from: trunk(1.4, 0.4), to: leg(1.8, -1), wide: 0.042, push: 0.01 },
  { isFront: false, from: trunk(1.9, 0.45), to: leg(1.6, -0.7), wide: 0.024, push: -0.011 },
  { isFront: false, from: trunk(4.2, 0.2), to: leg(0.7, 0.8), wide: 0.06, push: 0.012 },
  { isFront: false, from: trunk(3.4, 0.1), to: leg(1.2, 0.3), wide: 0.026, push: -0.007 },
  // Forearm and gaskin.
  { isFront: true, from: leg(0.6, 0.5), to: leg(2.4, 0.5), wide: 0.036, push: 0.008 },
  { isFront: true, from: leg(0.8, -0.6), to: leg(2.2, -0.6), wide: 0.028, push: 0.006 },
  { isFront: false, from: leg(1.4, 0.4), to: leg(2.8, 0.4), wide: 0.034, push: 0.007 },
];

const HOOF: FootShape = {
  kind: "hoof",
  rows: [
    [0.004, 0.024, 0.024, 0.024],
    [-0.004, 0.0315, 0.0315, 0.0315],
    [-0.02, 0.038, 0.034, 0.035],
    [-0.049, 0.05, 0.036, 0.0405],
    [-0.056, 0.049, 0.035, 0.0395],
  ],
  pastern: 0.074,
  angle: 0.68,
  fetlock: 0.112,
  toe: [0.05, -0.0545],
};

export const EQUINE: Species = {
  // From the tail to the withers.
  trunk: [
    [-0.5, 0.86, 0.74, 0.045, 0.1, 0.1],
    [-0.488, 0.915, 0.655, 0.108, 0.25, 0.1],
    [-0.455, 0.95, 0.6, 0.154, 0.35, 0.1],
    [-0.38, 0.985, 0.565, 0.182, 0.3, 0.15],
    [-0.28, 1, 0.56, 0.19, 0.22, 0.2],
    [-0.17, 0.982, 0.58, 0.186, 0.15, 0.2],
    [-0.05, 0.964, 0.562, 0.198, 0.12, 0.15],
    [0.07, 0.956, 0.543, 0.2, 0.2, 0.18],
    [0.17, 0.973, 0.535, 0.189, 0.45, 0.25],
    [0.26, 1, 0.535, 0.176, 0.66, 0.25],
  ],
  belly: [3.4, 6, 7.4, 9.5],
  hips: 5,
  elbow: 0.56,
  ribs: { from: 5, to: 8, first: 5.5, gap: 0.37, count: 7 },
  neck: {
    angles: [-0.86, 0, 1.02],
    hangs: 0.2,
    reach: [0.52, 0.09, 0.743],
    lean: [0.78, -0.13],
    face: [-1.36, -0.86, -1.52],
    throat: [[0.34, 0.138], [0.2, 0.152]],
    crest: { from: [0.72, 0, -0.15], to: [1, -0.42, -1.3], arch: [0.84, 1] },
    under: { from: [1.4, 0.3, -0.9], to: [1, -0.35, -1.25] },
    root: [
      { crest: 0.07, under: [[0.385, 0.55], [0.385, 0.503]], half: 0.173, narrowTop: 0.64, narrowBottom: 0.25, thick: 0 },
      { crest: 0.16, under: [[0.475, 0.605], [0.437, 0.506]], half: 0.156, narrowTop: 0.58, narrowBottom: 0.42, thick: 0 },
      { crest: 0.28, under: [[0.512, 0.69], [0.488, 0.53]], half: 0.13, narrowTop: 0.5, narrowBottom: 0.5, thick: 0.5 },
    ],
    rows: [
      [0.42, 0.22, 0.114, 0.5, 0.3, 1],
      [0.56, 0.42, 0.097, 0.45, 0.3, 1],
      [0.71, 0.64, 0.084, 0.4, 0.3, 1],
      [0.86, 0.84, 0.075, 0.35, 0.3, 1],
      [1, 1, 0.067, 0.3, 0.3, 0.5],
    ],
  },
  head: [
    [0.08, 0.045, 0.42, 0.15, 0.066, 0.25, 0.4],
    [0.17, 0.064, 0.5, 0.15, 0.073, 0.08, 0.4],
    [0.28, 0.069, 0.575, 0.132, 0.073, 0, 0.45],
    [0.41, 0.0655, 0.645, 0.112, 0.064, 0, 0.5],
    [0.55, 0.058, 0.715, 0.096, 0.054, 0.05, 0.45],
    [0.68, 0.052, 0.79, 0.083, 0.049, 0.1, 0.35],
    [0.8, 0.047, 0.865, 0.078, 0.05, 0.1, 0.25],
    [0.9, 0.037, 0.935, 0.073, 0.047, 0.12, 0.25],
    [0.975, 0.012, 0.975, 0.046, 0.032, 0.15, 0.25],
  ],
  headLength: 0.4,
  bumps: [
  [10.2, 0.05, 1, 0.45, 0.013, "muscle"],
  [9, -0.4, 0.8, 0.35, 0.012, "muscle"],
  [2.9, -0.15, 1.5, 0.5, 0.014, "muscle"],
  [4.5, 0.62, 0.4, 0.2, 0.007, "bone"],
  [5.1, 0.25, 0.55, 0.4, -0.009, "bone"],
  [11.2, -0.45, 1.6, 0.45, 0.005, "muscle"],
  [14, -0.5, 2.4, 0.2, -0.01, "all"],
  [13.6, 0.05, 2, 0.3, 0.006, "muscle"],
  // The round cheek, and the hollow of the throat behind it.
  [19, -0.4, 1.15, 0.42, 0.015, "head"],
  [17.3, -0.35, 0.5, 0.55, -0.009, "head"],
  // The ridge of the cheek bone from the eye down the face, the brow, the hollows over the eye and under the ridge, and the lips.
  [21.8, 0.12, 1.3, 0.12, 0.006, "head"],
  [20.3, 0.86, 0.5, 0.13, 0.008, "head"],
  [19.2, 0.7, 0.4, 0.16, -0.006, "headBone"],
  [22.2, -0.3, 0.9, 0.24, -0.006, "headBone"],
  [22.9, 0.5, 0.9, 0.2, -0.004, "headBone"],
  [24.9, 0.45, 0.6, 0.3, 0.005, "head"],
  [25, 0.02, 0.8, 0.13, 0.004, "head"],
  [24.9, -0.5, 0.7, 0.2, 0.004, "head"],
  [25.1, -0.2, 0.9, 0.09, -0.005, "head"],
  ],
  muscles: MUSCLES,
  bones: { pelvis: 3, back: 6.3, chest: 9.2, neck: [10.6, 11.5, 12.4, 13.3, 14.3, 15.3, 16.3], head: 17.6 },
  tail: { dock: 1.1, joints: [0, 0.26, 0.52, 0.78] },
  stance: 0.088,
  front: {
    root: [0.3, 0.545],
    joint: [0.004, 0.298],
    fetlock: 0.002,
    pivot: [0.29, 0.85],
    carries: [0.11, 0.17],
    opening: [8, 10],
    aside: -0.004,
    rows: [
      [0, 0, 0.062, 0.078, 0.05],
      [0, 0.22, 0.056, 0.06, 0.047],
      [0, 0.5, 0.044, 0.041, 0.037],
      [0, 0.8, 0.032, 0.029, 0.03],
      [0, 0.98, 0.036, 0.028, 0.034],
      [1, 0.2, 0.025, 0.03, 0.025],
      [1, 0.42, 0.02, 0.027, 0.0195],
      [1, 0.75, 0.02, 0.027, 0.0195],
      [1, 0.98, 0.025, 0.034, 0.027],
      [2, 0.45, 0.021, 0.023, 0.022],
      [2, 0.82, 0.028, 0.027, 0.028],
      [2, 1.02, 0.03, 0.03, 0.031],
      [2, 1.12, 0.021, 0.021, 0.021],
    ],
    coarse: [1, 6, 9],
    foot: HOOF,
  },
  hind: {
    root: [-0.275, 0.585],
    joint: [-0.155, 0.36],
    fetlock: -0.138,
    pivot: [-0.335, 0.82],
    carries: [0.13, 0.22],
    opening: [2, 5],
    aside: 0.006,
    rows: [
      [0, 0, 0.1, 0.15, 0.064],
      [0, 0.3, 0.071, 0.092, 0.053],
      [0, 0.6, 0.045, 0.052, 0.038],
      [0, 0.86, 0.033, 0.047, 0.031],
      [0, 1, 0.037, 0.05, 0.036],
      [1, 0.17, 0.031, 0.039, 0.029],
      [1, 0.42, 0.022, 0.028, 0.0205],
      [1, 0.76, 0.022, 0.028, 0.0205],
      [1, 0.98, 0.026, 0.036, 0.028],
      [2, 0.45, 0.021, 0.023, 0.022],
      [2, 0.82, 0.028, 0.027, 0.028],
      [2, 1.02, 0.03, 0.03, 0.031],
      [2, 1.12, 0.021, 0.021, 0.021],
    ],
    coarse: [1, 6, 9],
    foot: HOOF,
  },
  ear: { at: 0.05, turn: 0.62, lean: -0.62, aside: 0.2, open: 0.65, rows: [[-0.12, 0.013], [0, 0.0148], [0.15, 0.0178], [0.3, 0.0215], [0.45, 0.0226], [0.6, 0.021], [0.74, 0.0165], [0.87, 0.0098], [0.97, 0.0032]] },
  eye: { at: 0.355, turn: 0.86, long: 0.0132, high: 0.0096, pupil: [0.62, 0.42] },
  mouth: { level: -0.2, line: [0.79, 0.82, 0.86, 0.9, 0.94, 0.975] },
  moves: { Walk: gait(WALK), Trot: gait(TROT), Gallop: gait(GALLOP), Graze: graze({ seconds: 11, bites: 14 }), "Look around": look({ seconds: 9, neckRaise: 0.9 }) },
};
