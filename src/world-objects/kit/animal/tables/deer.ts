/** A deer in numbers, in parts of the height of its withers. Traced from two side photos on Wikimedia Commons, a stag ("Animals in Parc animalier de Bouillon 02") and a hind ("21 Cérvola als prats de Kings House"). */
import { type FootShape, type Gait, gait, GALLOP, graze, look, mix, type Muscle, type SkullShape, type Species, type Spot } from "../../animal.ts";
import type { Tint } from "../../shape.ts";

const WALK: Gait = { seconds: 1.05, height: 1.25, stands: 0.62, lands: [0.25, 0.75, 0, 0.5], front: [0.22, 0.21], hind: [0.23, 0.2], fling: 0.9, lift: [0.06, 0.04], tip: [1.25, 0.85], beats: 2, bounce: 0, lowest: [0.06, 0.31], swing: [0.72, 0.95], neck: [0.16, 0.7, 0.03], tail: 0.05 };
const TROT: Gait = { seconds: 0.66, height: 1.25, stands: 0.4, lands: [0.5, 0, 0, 0.5], front: [0.26, 0.24], hind: [0.27, 0.24], fling: 0.9, lift: [0.12, 0.08], tip: [1.55, 1.15], beats: 2, bounce: 0.02, lowest: [0.21, 0.21], swing: [0.72, 0.95], neck: [0.12, 0.9, 0.008], tail: 0.2 };
/** Both hind legs push, and it flies over what lies there. */
const LEAP: Gait = { seconds: 0.62, height: 1.25, stands: 0.22, lands: [0.3, 0.42, 0, 0.08], front: [0.28, 0.3], hind: [0.32, 0.31], fling: 1.5, lift: [0.24, 0.17], tip: [1.9, 1.5], beats: 1, bounce: 0.09, lowest: [0.44, 0.24], swing: [1.1, 1.15], neck: [0.5, 0.5, 0.05], tail: 0.7 };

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

const CLAWS: FootShape = {
  kind: "cloven",
  small: 0.009,
  rows: [
    [0.004, 0.021, 0.02, 0.02],
    [-0.004, 0.026, 0.025, 0.0245],
    [-0.018, 0.031, 0.027, 0.0265],
    [-0.043, 0.042, 0.029, 0.0285],
    [-0.05, 0.043, 0.028, 0.0275],
  ],
  pastern: 0.07,
  angle: 0.5,
  fetlock: 0.108,
  toe: [0.043, -0.0485],
};

/** From the tail to the withers: x, then back and belly of the hind, back and belly of the stag, and half the width. */
const ROWS = [
  [-0.5, 0.84, 0.75, 0.95, 0.87, 0.045, 0.1, 0.1],
  [-0.488, 0.89, 0.68, 1.005, 0.8, 0.094, 0.25, 0.1],
  [-0.455, 0.93, 0.6, 1.05, 0.74, 0.128, 0.35, 0.1],
  [-0.38, 0.975, 0.55, 1.083, 0.68, 0.15, 0.3, 0.15],
  [-0.28, 1, 0.535, 1.108, 0.64, 0.158, 0.22, 0.2],
  [-0.15, 1.002, 0.512, 1.106, 0.585, 0.16, 0.2, 0.2],
  [-0.02, 1.001, 0.445, 1.065, 0.542, 0.17, 0.2, 0.15],
  [0.11, 1, 0.447, 1.022, 0.53, 0.172, 0.26, 0.18],
  [0.25, 1, 0.458, 1.008, 0.515, 0.155, 0.45, 0.25],
  [0.39, 1, 0.478, 1, 0.5, 0.144, 0.6, 0.25],
] as const;

/** The head from the front, traced on "Biche DSCF0507" on Wikimedia Commons: a broad brow, a face that narrows evenly, a slim muzzle. */
const SKULL: SkullShape = {
  rows: [
    [0.08, 0.35, 0.062, 0.8, 0.07, -0.4, 0.068, 0, 0.042],
    [0.086, 0.4, 0.063, 0.84, 0.074, -0.4, 0.072, 0, 0.045],
    [0.099, 0.4, 0.063, 0.84, 0.075, -0.4, 0.073, 0, 0.044],
    [0.0775, 0.32, 0.045, 0.86, 0.07, -0.4, 0.068, 0, 0.038],
    [0.066, 0.2, 0.034, 0.86, 0.06, -0.36, 0.058, 0, 0.032],
    [0.054, 0.1, 0.028, 0.86, 0.051, -0.32, 0.0465, 0, 0.03],
    [0.048, 0.05, 0.027, 0.84, 0.0475, -0.28, 0.038, 0, 0.03],
    [0.045, 0.05, 0.028, 0.8, 0.044, -0.26, 0.036, 0, 0.029],
    [0.034, 0.05, 0.022, 0.78, 0.031, -0.26, 0.025, 0, 0.019],
  ],
  corner: 5.6,
  eye: { x: 0.158, y: 0.001, z: 0.0815, turn: 1.08, up: 0.1, roll: 0.1, half: 0.0158, high: 0.0099, brow: 0.0035, cheek: 0.002 },
};

/** From a hind (0) to a stag in autumn (1): a higher croup, a tucked belly and a heavy neck. */
export const deerOf = ({ stag, hoofTint: tint }: { stag: number; /** Hooves and antlers share a surface. */ hoofTint: Tint }): Species => ({
  trunk: ROWS.map(([x, back, belly, high, tucked, half, top, bottom]) => [x, mix(back, high, stag), mix(belly, tucked, stag), half, top, bottom] as const),
  belly: [3.4, 6, 7.4, 9.5],
  hips: 5,
  elbow: 0.53,
  ribs: { from: 5, to: 8, first: 5.5, gap: 0.37, count: 7 },
  neck: {
    angles: [-0.95, 0, 1.02],
    hangs: 0.2,
    reach: [mix(0.55, 0.5, stag), 0.09, 0.8],
    lean: [0.78, -0.13],
    face: [-0.85, -0.55, -1.5],
    throat: [[0.46, 0.205], [0.22, 0.165]],
    crest: { from: [0.06, -0.1, -0.15], to: [0.85, 0.05, -1.3], arch: [0.84, 1] },
    under: { from: [1.9, -0.6, -0.9], to: [0.4, 0.75, -1.25] },
    root: [
      { crest: 0.07, under: [[mix(0.5, 0.48, stag), mix(0.5, 0.53, stag)], [0.47, 0.48]], half: 0.1335, narrowTop: 0.62, narrowBottom: 0.25, thick: 0 },
      { crest: 0.16, under: [[mix(0.592, 0.585, stag), mix(0.56, 0.58, stag)], [0.53, 0.5]], half: 0.122, narrowTop: 0.58, narrowBottom: 0.42, thick: 0 },
      { crest: 0.28, under: [[mix(0.655, 0.7, stag), mix(0.635, 0.6, stag)], [0.59, 0.55]], half: 0.105, narrowTop: 0.5, narrowBottom: 0.5, thick: 0.5 },
    ],
    rows: [
      [0.42, 0.22, 0.094, 0.45, 0.3, 1],
      [0.56, 0.42, 0.085, 0.4, 0.3, 1],
      [0.71, 0.64, 0.083, 0.35, 0.3, 1],
      [0.86, 0.84, 0.083, 0.3, 0.3, 1],
      [1, 1, 0.079, 0.3, 0.3, 0.5],
    ],
  },
  head: [
    [0.08, 0.043, 0.4, 0.17, 0.07, 0.1, 0.4],
    [0.17, 0.057, 0.47, 0.172, 0.078, 0.02, 0.4],
    [0.28, 0.065, 0.55, 0.156, 0.082, 0, 0.45],
    [0.4, 0.06, 0.63, 0.136, 0.069, 0, 0.5],
    [0.53, 0.05, 0.71, 0.112, 0.049, 0.05, 0.45],
    [0.66, 0.044, 0.79, 0.087, 0.039, 0.1, 0.35],
    [0.79, 0.05, 0.87, 0.078, 0.037, 0.1, 0.25],
    [0.9, 0.054, 0.94, 0.064, 0.036, 0.12, 0.25],
    [0.975, 0.03, 0.985, 0.036, 0.025, 0.15, 0.25],
  ],
  headLength: 0.4,
  skull: SKULL,
  bumps: [
  [10.2, 0.05, 1, 0.45, 0.013, "muscle"],
  [9, -0.4, 0.8, 0.35, 0.012, "muscle"],
  [2.9, -0.15, 1.5, 0.5, 0.014, "muscle"],
  [4.5, 0.62, 0.4, 0.2, 0.007, "bone"],
  [5.1, 0.25, 0.55, 0.4, -0.009, "bone"],
  [11.2, -0.45, 1.6, 0.45, 0.005, "muscle"],
  [14, -0.5, 2.4, 0.2, -0.01, "all"],
  [13.6, 0.05, 2, 0.3, 0.006, "muscle"],
  // The hollow of the throat behind the cheek, and the hollow under the cheek bone.
  [17.3, -0.35, 0.5, 0.55, -0.009, "head"],
  [22.4, 0.1, 0.8, 0.3, -0.004, "headBone"],
  ],
  // A deer is dry: its muscles show softer than those of a horse, and the neck flows into the shoulder.
  muscles: MUSCLES.map(({ wide, push, ...rest }) => ({ ...rest, wide: wide * 1.15, push: push * (rest.isFront ? (push < 0 ? 0.1 : 0.45) : 0.7) })),
  bones: { pelvis: 3, back: 6.3, chest: 9.2, neck: [10.6, 11.5, 12.4, 13.3, 14.3, 15.3, 16.3], head: 17.6 },
  tail: { dock: 1.1, joints: [0, 0.26, 0.52, 0.78] },
  stance: 0.076,
  front: {
    root: [0.33, 0.52],
    joint: [0.004, 0.31],
    fetlock: 0.002,
    pivot: [0.32, 0.85],
    carries: [0.11, 0.17],
    opening: [8, 10],
    aside: -0.004,
    rows: [
      [0, 0, 0.0533, 0.0671, 0.0430],
      [0, 0.22, 0.0494, 0.0529, 0.0415],
      [0, 0.5, 0.0400, 0.0373, 0.0337],
      [0, 0.8, 0.0301, 0.0273, 0.0282],
      [0, 0.98, 0.0345, 0.0268, 0.0326],
      [1, 0.2, 0.0200, 0.0240, 0.0200],
      [1, 0.42, 0.0160, 0.0216, 0.0156],
      [1, 0.75, 0.0160, 0.0216, 0.0156],
      [1, 0.98, 0.0200, 0.0272, 0.0216],
      [2, 0.45, 0.0168, 0.0184, 0.0176],
      [2, 0.82, 0.0224, 0.0216, 0.0224],
      [2, 1.02, 0.0240, 0.0240, 0.0248],
      [2, 1.12, 0.0168, 0.0168, 0.0168],
    ],
    coarse: [1, 6, 9],
    foot: { ...CLAWS, tint },
  },
  hind: {
    root: [-0.29, mix(0.56, 0.64, stag)],
    joint: [-0.145, 0.4],
    fetlock: -0.115,
    pivot: [-0.335, 0.82],
    carries: [0.13, 0.22],
    opening: [2, 5],
    aside: 0.006,
    rows: [
      [0, 0, 0.0930, 0.1395, 0.0595],
      [0, 0.3, 0.0660, 0.0856, 0.0493],
      [0, 0.6, 0.0418, 0.0484, 0.0353],
      [0, 0.86, 0.0307, 0.0437, 0.0288],
      [0, 1, 0.0344, 0.0465, 0.0335],
      [1, 0.17, 0.0260, 0.0328, 0.0244],
      [1, 0.42, 0.0185, 0.0235, 0.0172],
      [1, 0.76, 0.0185, 0.0235, 0.0172],
      [1, 0.98, 0.0218, 0.0302, 0.0235],
      [2, 0.45, 0.0168, 0.0184, 0.0176],
      [2, 0.82, 0.0224, 0.0216, 0.0224],
      [2, 1.02, 0.0240, 0.0240, 0.0248],
      [2, 1.12, 0.0168, 0.0168, 0.0168],
    ],
    coarse: [1, 6, 9],
    foot: { ...CLAWS, tint },
  },
  ear: { at: 0.07, turn: 0.95, lean: -0.3, aside: 1.5, open: 0.3, rows: [] },
  eye: { at: 0.32, turn: 1.25, long: 0.0158, high: 0.0099, pupil: [0.62, 0.5] },
  mouth: { level: -0.2, line: [0.79, 0.82, 0.86, 0.9, 0.94, 0.975] },
  moves: { Walk: gait(WALK), Trot: gait(TROT), Gallop: GALLOP, Leap: gait(LEAP), Graze: graze({ seconds: 11, bites: 14 }), "Look around": look({ seconds: 7, neckRaise: 1 }) },
});
