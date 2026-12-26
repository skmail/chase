/** A goat in numbers, in parts of the height of its withers. The body is traced on a standing Saanen goat, the head exactly from the side on a brown goat ("Goat Capel Manor College Gardens 08") and from the front on "Saanen goat-04287-2", all on Wikimedia Commons. */
import { type FootShape, type Gait, gait, GALLOP, graze, type LegRow, look, mix, type Muscle, rear, type SkullShape, type Species, type Spot } from "../../animal.ts";
import type { Tint } from "../../shape.ts";

const WALK: Gait = { seconds: 0.95, height: 0.75, stands: 0.63, lands: [0.25, 0.75, 0, 0.5], front: [0.21, 0.21], hind: [0.21, 0.2], fling: 0.85, lift: [0.065, 0.045], tip: [1.15, 0.8], beats: 2, bounce: 0.002, lowest: [0.06, 0.31], swing: [0.7, 0.92], neck: [0.25, 0.75, 0.02], tail: 0.05 };
const TROT: Gait = { seconds: 0.55, height: 0.75, stands: 0.43, lands: [0.5, 0, 0, 0.5], front: [0.24, 0.23], hind: [0.24, 0.22], fling: 0.88, lift: [0.11, 0.08], tip: [1.4, 1.05], beats: 2, bounce: 0.017, lowest: [0.22, 0.22], swing: [0.7, 0.94], neck: [0.3, 0.85, 0.01], tail: 0.15 };

const trunk = (key: number, level: number): Spot => ["trunk", key, level];
const leg = (key: number, fore: number): Spot => ["leg", key, fore];
const MUSCLES: readonly Muscle[] = [
  { isFront: true, from: trunk(9.8, 0.62), to: trunk(11, -0.15), wide: 0.06, push: 0.004 },
  { isFront: true, from: trunk(8.6, 0.05), to: leg(0.4, -0.4), wide: 0.08, push: 0.011 },
  { isFront: true, from: trunk(7.7, 0.35), to: trunk(7.9, -0.5), wide: 0.05, push: -0.008 },
  { isFront: true, from: trunk(11.8, -0.4), to: leg(0, 0.7), wide: 0.08, push: 0.003 },
  // Croup, thigh, and the hollow of the flank in front of the hip.
  { isFront: false, from: trunk(4.4, 0.62), to: trunk(2.3, 0.4), wide: 0.085, push: 0.006 },
  { isFront: false, from: trunk(2.5, 0.35), to: leg(1.5, -0.2), wide: 0.075, push: 0.011 },
  { isFront: false, from: trunk(4.2, 0.2), to: leg(0.7, 0.8), wide: 0.055, push: 0.009 },
  { isFront: true, from: leg(0.6, 0.5), to: leg(2.4, 0.5), wide: 0.036, push: 0.005 },
  { isFront: false, from: leg(1.4, 0.4), to: leg(2.8, 0.4), wide: 0.034, push: 0.005 },
];

const CLOVEN: FootShape = {
  kind: "cloven",
  small: 0.01,
  rows: [
    [0.008, 0.025, 0.025, 0.026],
    [-0.004, 0.029, 0.03, 0.0295],
    [-0.021, 0.037, 0.034, 0.0325],
    [-0.046, 0.05, 0.036, 0.0345],
    [-0.054, 0.05, 0.035, 0.0335],
  ],
  pastern: 0.064,
  angle: 0.56,
  fetlock: 0.106,
  toe: [0.05, -0.0548],
};

/** From the tail to the withers: x, back, belly, half width, narrow at the top and at the bottom. */
const ROWS = [
  [-0.578, 0.832, 0.71, 0.04, 0.1, 0.1],
  [-0.563, 0.868, 0.63, 0.083, 0.3, 0.1],
  [-0.525, 0.892, 0.57, 0.115, 0.4, 0.1],
  [-0.446, 0.95, 0.532, 0.138, 0.42, 0.14],
  [-0.335, 0.984, 0.508, 0.15, 0.4, 0.2],
  [-0.195, 0.986, 0.456, 0.168, 0.36, 0.16],
  [-0.05, 0.98, 0.424, 0.18, 0.36, 0.12],
  [0.1, 0.973, 0.424, 0.174, 0.38, 0.14],
  [0.235, 0.98, 0.458, 0.154, 0.5, 0.22],
  [0.345, 0.998, 0.482, 0.133, 0.6, 0.26],
] as const;

const HEAD = [
  [0.06, 0.028, 0.45, 0.19, 0.08, 0.1, 0.42],
  [0.13, 0.062, 0.5, 0.19, 0.09, 0.02, 0.42],
  [0.23, 0.073, 0.55, 0.183, 0.095, 0, 0.44],
  [0.33, 0.068, 0.6, 0.171, 0.09, 0.02, 0.46],
  [0.44, 0.0575, 0.66, 0.159, 0.077, 0.08, 0.45],
  [0.55, 0.0525, 0.725, 0.147, 0.065, 0.12, 0.42],
  [0.66, 0.0455, 0.79, 0.132, 0.057, 0.14, 0.36],
  [0.76, 0.0396, 0.855, 0.1135, 0.05, 0.12, 0.28],
  [0.86, 0.0323, 0.92, 0.096, 0.049, 0.06, 0.2],
  [0.94, 0.0222, 0.985, 0.0755, 0.044, 0.06, 0.2],
  [1, 0.002, 1.032, 0.049, 0.034, 0.12, 0.25],
] as const;
/** How far the bridge rises, row by row, in a nose that is bowed like that of a Nubian goat. */
const BOW = [0, 0, 0.004, 0.012, 0.022, 0.027, 0.025, 0.018, 0.009, 0.003, 0];

/** The head from the front: a broad brow with the eyes far apart, and a face that narrows to a small muzzle. */
const SKULL: SkullShape = {
  rows: [
    [0.098, 0.35, 0.05, 0.8, 0.076, -0.4, 0.074, 0, 0.042],
    [0.112, 0.38, 0.06, 0.84, 0.08, -0.4, 0.078, 0, 0.045],
    [0.111, 0.36, 0.062, 0.84, 0.084, -0.4, 0.082, 0, 0.046],
    [0.094, 0.28, 0.048, 0.87, 0.083, -0.38, 0.081, 0, 0.045],
    [0.08, 0.18, 0.038, 0.87, 0.075, -0.35, 0.073, 0, 0.041],
    [0.068, 0.1, 0.034, 0.87, 0.0655, -0.3, 0.063, 0, 0.038],
    [0.056, 0.02, 0.032, 0.86, 0.056, -0.25, 0.053, 0, 0.034],
    [0.05, 0, 0.0315, 0.84, 0.05, -0.3, 0.046, 0, 0.032],
    [0.047, 0, 0.0325, 0.8, 0.047, -0.35, 0.0415, 0, 0.031],
    [0.042, 0, 0.031, 0.76, 0.04, -0.32, 0.039, 0, 0.03],
    [0.032, 0.05, 0.021, 0.74, 0.029, -0.16, 0.025, 0, 0.019],
  ],
  corner: 6.3,
  eye: { x: 0.121, y: -0.022, z: 0.0925, turn: 1.04, up: 0.1, roll: -0.42, half: 0.0178, high: 0.0102, brow: 0.0055, cheek: 0.002 },
};

export interface Form {
  /** 0 is a straight nose, 1 the bow of a Nubian goat, and below 0 it is hollow. */
  noseBow: number;
  /** 1 is the length of the face as measured. */
  faceLength: number;
  width: number;
  /** Ears that hang grow further back and lower, clear of the eyes. */
  earHang: number;
  /** Its length. The head of a goat with a long one stays higher over the grass. */
  beard: number;
}
const lower: readonly LegRow[] = [
  [1, 0.2, 0.0255, 0.028, 0.0255],
  [1, 0.42, 0.0205, 0.0255, 0.021],
  [1, 0.75, 0.0205, 0.0255, 0.0215],
  [1, 0.98, 0.026, 0.0325, 0.028],
  [2, 0.45, 0.022, 0.025, 0.024],
  [2, 0.82, 0.026, 0.0275, 0.0285],
  [2, 1.02, 0.023, 0.024, 0.0245],
  [2, 1.12, 0.016, 0.018, 0.019],
];

export function goatOf({ noseBow, faceLength, width, earHang, beard }: Form, tint: Tint): Species {
  // The bridge rises with the bow, and the line under the eyes stays.
  const bow = (i: number) => (BOW[i] ?? 0) * noseBow;
  return {
    trunk: ROWS.map(([x, back, belly, half, top, bottom]) => [x, back, belly, half * width, top, bottom] as const),
    belly: [3.4, 6, 7.4, 9.3],
    hips: 5,
    elbow: 0.5,
    ribs: { from: 5, to: 8, first: 5.4, gap: 0.37, count: 7 },
    neck: {
      angles: [-0.93, 0, 1.02],
      hangs: 0.2,
      clear: Math.max(beard - 0.14, 0) * 0.95,
      reach: [0.42, 0.07, 0.7],
      lean: [0.78, -0.13],
      face: [-1, -0.5, -1.5],
      throat: [[0.47, 0.19], [0.24, 0.165]],
      crest: { from: [-0.1, -0.1, -0.4], to: [1.25, 0.05, -1.25], arch: [1.1, 1] },
      under: { from: [1.5, -0.35, -0.7], to: [0.4, 0.75, -1.2] },
      root: [
        { crest: 0.08, under: [[0.44, 0.482], [0.43, 0.46]], half: 0.126 * mix(1, width, 0.7), narrowTop: 0.6, narrowBottom: 0.28, thick: 0 },
        { crest: 0.18, under: [[0.516, 0.516], [0.505, 0.48]], half: 0.117 * mix(1, width, 0.5), narrowTop: 0.55, narrowBottom: 0.4, thick: 0.2 },
        { crest: 0.3, under: [[0.568, 0.6], [0.56, 0.53]], half: 0.11, narrowTop: 0.48, narrowBottom: 0.48, thick: 0.5 },
      ],
      rows: [
        [0.43, 0.22, 0.1, 0.42, 0.42, 1],
        [0.57, 0.42, 0.09, 0.36, 0.4, 1],
        [0.71, 0.63, 0.083, 0.3, 0.4, 1],
        [0.86, 0.83, 0.079, 0.22, 0.42, 1],
        [1, 1, 0.079, 0.15, 0.42, 0.5],
      ],
    },
    head: HEAD.map(([face, high, jaw, deep, half, top, bottom], i) => [face, high + bow(i), jaw, deep, half, top, bottom] as const),
    headLength: 0.385 * faceLength,
    snoutHair: 2.2,
    skull: { ...SKULL, eye: { ...SKULL.eye, x: SKULL.eye.x * faceLength } },
    bumps: [
      [9.8, -0.1, 1, 0.45, 0.009, "muscle"],
      [2.9, -0.15, 1.4, 0.5, 0.011, "muscle"],
      // The hip bone, and the hollow in front of it.
      [4.4, 0.66, 0.35, 0.2, 0.011, "bone"],
      [5.1, 0.34, 0.6, 0.35, -0.012, "bone"],
      [17.3, -0.35, 0.5, 0.55, -0.008, "head"],
    ],
    muscles: MUSCLES,
    bones: { pelvis: 3, back: 6.3, chest: 9.2, neck: [10.6, 11.5, 12.4, 13.3, 14.3, 15.3, 16.3], head: 17.6 },
    tail: { dock: 1.2, joints: [0, 0.26, 0.52, 0.78] },
    stance: 0.082,
    front: {
      root: [0.3, 0.515],
      joint: [0.004, 0.29],
      fetlock: 0.003,
      pivot: [0.3, 0.84],
      carries: [0.11, 0.17],
      opening: [8, 10],
      aside: 0,
      rows: [
        [0, 0, 0.0615, 0.0705, 0.05],
        [0, 0.22, 0.0555, 0.0595, 0.047],
        [0, 0.5, 0.0445, 0.043, 0.039],
        [0, 0.8, 0.0345, 0.032, 0.0325],
        [0, 0.98, 0.0375, 0.031, 0.0355],
        ...lower,
      ],
      coarse: [1, 6, 9],
      foot: { ...CLOVEN, tint },
    },
    hind: {
      root: [-0.35, 0.575],
      joint: [-0.16, 0.36],
      fetlock: -0.135,
      pivot: [-0.39, 0.82],
      carries: [0.13, 0.22],
      opening: [2, 5],
      aside: 0.004,
      rows: [
        [0, 0, 0.1, 0.165, 0.068],
        [0, 0.3, 0.067, 0.12, 0.056],
        [0, 0.6, 0.0435, 0.068, 0.041],
        [0, 0.86, 0.033, 0.0525, 0.0325],
        [0, 1, 0.0375, 0.05, 0.036],
        [1, 0.17, 0.03, 0.038, 0.029],
        ...lower.slice(1),
      ],
      coarse: [1, 6, 9],
      foot: { ...CLOVEN, tint },
    },
    ear: { at: mix(0.05, 0.012, earHang), turn: mix(1.08, 1.3, earHang), lean: -0.6, aside: 1.05, open: 0.35, rows: [] },
    eye: { at: 0.18, turn: 1.33, long: 0.0178, high: 0.0112, pupil: [0.62, 0.3] },
    mouth: { level: -0.3, line: [0.79, 0.82, 0.86, 0.9, 0.94, 0.975] },
    moves: { Walk: gait(WALK), Trot: gait(TROT), Gallop: GALLOP, Graze: graze({ seconds: 10, bites: 13 }), "Look around": look({ seconds: 7, neckRaise: 1 }), "Rear up": rear({ seconds: 6, pitch: 0.78, back: 0.1, sink: 0.02, fold: [1.15, -0.1] }) },
  };
}
