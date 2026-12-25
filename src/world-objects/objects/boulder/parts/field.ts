/** Noise in space, so a boulder and the two halves of a split one share the same rock. */
export interface Field {
  /** Smooth variation, about -1 to 1. `size` is the width of one feature in metres. */
  smooth(x: number, y: number, z: number, size: number): number;
  /** Several sizes of the same, each half as wide and half as strong. */
  rough(x: number, y: number, z: number, size: number, octaves: number): number;
}

export function createField(seed: number): Field {
  const corner = (x: number, y: number, z: number) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(z, 1911520717) ^ seed;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = Math.imul(h ^ (h >>> 15), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const smooth = (px: number, py: number, pz: number, size: number) => {
    const [x, y, z] = [px / size, py / size, pz / size];
    const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const [fx, fy, fz] = [x - ix, y - iy, z - iz];
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const w = fz * fz * (3 - 2 * fz);
    const [jx, jy, jz] = [ix + 1, iy + 1, iz + 1];
    const a = corner(ix, iy, iz);
    const b = corner(ix, jy, iz);
    const c = corner(ix, iy, jz);
    const d = corner(ix, jy, jz);
    const low = a + (corner(jx, iy, iz) - a) * u;
    const near = low + (b + (corner(jx, jy, iz) - b) * u - low) * v;
    const high = c + (corner(jx, iy, jz) - c) * u;
    return near + (high + (d + (corner(jx, jy, jz) - d) * u - high) * v - near) * w;
  };
  return {
    smooth,
    rough(x, y, z, size, octaves) {
      let sum = 0;
      let weight = 1;
      let total = 0;
      for (let i = 0; i < octaves; i++) {
        sum += smooth(x + i * 17.3, y - i * 9.1, z + i * 5.7, size / 2 ** i) * weight;
        total += weight;
        weight *= 0.5;
      }
      return sum / total;
    },
  };
}

export function step(low: number, high: number, value: number): number {
  const t = Math.min(Math.max((value - low) / (high - low), 0), 1);
  return t * t * (3 - 2 * t);
}

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);
