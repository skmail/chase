/** The body of the dog family in numbers: a wolf, in parts of the height of its withers (75 cm). The body is measured on a wolf that stands exactly from the side, the head on one from the side and one from the front. */
import { type FootShape, type Gait, gait, GALLOP, type LegRow, look, mix, type Move, pounce, rest, type Species } from "../animal.ts";

const WALK: Gait = { seconds: 0.86, height: 0.75, stands: 0.62, lands: [0.25, 0.75, 0, 0.5], front: [0.27, 0.25], hind: [0.25, 0.25], fling: 0.8, lift: [0.075, 0.05], tip: [1.15, 0.8], beats: 2, bounce: 0.004, lowest: [0.06, 0.31], swing: [0.6, 0.8], neck: [0.5, 0.72, 0.012], tail: 0.08 };
const TROT: Gait = { seconds: 0.5, height: 0.75, stands: 0.44, lands: [0.5, 0, 0, 0.5], front: [0.21, 0.22], hind: [0.25, 0.25], fling: 0.85, lift: [0.12, 0.085], tip: [1.4, 1], beats: 2, bounce: 0.012, lowest: [0.22, 0.22], swing: [0.6, 0.85], neck: [0.6, 0.72, 0.008], tail: 0.12 };
const RUN: Gait = { seconds: 0.42, height: 0.75, stands: 0.25, lands: [0.47, 0.33, 0, 0.12], front: [0.25, 0.25], hind: [0.27, 0.22], fling: 0.5, lift: [0.17, 0.13], tip: [1.5, 1.1], beats: 1, bounce: 0.035, lowest: [0.52, 0.18], swing: [0.65, 0.8], neck: [0.8, 0.62, 0.05], tail: 0.55 };

export interface CanineMoves {
  /** How far the neck goes to its height in a gait: 1 is the wolf. A dog that carries its head high keeps more of that. */
  neck?: number;
  /** Half of the brush, in parts of the height of the withers: a pounce holds it over the ground. */
  brush?: number;
}
export function canineMoves({ neck = 1, brush }: CanineMoves): NonNullable<Species["moves"]> {
  const [walk, trot, run] = [WALK, TROT, RUN].map((own) => gait({ ...own, neck: [own.neck[0] * neck, own.neck[1], own.neck[2] * mix(0.4, 1, neck)] })) as [Move, Move, Move];
  return {
    Walk: walk,
    Trot: trot,
    Run: run,
    Gallop: GALLOP,
    Pounce: pounce({ seconds: 0.95, ...(brush && { tail: brush }) }),
    Sit: rest({ seconds: 6, pitch: 0.6, sink: 0.05, thigh: 0.74, flat: 0 }),
    Lie: rest({ seconds: 8, pitch: 0, sink: -0.012, thigh: 0.31, flat: 1 }),
    "Look around": look({ seconds: 8, neckRaise: 0.62, wag: 0.1 }),
  };
}

const PAW: FootShape = {
  kind: "paw",
  // The palm behind the toes, from the end of the leg to its pad.
  rows: [
    [0.014, 0.029, 0.027, 0.034],
    [-0.01, 0.04, 0.035, 0.047],
    [-0.027, 0.04, 0.037, 0.047],
    [-0.038, 0.028, 0.032, 0.037],
    [-0.0426, 0.016, 0.022, 0.026],
  ],
  pastern: 0.028,
  angle: 0.9,
  fetlock: 0.06,
  toe: [0.112, -0.0426],
};
const PASTERN: readonly LegRow[] = [
  [2, 0.4, 0.037, 0.038, 0.042],
  [2, 0.8, 0.035, 0.033, 0.039],
  [2, 1.15, 0.026, 0.025, 0.03],
];

/** Half the tail with its hair, so it lies on the ground when the wolf sits. */
export const CANINE_TAIL = 0.075;

/** One centimetre of a wolf with withers at 75 cm. The head is built in centimetres: x ahead from the front of the eye, y up. */
export const CANINE_CM = 1 / 75;
/** The outline of the head from the side: x, top, bottom, half width. The clay itself is in canine.ts. */
const OUTLINE = [
  [-9.5, 6.6, -7.6, 6],
  [-6.5, 6.9, -8.6, 6.6],
  [-3.4, 6.2, -9.3, 6.2],
  [-0.8, 4.8, -9.6, 5],
  [1.8, 2.2, -9.6, 3.9],
  [5, -0.7, -9.5, 3],
  [8, -2.4, -9, 2.4],
  [10.4, -3.7, -7.2, 1.7],
] as const;
/** The poll in the same centimetres, and the way from there to the nose. */
export const CANINE_POLL = [-10.4, 6.4] as const;
const LONG = 22;

export const CANINE: Species = {
  trunk: [
    [-0.545, 0.77, 0.66, 0.042, 0.1, 0.1],
    [-0.534, 0.84, 0.6, 0.078, 0.35, 0.1],
    [-0.503, 0.885, 0.565, 0.1, 0.42, 0.1],
    [-0.42, 0.935, 0.565, 0.115, 0.36, 0.15],
    [-0.31, 0.962, 0.58, 0.116, 0.28, 0.28],
    [-0.19, 0.975, 0.572, 0.112, 0.3, 0.32],
    [-0.055, 0.98, 0.555, 0.12, 0.34, 0.34],
    [0.075, 0.982, 0.51, 0.126, 0.38, 0.4],
    [0.185, 0.992, 0.485, 0.122, 0.48, 0.45],
    [0.28, 1, 0.475, 0.112, 0.6, 0.48],
  ],
  belly: [3.4, 5, 6.8, 8.6],
  hips: 5,
  elbow: 0.5,
  ribs: { from: 5, to: 8, first: 5.5, gap: 0.33, count: 8 },
  neck: {
    angles: [-0.28, 0, 1.2],
    reach: [0.485, 0, 0.66],
    lean: [0.62, -0.015],
    face: [-0.42, -0.2, -1.15],
    throat: [[0.48, 0.21], [0.34, 0.18]],
    crest: { from: [0.05, 0, -0.42], to: [1.15, -0.12, -1.15], arch: [0.95, 1] },
    under: { from: [0.65, 0.65, -0.2], to: [0.25, 0.75, -1.1] },
    root: [
      { crest: 0.08, under: [[0.4, 0.468], [0.38, 0.46]], half: 0.122, narrowTop: 0.58, narrowBottom: 0.42, thick: 0 },
      { crest: 0.17, under: [[0.52, 0.522], [0.49, 0.495]], half: 0.118, narrowTop: 0.52, narrowBottom: 0.45, thick: 0 },
      { crest: 0.28, under: [[0.612, 0.625], [0.56, 0.565]], half: 0.111, narrowTop: 0.46, narrowBottom: 0.5, thick: 0.5 },
    ],
    rows: [
      [0.41, 0.22, 0.104, 0.42, 0.5, 1],
      [0.55, 0.42, 0.1, 0.36, 0.45, 1],
      [0.7, 0.62, 0.097, 0.3, 0.42, 1],
      [0.86, 0.82, 0.099, 0.26, 0.38, 1],
      [1, 1, 0.097, 0.24, 0.32, 0.5],
    ],
  },
  head: OUTLINE.map(([x, top, bottom, half]) => [(x - CANINE_POLL[0]) / LONG, (top - CANINE_POLL[1]) * CANINE_CM, (x - CANINE_POLL[0]) / LONG, (CANINE_POLL[1] - bottom) * CANINE_CM, half * CANINE_CM, 0.2, 0.2] as const),
  headLength: LONG * CANINE_CM,
  bumps: [
    // Hip bone, and the hollow of the flank.
    [3.9, 0.72, 0.5, 0.2, 0.014, "bone"],
    [4.9, -0.2, 0.7, 0.5, -0.01, "bone"],
    [11.2, -0.1, 0.9, 0.4, 0.004, "bone"],
  ],
  muscles: [],
  bones: { pelvis: 3, back: 6.3, chest: 9, neck: [10.6, 11.5, 12.4, 13.3, 14.3, 15.3, 16.3], head: 17.6 },
  tail: { dock: 1.35, joints: [0, 0.17, 0.34, 0.51, 0.68, 0.84], thick: CANINE_TAIL },
  stance: 0.078,
  front: {
    root: [0.305, 0.495],
    joint: [0, 0.187],
    fetlock: 0.016,
    pivot: [0.3, 0.84],
    carries: [0.12, 0.165],
    opening: [8, 10],
    aside: 0.008,
    rows: [
      [0, 0, 0.082, 0.076, 0.05],
      [0, 0.25, 0.068, 0.067, 0.048],
      [0, 0.52, 0.059, 0.059, 0.044],
      [0, 0.8, 0.052, 0.051, 0.041],
      [0, 0.97, 0.049, 0.047, 0.042],
      [1, 0.3, 0.043, 0.045, 0.04],
      [1, 0.65, 0.038, 0.038, 0.04],
      [1, 0.94, 0.04, 0.039, 0.044],
      ...PASTERN,
    ],
    coarse: [1, 5, 8],
    foot: PAW,
  },
  hind: {
    root: [-0.352, 0.482],
    joint: [-0.234, 0.272],
    fetlock: -0.243,
    pivot: [-0.39, 0.8],
    carries: [0.12, 0.19],
    opening: [2, 5],
    aside: 0.008,
    rows: [
      [0, 0, 0.112, 0.156, 0.068],
      [0, 0.31, 0.093, 0.112, 0.06],
      [0, 0.56, 0.088, 0.066, 0.049],
      [0, 0.84, 0.072, 0.046, 0.037],
      [0, 0.99, 0.05, 0.054, 0.036],
      [1, 0.18, 0.038, 0.045, 0.035],
      [1, 0.5, 0.035, 0.038, 0.035],
      [1, 0.92, 0.038, 0.039, 0.041],
      ...PASTERN,
    ],
    coarse: [1, 5, 8],
    foot: PAW,
  },
  ear: { at: 0.09, turn: 0.72, lean: -0.32, aside: 0.22, open: 0.75, rows: [[0, 0.03], [1, 0.005]] },
  eye: { at: 0.33, turn: 1.35, long: 0.0195, high: 0.0122, roll: 0.2, pupil: [0.46, 0.6] },
  mouth: { level: -0.78, rise: 0.66, line: [0.38, 0.44, 0.5, 0.6, 0.7, 0.79, 0.86, 0.915, 0.945] },
  moves: canineMoves({}),
};
