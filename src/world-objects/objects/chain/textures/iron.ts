import type { Pixel } from "../../../kit/draw.ts";

const rise = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

/** Forged iron with a dark skin. Rust spreads over it in soft patches, and lies a little higher and rougher. */
export const ironPixel: Pixel = (x, y, noise, base, vars) => {
  const rust = Number(vars.rust);
  const patch = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const mid = noise.fbm(x, y, { across: 24, up: 24, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 110, up: 110, octaves: 2 });
  const spread = noise.fbm(x, y, { across: 5, up: 5, octaves: 5 }) * 0.8 + 0.5;
  const lies = rust <= 0 ? 0 : rise(1.02 - rust * 1.15, 1.5 - rust * 1.05, spread) * Math.min(rust * 1.6, 1);
  const tone = 1 + patch * 0.09 + mid * 0.05 + fine * 0.045;
  const warm = 1 + patch * 0.16 + mid * 0.1 + fine * 0.05;
  const put = (own: number, red: number) => own * tone * (1 - lies) + red * warm * lies;
  return [put(base[0], 112), put(base[1], 76), put(base[2], 56), 0.5 + mid * 0.1 + fine * 0.1 + lies * (0.08 + mid * 0.12)];
};
