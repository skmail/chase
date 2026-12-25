/** Noise and fixed random numbers in space, so every part of the cliff asks the same rock. */
export const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function step(low: number, high: number, value: number): number {
  const t = clamp((value - low) / (high - low));
  return t * t * (3 - 2 * t);
}

/** A fixed number from -1 to 1 for three whole numbers. */
export function chance(x: number, y: number, z: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1911520717) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}

/** Smooth clouds, about -1 to 1. `size` is the width of one feature in metres. */
export function cloud(px: number, py: number, pz: number, size: number, seed: number): number {
  const [x, y, z] = [px / size, py / size, pz / size];
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const a = chance(ix, iy, iz, seed);
  const b = chance(ix, iy + 1, iz, seed);
  const c = chance(ix, iy, iz + 1, seed);
  const d = chance(ix, iy + 1, iz + 1, seed);
  const near = a + (chance(ix + 1, iy, iz, seed) - a) * u;
  const low = near + (b + (chance(ix + 1, iy + 1, iz, seed) - b) * u - near) * v;
  const far = c + (chance(ix + 1, iy, iz + 1, seed) - c) * u;
  return low + (far + (d + (chance(ix + 1, iy + 1, iz + 1, seed) - d) * u - far) * v - low) * w;
}

/** Remembers a slow function of two lengths at points 12 cm apart, and takes straight lines between them. */
export function remembered(of: (a: number, b: number) => number, reach: number): (a: number, b: number) => number {
  const gap = 0.12;
  const half = Math.ceil(reach / gap) + 1;
  const wide = half * 2;
  const known = new Float64Array(wide * wide).fill(NaN);
  const at = (i: number, j: number) => {
    const slot = (i + half) * wide + j + half;
    if (Number.isNaN(known[slot]!)) known[slot] = of(i * gap, j * gap);
    return known[slot]!;
  };
  return (a, b) => {
    const [x, y] = [a / gap, b / gap];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    if (i < -half || j < -half || i + 1 >= half || j + 1 >= half) return of(a, b);
    const [u, v] = [x - i, y - j];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}
