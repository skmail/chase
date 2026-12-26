/**
 * A cat in numbers, in parts of the height of its withers (25 cm). Measured on photos: the body on a short-haired tabby exactly from the
 * side, the head on a slim ginger cat from the side and on the tabby from the front.
 */
import { type FootShape, type Gait, gait, GALLOP, type LegRow, look, pounce, rest, type Species } from "../../animal.ts";

const WALK: Gait = { seconds: 0.8, height: 0.25, stands: 0.62, lands: [0.25, 0.75, 0, 0.5], front: [0.27, 0.25], hind: [0.25, 0.25], fling: 0.8, lift: [0.07, 0.05], tip: [1.1, 0.8], beats: 2, bounce: 0.004, lowest: [0.06, 0.31], swing: [0.6, 0.8], neck: [0.7, 0.8, 0.01], tail: 0.18 };
const TROT: Gait = { seconds: 0.44, height: 0.25, stands: 0.44, lands: [0.5, 0, 0, 0.5], front: [0.27, 0.26], hind: [0.27, 0.26], fling: 0.85, lift: [0.11, 0.08], tip: [1.4, 1], beats: 2, bounce: 0.01, lowest: [0.22, 0.22], swing: [0.6, 0.85], neck: [0.7, 0.72, 0.006], tail: 0.25 };
const RUN: Gait = { seconds: 0.36, height: 0.25, stands: 0.24, lands: [0.47, 0.33, 0, 0.12], front: [0.32, 0.3], hind: [0.36, 0.26], fling: 0.6, lift: [0.17, 0.13], tip: [1.5, 1.1], beats: 1, bounce: 0.045, lowest: [0.52, 0.18], swing: [0.75, 0.9], neck: [0.85, 0.55, 0.04], tail: 0.45 };

const PAW: FootShape = {
  kind: "paw",
  rows: [[0.01, 0.04, 0.03, 0.045], [-0.04, 0.03, 0.03, 0.04]],
  pastern: 0.03,
  angle: 0.8,
  fetlock: 0.07,
  toe: [0.1, -0.046],
};
const PASTERN: readonly LegRow[] = [
  [2, 0.4, 0.045, 0.047, 0.048],
  [2, 1.1, 0.038, 0.037, 0.044],
];

/** Half the tail, so it lies on the ground when the cat sits. Long hair needs more. */
export const TAIL_THICK = 0.045;

/** One centimetre of a cat with withers at 25 cm. The head is built in centimetres: x ahead from the front of the eye, y up. */
export const CM = 0.04;
/** The outline of the head from the side: x, top, bottom, half width. The clay itself is in head.ts. */
const OUTLINE = [
  [-4.7, 3.1, -2.2, 3.1],
  [-3.2, 3.45, -3, 3.6],
  [-1.6, 3.3, -3.5, 3.6],
  [-0.2, 2.9, -3.6, 3],
  [0.8, 2.3, -3.5, 2.1],
  [1.7, 0.2, -3.2, 1.5],
  [2.5, -0.7, -2.6, 0.9],
] as const;
/** The poll in the same centimetres, and the way from there to the nose. */
export const POLL = [-5.4, 2.7] as const;
const LONG = 8.1;

export const CAT: Species = {
  trunk: [
    [-0.56, 0.74, 0.6, 0.06, 0.1, 0.1],
    [-0.535, 0.81, 0.53, 0.1, 0.2, 0.1],
    [-0.48, 0.875, 0.5, 0.135, 0.25, 0.1],
    [-0.4, 0.925, 0.495, 0.155, 0.25, 0.1],
    [-0.29, 0.962, 0.5, 0.165, 0.22, 0.12],
    [-0.17, 0.98, 0.5, 0.17, 0.2, 0.15],
    [-0.04, 0.985, 0.49, 0.176, 0.2, 0.18],
    [0.09, 0.98, 0.475, 0.174, 0.24, 0.22],
    [0.2, 0.985, 0.462, 0.163, 0.32, 0.28],
    [0.29, 1, 0.465, 0.15, 0.42, 0.32],
  ],
  belly: [3.4, 5, 6.8, 8.6],
  hips: 5,
  elbow: 0.5,
  ribs: { from: 5, to: 8, first: 5.5, gap: 0.33, count: 8 },
  neck: {
    angles: [-0.86, 0, 1.2],
    hangs: 0.1,
    reach: [0.265, 0, 0.5],
    lean: [0.62, 0.1],
    face: [-0.5, 0.03, -1.15],
    throat: [[0.32, 0.215], [0.3, 0.2]],
    crest: { from: [0.05, 0, -0.42], to: [0.9, 0, -1.15], arch: [0.95, 1] },
    under: { from: [0.65, 0.65, -0.2], to: [0.25, 0.75, -1.1] },
    root: [
      { crest: 0.1, under: [[0.38, 0.49], [0.38, 0.48]], half: 0.142, narrowTop: 0.42, narrowBottom: 0.35, thick: 0 },
      { crest: 0.24, under: [[0.46, 0.56], [0.45, 0.54]], half: 0.134, narrowTop: 0.38, narrowBottom: 0.35, thick: 0 },
      { crest: 0.4, under: [[0.5, 0.65], [0.5, 0.62]], half: 0.126, narrowTop: 0.34, narrowBottom: 0.35, thick: 0.5 },
    ],
    rows: [
      [0.55, 0.25, 0.128, 0.3, 0.32, 1],
      [0.7, 0.5, 0.125, 0.26, 0.3, 1],
      [0.85, 0.75, 0.124, 0.22, 0.3, 1],
      [1, 1, 0.125, 0.2, 0.3, 0.5],
    ],
  },
  head: OUTLINE.map(([x, top, bottom, half]) => [(x - POLL[0]) / LONG, (top - POLL[1]) * CM, (x - POLL[0]) / LONG, (POLL[1] - bottom) * CM, half * CM, 0.2, 0.2] as const),
  headLength: LONG * CM,
  bumps: [],
  muscles: [],
  bones: { pelvis: 3, back: 6.3, chest: 9, neck: [10.6, 11.5, 12.4, 13.3, 14.3, 15.3], head: 16.4 },
  tail: { dock: 1.2, joints: [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.85], thick: TAIL_THICK },
  stance: 0.075,
  front: {
    root: [0.31, 0.5],
    joint: [-0.01, 0.2],
    fetlock: 0.0,
    pivot: [0.3, 0.84],
    carries: [0.12, 0.165],
    opening: [8, 10],
    aside: 0.004,
    rows: [
      [0, 0, 0.078, 0.082, 0.056],
      [0, 0.25, 0.066, 0.066, 0.052],
      [0, 0.52, 0.058, 0.056, 0.048],
      [0, 0.8, 0.052, 0.05, 0.045],
      [0, 0.97, 0.05, 0.05, 0.045],
      [1, 0.3, 0.047, 0.047, 0.044],
      [1, 0.65, 0.044, 0.045, 0.044],
      [1, 0.94, 0.045, 0.047, 0.047],
      ...PASTERN,
    ],
    coarse: [1, 5, 8],
    foot: PAW,
  },
  hind: {
    root: [-0.33, 0.5],
    joint: [-0.2, 0.27],
    fetlock: -0.2,
    pivot: [-0.38, 0.8],
    carries: [0.12, 0.19],
    opening: [2, 5],
    aside: 0.004,
    rows: [
      [0, 0, 0.12, 0.13, 0.07],
      [0, 0.31, 0.105, 0.1, 0.064],
      [0, 0.56, 0.08, 0.066, 0.052],
      [0, 0.84, 0.06, 0.046, 0.041],
      [0, 0.99, 0.046, 0.05, 0.039],
      [1, 0.18, 0.04, 0.043, 0.038],
      [1, 0.5, 0.038, 0.04, 0.038],
      [1, 0.92, 0.041, 0.043, 0.043],
      ...PASTERN,
    ],
    coarse: [1, 5, 8],
    foot: PAW,
  },
  ear: { at: 0.09, turn: 0.72, lean: -0.1, aside: 0.35, open: 0.6, rows: [[0, 0.03], [1, 0.005]] },
  eye: { at: 0.33, turn: 1.35, long: 0.0195, high: 0.0122, roll: 0.2, pupil: [0.46, 0.6] },
  mouth: { level: -0.78, rise: 0.66, line: [0.38, 0.44, 0.5, 0.6, 0.7, 0.79, 0.86, 0.915, 0.945] },
  moves: {
    Walk: gait(WALK),
    Trot: gait(TROT),
    Run: gait(RUN),
    Gallop: GALLOP,
    Pounce: pounce({ seconds: 0.95 }),
    Sit: rest({ seconds: 6, pitch: 0.74, sink: 0.05, thigh: 0.95, flat: 0 }),
    Lie: rest({ seconds: 8, pitch: 0, sink: 0, thigh: 0.4, flat: 1 }),
    "Look around": look({ seconds: 8, neckRaise: 0.95, wag: 0.4 }),
  },
};
