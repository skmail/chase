/** Small helpers for single numbers, and the lists of a matrix. */
export type Nine = [number, number, number, number, number, number, number, number, number];
export type Sixteen = [...Nine, number, number, number, number, number, number, number];

export const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
export const euclideanModulo = (n: number, m: number): number => ((n % m) + m) % m;

const lerp = (from: number, to: number, t: number): number => (1 - t) * from + t * to;
const inverseLerp = (from: number, to: number, value: number): number => (from === to ? 0 : (value - from) / (to - from));

export const MathUtils = {
  DEG2RAD: Math.PI / 180,
  RAD2DEG: 180 / Math.PI,
  clamp,
  euclideanModulo,
  lerp,
  inverseLerp,
  mapLinear: (x: number, a1: number, a2: number, b1: number, b2: number): number => b1 + ((x - a1) * (b2 - b1)) / (a2 - a1),
  degToRad: (degrees: number): number => degrees * (Math.PI / 180),
  radToDeg: (radians: number): number => radians * (180 / Math.PI),
  smoothstep(x: number, low: number, high: number): number {
    if (x <= low) return 0;
    if (x >= high) return 1;
    const t = (x - low) / (high - low);
    return t * t * (3 - 2 * t);
  },
  smootherstep(x: number, low: number, high: number): number {
    if (x <= low) return 0;
    if (x >= high) return 1;
    const t = (x - low) / (high - low);
    return t * t * t * (t * (t * 6 - 15) + 10);
  },
};
