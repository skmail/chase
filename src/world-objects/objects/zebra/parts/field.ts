/**
 * Where the stripes run, read from photos. Every white line that was traced has a number, and a soft surface through all of them gives a number
 * to each place between them. Black lies on the whole numbers, white on the halves.
 */
import { clamp, mix, smooth } from "../../../kit/animal.ts";

type Spot = readonly [x: number, y: number];
type Line = readonly [count: number, ...Spot[]];

export interface Field {
  at: (x: number, y: number) => number;
  /** How far it is to the next stripe, when one step of `y` is `tall` steps of `x`. */
  wide: (x: number, y: number, tall?: number) => number;
}

const bend = (dx: number, dy: number) => {
  const r = dx * dx + dy * dy;
  return r < 1e-12 ? 0 : r * Math.log(r);
};

/** The thinnest plate through all points, as a table that is quick to read. */
function plate(points: readonly (readonly [x: number, y: number, value: number])[], [x0, x1, y0, y1]: readonly [number, number, number, number], stiff: number): Field {
  const n = points.length;
  const rows = Array.from({ length: n + 3 }, (_, i) => Array.from({ length: n + 4 }, (_, j) => {
    const [p, q] = [points[i], points[j]];
    if (p && j === n + 3) return p[2];
    if (p && q) return bend(p[0] - q[0], p[1] - q[1]) + (i === j ? stiff : 0);
    const [spot, k] = p ? [p, j - n] : [q, i - n];
    return spot && k < 3 ? [1, spot[0], spot[1]][k]! : 0;
  }));
  for (let c = 0; c < n + 3; c++) {
    let best = c;
    for (let r = c + 1; r < n + 3; r++) if (Math.abs(rows[r]![c]!) > Math.abs(rows[best]![c]!)) best = r;
    [rows[c], rows[best]] = [rows[best]!, rows[c]!];
    const own = rows[c]!;
    for (let r = 0; r < n + 3; r++) {
      const row = rows[r]!;
      const by = r === c ? 0 : row[c]! / own[c]!;
      if (by !== 0) for (let j = c; j < n + 4; j++) row[j]! -= by * own[j]!;
    }
  }
  const w = rows.map((row, i) => row[n + 3]! / row[i]!);
  const [across, up] = [110, 80];
  const table = new Float32Array((across + 1) * (up + 1));
  for (let j = 0; j <= up; j++) {
    for (let i = 0; i <= across; i++) {
      const [x, y] = [mix(x0, x1, i / across), mix(y0, y1, j / up)];
      let sum = w[n]! + w[n + 1]! * x + w[n + 2]! * y;
      for (let k = 0; k < n; k++) sum += w[k]! * bend(x - points[k]![0], y - points[k]![1]);
      table[j * (across + 1) + i] = sum;
    }
  }
  // The checks ask this a million times, so it reads one cell without lists.
  const [stepX, stepY] = [(x1 - x0) / across, (y1 - y0) / up];
  const at = (x: number, y: number) => {
    const u = clamp((x - x0) / stepX, 0, across - 0.001);
    const v = clamp((y - y0) / stepY, 0, up - 0.001);
    const cell = Math.floor(v) * (across + 1) + Math.floor(u);
    const [s, t] = [u % 1, v % 1];
    return (table[cell]! * (1 - s) + table[cell + 1]! * s) * (1 - t) + (table[cell + across + 1]! * (1 - s) + table[cell + across + 2]! * s) * t;
  };
  const wide = (x: number, y: number, tall = 1) => {
    const cell = Math.floor(clamp((y - y0) / stepY, 0, up - 0.001)) * (across + 1) + Math.floor(clamp((x - x0) / stepX, 0, across - 0.001));
    const own = table[cell]!;
    return 1 / Math.max(Math.hypot((table[cell + 1]! - own) / stepX, (table[cell + across + 1]! - own) / (stepY * tall)), 1);
  };
  return { at, wide };
}

/** A white line that begins on the back and ends here. Behind it the count is one more. */
const ENDS: readonly Spot[] = [[0.2, 0.852], [0.12, 0.819], [-0.026, 0.63]];
export const added = (x: number, y: number) => ENDS.reduce((sum, [u, v]) => sum + smooth(0, Math.PI, Math.abs(Math.atan2(y - v, x - u)) * (y > v ? 1 : x > u ? 0 : Math.PI)), 0);

/** Trunk and haunch from the side, in parts of the height of the withers. */
const BODY: readonly Line[] = [
  // The stripe over the front leg, and its two arms.
  [0, [0.44, 1.1], [0.437, 0.99], [0.436, 0.9], [0.435, 0.81], [0.385, 0.745], [0.345, 0.66], [0.318, 0.58], [0.475, 0.745], [0.51, 0.66], [0.53, 0.59], [0.43, 0.7], [0.43, 0.58], [0.42, 0.45]],
  [-0.5, [0.46, 0.985], [0.462, 0.856], [0.486, 0.769], [0.527, 0.669], [0.556, 0.576]],
  [-1.5, [0.483, 1], [0.499, 0.883], [0.556, 0.783], [0.6, 0.69]],
  [0.5, [0.378, 0.991], [0.389, 0.869], [0.341, 0.741], [0.292, 0.596], [0.322, 0.5]],
  [1.5, [0.336, 0.983], [0.341, 0.869], [0.305, 0.756], [0.264, 0.626], [0.278, 0.5]],
  [2.5, [0.272, 0.97], [0.264, 0.856], [0.229, 0.726], [0.2, 0.583], [0.218, 0.48]],
  [3.5, [0.207, 0.963], [0.204, 0.917]],
  [4.5, [0.172, 0.941], [0.176, 0.826], [0.158, 0.696], [0.136, 0.554], [0.143, 0.47]],
  [5.5, [0.079, 0.933], [0.11, 0.889]],
  [6.5, [-0.161, 1.028], [-0.048, 0.956], [0.037, 0.883], [0.086, 0.798], [0.094, 0.683], [0.064, 0.554], [0.064, 0.46]],
  [7.5, [-0.275, 1.02], [-0.161, 0.941], [-0.062, 0.869], [0.002, 0.783], [0.026, 0.669], [0.006, 0.554], [0.002, 0.46]],
  [8.5, [-0.468, 0.976], [-0.347, 0.948], [-0.233, 0.883], [-0.119, 0.798], [-0.048, 0.711]],
  [9.5, [-0.539, 0.906], [-0.418, 0.876], [-0.29, 0.811], [-0.176, 0.719], [-0.077, 0.626], [-0.028, 0.554], [-0.02, 0.475]],
  [10.5, [-0.552, 0.841], [-0.431, 0.791], [-0.319, 0.733], [-0.226, 0.669], [-0.134, 0.583], [-0.092, 0.496]],
  [11.5, [-0.552, 0.761], [-0.418, 0.704], [-0.275, 0.646]],
  [12.5, [-0.525, 0.676], [-0.418, 0.646], [-0.319, 0.611]],
  [13.5, [-0.503, 0.604], [-0.347, 0.576]],
  [14.5, [-0.488, 0.546], [-0.361, 0.526]],
  [15.5, [-0.495, 0.476], [-0.381, 0.461]],
  [16.5, [-0.514, 0.404], [-0.404, 0.389]],
];
export const TRUNK = plate(BODY.flatMap(([count, ...line]) => (line as Spot[]).map(([x, y]) => [x, y, count - added(x, y)] as const)), [-0.66, 0.72, 0.34, 1.16], 2e-4);

/** From the back of the head to the middle of the forehead there are this many stripes, and from the middle down to the eye. */
const [POLL, MIDDLE] = [11, 15];
/** The head: place along it and angle from the middle line. Lines are counted from the corner of the mouth to the outside. */
const HEAD: readonly Line[] = [
  [2, [0.76, 2.69], [0.67, 2.37], [0.68, 2.11], [0.76, 1.79]],
  [3, [0.66, 2.95], [0.58, 2.48], [0.57, 2.09], [0.64, 1.68], [0.76, 1.45]],
  [4, [0.56, 2.9], [0.49, 2.43], [0.47, 2.12], [0.53, 1.66], [0.64, 1.37], [0.78, 1.25]],
  [5, [0.4, 3.1], [0.38, 2.34], [0.38, 1.91], [0.44, 1.61], [0.54, 1.38], [0.66, 1.17]],
  [6, [0.32, 2.89], [0.3, 2.22], [0.29, 1.82], [0.35, 1.55], [0.48, 1.24], [0.61, 1.05], [0.72, 0.98]],
  [7, [0.24, 3.04], [0.23, 2.17], [0.23, 1.73]],
  [8, [0.15, 2.84], [0.18, 2], [0.19, 1.62], [0.205, 1.4], [0.3, 1.27], [0.4, 1.08], [0.55, 0.9], [0.72, 0.8]],
  [9, [0.115, 2.67], [0.14, 1.93], [0.155, 1.48], [0.17, 1.15], [0.24, 0.89], [0.37, 0.8], [0.52, 0.75], [0.72, 0.7]],
  [10, [0.105, 1.93], [0.12, 1.43], [0.135, 1.14], [0.2, 0.8], [0.35, 0.67], [0.5, 0.63], [0.72, 0.58]],
  [12, [0.35, 0.4], [0.5, 0.38], [0.72, 0.35], [0.22, 0.45]],
  [14, [0.35, 0.135], [0.5, 0.13], [0.72, 0.12]],
  [MIDDLE, [0.33, 0], [0.45, 0], [0.6, 0], [0.75, 0], [0.9, 0]],
  [13.6, [0.22, 0]],
  [12.2, [0.15, 0]],
  [POLL, [0.08, 0], [0.08, 0.5], [0.08, 1], [0.08, 1.5], [0.08, 2], [0.075, 2.6], [0.07, 3.1]],
];
/** Counted from the back of the head, because there the stripes of the neck end. */
export const FACE = plate(HEAD.flatMap(([count, ...line]) => (line as Spot[]).map(([face, angle]) => [face, angle * 0.25, POLL - count] as const)), [0, 1, 0, Math.PI * 0.25], 2e-5);
