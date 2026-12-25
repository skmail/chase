/** A plains zebra in numbers: the table of the horse family with a deeper trunk, a short thick neck, a straight long face and round ears. Traced on three photos. */
import { EQUINE, type Species } from "../../../kit/animal.ts";

export const ZEBRA: Species = {
  ...EQUINE,
  // The croup is higher than the withers, and the belly hangs lower than that of a horse.
  trunk: [
    [-0.556, 0.85, 0.74, 0.045, 0.1, 0.1],
    [-0.541, 0.925, 0.655, 0.112, 0.25, 0.1],
    [-0.505, 0.985, 0.6, 0.162, 0.35, 0.1],
    [-0.425, 1.036, 0.565, 0.192, 0.3, 0.15],
    [-0.315, 1.06, 0.535, 0.2, 0.22, 0.2],
    [-0.185, 1.054, 0.502, 0.196, 0.15, 0.2],
    [-0.05, 1.027, 0.497, 0.212, 0.12, 0.15],
    [0.085, 0.997, 0.495, 0.214, 0.2, 0.18],
    [0.195, 0.984, 0.458, 0.2, 0.45, 0.25],
    [0.295, 0.997, 0.49, 0.182, 0.66, 0.25],
  ],
  elbow: 0.53,
  neck: {
    ...EQUINE.neck,
    reach: [0.445, 0.09, 0.69],
    throat: [[0.4, 0.17], [0.22, 0.17]],
    crest: { ...EQUINE.neck.crest, from: [0.5, -0.02, -0.15] },
    under: { ...EQUINE.neck.under, from: [1.2, 0.3, -0.9] },
    root: [
      { crest: 0.07, under: [[0.43, 0.52], [0.425, 0.483]], half: 0.178, narrowTop: 0.64, narrowBottom: 0.25, thick: 0 },
      { crest: 0.16, under: [[0.535, 0.57], [0.49, 0.49]], half: 0.162, narrowTop: 0.58, narrowBottom: 0.42, thick: 0 },
      { crest: 0.28, under: [[0.602, 0.665], [0.55, 0.515]], half: 0.136, narrowTop: 0.5, narrowBottom: 0.5, thick: 0.5 },
    ],
  },
  head: [
    [0.08, 0.04, 0.44, 0.17, 0.064, 0.25, 0.4],
    [0.17, 0.045, 0.52, 0.158, 0.0745, 0.1, 0.4],
    [0.28, 0.051, 0.595, 0.133, 0.081, 0.04, 0.45],
    [0.41, 0.056, 0.665, 0.112, 0.0755, 0.16, 0.5],
    [0.55, 0.058, 0.73, 0.098, 0.0605, 0.28, 0.45],
    [0.68, 0.062, 0.8, 0.08, 0.0495, 0.28, 0.35],
    [0.8, 0.063, 0.865, 0.068, 0.049, 0.16, 0.25],
    [0.9, 0.054, 0.935, 0.0645, 0.046, 0.12, 0.25],
    [0.95, 0.041, 0.969, 0.057, 0.041, 0.13, 0.25],
    [0.978, 0.025, 0.985, 0.045, 0.033, 0.15, 0.25],
  ],
  headLength: 0.42,
  // The brow lies over the eye, which sits further back than that of a horse.
  bumps: EQUINE.bumps.map((row) => (row[0] === 20.3 ? [19.85, 0.8, 0.6, 0.13, 0.008, "head"] : row[0] === 19.2 ? [18.8, 0.72, 0.35, 0.14, -0.005, "headBone"] : row)),
  stance: 0.09,
  front: {
    ...EQUINE.front,
    root: [0.345, 0.525],
    joint: [0.004, 0.288],
    pivot: [0.33, 0.85],
  },
  hind: {
    ...EQUINE.hind,
    root: [-0.33, 0.585],
    joint: [-0.165, 0.372],
    fetlock: -0.15,
    pivot: [-0.385, 0.84],
  },
  ear: { at: 0.05, turn: 0.66, lean: -0.55, aside: 0.36, open: 0.75, fine: 2, rows: [[-0.12, 0.018], [0, 0.022], [0.15, 0.029], [0.3, 0.0345], [0.45, 0.0365], [0.6, 0.0355], [0.74, 0.031], [0.87, 0.0228], [0.96, 0.012], [0.995, 0.004]] },
  eye: { at: 0.283, turn: 1.03, long: 0.0162, high: 0.0102, roll: 0.58, pupil: [0.62, 0.42] },
  mouth: { level: -0.56, rise: 0.1, line: [0.735, 0.77, 0.81, 0.86, 0.91, 0.95, 0.976] },
  tail: { dock: 1.1, joints: [0, 0.24, 0.48, 0.72] },
};
