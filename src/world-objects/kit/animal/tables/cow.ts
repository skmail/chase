/** A cow in numbers, in parts of the height of its withers. Measured on photos of dairy cows and a Swiss Brown cow from the side. */
import { type FootShape, type Gait, gait, GALLOP, graze, look, type Muscle, type Species, type Spot } from "../../animal.ts";

/** A quiet walk: a cow has three feet on the ground most of the time. */
const WALK: Gait = { seconds: 1.32, height: 1.42, stands: 0.66, lands: [0.25, 0.75, 0, 0.5], front: [0.25, 0.25], hind: [0.25, 0.23], fling: 0.8, lift: [0.05, 0.035], tip: [1.05, 0.7], beats: 2, bounce: 0, lowest: [0.06, 0.31], swing: [0.72, 0.9], neck: [0.35, 0.6, 0.022], tail: 0.04 };
const TROT: Gait = { seconds: 0.78, height: 1.42, stands: 0.46, lands: [0.5, 0, 0, 0.5], front: [0.25, 0.23], hind: [0.25, 0.22], fling: 0.85, lift: [0.09, 0.065], tip: [1.3, 0.95], beats: 2, bounce: 0.01, lowest: [0.22, 0.22], swing: [0.7, 0.92], neck: [0.4, 0.72, 0.01], tail: 0.35 };

const trunk = (key: number, level: number): Spot => ["trunk", key, level];
const leg = (key: number, fore: number): Spot => ["leg", key, fore];

const MUSCLES: readonly Muscle[] = [
  // Shoulder blade with its ridge, the muscle over the elbow, and the hollow behind the shoulder.
  { isFront: true, from: trunk(9.3, 0.7), to: trunk(10.7, -0.1), wide: 0.075, push: 0.01 },
  { isFront: true, from: trunk(8.6, 0.6), to: trunk(9.7, -0.05), wide: 0.06, push: 0.008 },
  { isFront: true, from: trunk(8.9, 0.62), to: trunk(10.2, -0.15), wide: 0.026, push: -0.006 },
  { isFront: true, from: trunk(8.6, 0), to: leg(0.5, -0.4), wide: 0.075, push: 0.008 },
  { isFront: true, from: trunk(7.7, 0.45), to: trunk(7.9, -0.5), wide: 0.05, push: -0.009 },
  // Breast and the point of the shoulder.
  { isFront: true, from: trunk(11.4, -0.2), to: leg(0, 0.7), wide: 0.06, push: 0.013 },
  { isFront: true, from: trunk(16, -0.2), to: trunk(11.6, -0.1), wide: 0.05, push: 0.006 },
  // Rump and thigh: flat and long, with a furrow along its back edge.
  { isFront: false, from: trunk(2.6, 0.35), to: leg(1.4, -0.1), wide: 0.085, push: 0.013 },
  { isFront: false, from: trunk(1.3, 0.3), to: leg(1.4, -0.9), wide: 0.05, push: 0.008 },
  { isFront: false, from: trunk(1.8, 0.35), to: leg(1.3, -0.6), wide: 0.026, push: -0.008 },
  { isFront: false, from: trunk(4, 0.2), to: leg(0.6, 0.8), wide: 0.05, push: 0.01 },
  { isFront: true, from: leg(0.5, 0.4), to: leg(2.3, 0.5), wide: 0.04, push: 0.008 },
  { isFront: false, from: leg(1.3, 0.4), to: leg(2.7, 0.4), wide: 0.036, push: 0.007 },
];

const CLOVEN: FootShape = {
  kind: "cloven",
  rows: [
    [0.011, 0.031, 0.031, 0.033],
    [-0.004, 0.035, 0.036, 0.036],
    [-0.022, 0.046, 0.041, 0.039],
    [-0.049, 0.061, 0.043, 0.042],
    [-0.057, 0.06, 0.042, 0.041],
  ],
  pastern: 0.06,
  angle: 0.66,
  fetlock: 0.106,
  toe: [0.061, -0.0586],
};

export const COW: Species = {
  // From the tail to the withers: a straight back, a square rump and a deep belly.
  trunk: [
    [-0.6, 0.885, 0.7, 0.05, 0.1, 0.1],
    [-0.588, 0.952, 0.63, 0.112, 0.4, 0.1],
    [-0.555, 0.99, 0.59, 0.146, 0.42, 0.1],
    [-0.47, 1.002, 0.55, 0.172, 0.34, 0.1],
    [-0.35, 1.005, 0.482, 0.188, 0.16, 0.2],
    [-0.23, 1, 0.41, 0.2, 0.3, 0.24],
    [-0.075, 0.997, 0.385, 0.222, 0.36, 0.22],
    [0.095, 0.995, 0.385, 0.218, 0.38, 0.24],
    [0.25, 0.992, 0.408, 0.186, 0.5, 0.3],
    [0.378, 0.98, 0.42, 0.16, 0.6, 0.32],
  ],
  belly: [3.4, 6, 7.2, 9],
  hips: 5,
  elbow: 0.53,
  ribs: { from: 5, to: 8, first: 5.3, gap: 0.37, count: 7 },
  neck: {
    angles: [-0.86, 0, 1.02],
    hangs: 0.2,
    reach: [0.44, 0.1, 0.66],
    lean: [0.78, -0.13],
    face: [-1.4, -0.72, -1.5],
    throat: [[0.42, 0.285], [0.25, 0.185]],
    crest: { from: [0.3, 0, -0.42], to: [1.2, 0, -1.15], arch: [0.95, 1] },
    under: { from: [0.5, 0.52, -0.2], to: [0.6, 0.2, -1.1] },
    root: [
      { crest: 0.08, under: [[0.465, 0.39], [0.45, 0.375]], half: 0.158, narrowTop: 0.6, narrowBottom: 0.4, thick: 0 },
      { crest: 0.18, under: [[0.55, 0.424], [0.525, 0.38]], half: 0.146, narrowTop: 0.55, narrowBottom: 0.5, thick: 0 },
      { crest: 0.3, under: [[0.635, 0.48], [0.595, 0.42]], half: 0.124, narrowTop: 0.48, narrowBottom: 0.6, thick: 0.5 },
    ],
    rows: [
      [0.43, 0.22, 0.106, 0.45, 0.62, 1],
      [0.57, 0.42, 0.092, 0.4, 0.6, 1],
      [0.71, 0.63, 0.081, 0.36, 0.55, 1],
      [0.86, 0.83, 0.076, 0.3, 0.45, 1],
      [1, 1, 0.074, 0.25, 0.35, 0.5],
    ],
  },
  head: [
    [0.06, 0.046, 0.42, 0.226, 0.076, 0.16, 0.45],
    [0.16, 0.047, 0.49, 0.212, 0.081, 0.06, 0.45],
    [0.28, 0.042, 0.555, 0.18, 0.083, 0, 0.45],
    [0.41, 0.038, 0.625, 0.164, 0.076, 0, 0.45],
    [0.55, 0.031, 0.7, 0.138, 0.063, 0.02, 0.42],
    [0.68, 0.027, 0.775, 0.112, 0.056, 0.05, 0.35],
    [0.8, 0.028, 0.855, 0.093, 0.059, 0.06, 0.25],
    [0.92, 0.036, 0.93, 0.076, 0.061, 0.06, 0.2],
    [1.02, 0.018, 0.99, 0.052, 0.046, 0.08, 0.2],
  ],
  headLength: 0.4,
  bumps: [
    // The hook of the hip, the pin bone beside the tail, and the hollow of the flank.
    [4, 0.76, 0.42, 0.17, 0.034, "bone"],
    [1.3, 0.66, 0.5, 0.2, 0.024, "bone"],
    [2.6, 0.62, 0.75, 0.26, -0.016, "bone"],
    [4.95, 0.45, 0.6, 0.32, -0.026, "bone"],
    [2.9, -0.15, 1.4, 0.5, 0.012, "muscle"],
    [9.6, -0.35, 1, 0.4, 0.012, "muscle"],
    [11, -0.05, 0.8, 0.3, 0.012, "bone"],
    [14, -0.4, 2.4, 0.25, -0.006, "all"],
    // Loose skin hangs in folds from the throat to the breast.
    [10.9, -0.72, 0.3, 0.45, 0.009, "all"],
    [11.7, -0.66, 0.26, 0.5, 0.01, "all"],
    [12.5, -0.62, 0.26, 0.5, 0.009, "all"],
    [13.4, -0.62, 0.28, 0.45, 0.008, "all"],
    // Cheek, throat, the ring of bone round the eye, the hollow in front of it, and the lips.
    [19.4, -0.35, 1.2, 0.4, 0.013, "head"],
    [17.3, -0.3, 0.5, 0.55, -0.006, "head"],
    [19.6, 0.66, 0.8, 0.22, 0.013, "head"],
    [21.6, 0.25, 1.2, 0.16, 0.005, "head"],
    [21.9, 0.75, 0.8, 0.2, -0.005, "headBone"],
    [22.3, -0.3, 0.9, 0.25, -0.006, "headBone"],
    [24.7, 0.35, 0.7, 0.3, 0.006, "head"],
    [24.8, -0.6, 0.7, 0.2, 0.004, "head"],
  ],
  muscles: MUSCLES,
  bones: { pelvis: 3, back: 6.3, chest: 9.2, neck: [10.6, 11.5, 12.4, 13.3, 14.3, 15.3, 16.3], head: 17.6 },
  tail: { dock: 1.5, joints: [0, 0.26, 0.52, 0.78] },
  stance: 0.098,
  front: {
    root: [0.398, 0.54],
    joint: [0.006, 0.262],
    fetlock: 0.006,
    pivot: [0.385, 0.85],
    carries: [0.11, 0.17],
    opening: [8, 10],
    aside: 0.012,
    rows: [
      [0, 0, 0.066, 0.071, 0.05],
      [0, 0.22, 0.062, 0.064, 0.051],
      [0, 0.5, 0.05, 0.047, 0.043],
      [0, 0.8, 0.039, 0.035, 0.037],
      [0, 0.98, 0.043, 0.036, 0.043],
      [1, 0.2, 0.031, 0.034, 0.033],
      [1, 0.42, 0.025, 0.028, 0.026],
      [1, 0.75, 0.025, 0.028, 0.027],
      [1, 0.98, 0.03, 0.037, 0.035],
      [2, 0.45, 0.027, 0.031, 0.031],
      [2, 0.82, 0.032, 0.033, 0.036],
      [2, 1.02, 0.025, 0.026, 0.026],
      [2, 1.12, 0.017, 0.02, 0.021],
    ],
    coarse: [1, 6, 9],
    foot: CLOVEN,
  },
  hind: {
    root: [-0.385, 0.565],
    joint: [-0.15, 0.335],
    fetlock: -0.165,
    pivot: [-0.43, 0.82],
    carries: [0.13, 0.22],
    opening: [2, 5],
    aside: 0.006,
    rows: [
      [0, 0, 0.12, 0.2, 0.07],
      [0, 0.3, 0.085, 0.15, 0.06],
      [0, 0.6, 0.055, 0.084, 0.045],
      [0, 0.86, 0.04, 0.06, 0.037],
      [0, 1, 0.043, 0.057, 0.042],
      [1, 0.17, 0.035, 0.044, 0.034],
      [1, 0.42, 0.026, 0.031, 0.025],
      [1, 0.76, 0.026, 0.031, 0.026],
      [1, 0.98, 0.03, 0.038, 0.034],
      [2, 0.45, 0.027, 0.031, 0.031],
      [2, 0.82, 0.032, 0.033, 0.036],
      [2, 1.02, 0.025, 0.026, 0.026],
      [2, 1.12, 0.017, 0.02, 0.021],
    ],
    coarse: [1, 6, 9],
    foot: CLOVEN,
  },
  // The ear stands out to the side, and its opening looks to the front.
  ear: { at: 0.075, turn: 1.12, lean: -0.35, aside: 3.2, open: 0.1, fine: 2, rows: [[-0.14, 0.013], [0, 0.0175], [0.12, 0.025], [0.26, 0.034], [0.42, 0.0395], [0.58, 0.039], [0.74, 0.0315], [0.88, 0.019], [0.98, 0.0055]] },
  eye: { at: 0.355, turn: 1.02, long: 0.0168, high: 0.0118, roll: 0.5, pupil: [0.66, 0.36] },
  mouth: { level: -0.42, line: [0.765, 0.8, 0.84, 0.89, 0.935, 0.985] },
  moves: { Walk: gait(WALK), Trot: gait(TROT), Gallop: GALLOP, Graze: graze({ seconds: 12, bites: 11 }), "Look around": look({ seconds: 10, neckRaise: 0.8 }) },
};
