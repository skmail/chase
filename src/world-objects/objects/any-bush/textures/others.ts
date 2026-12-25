import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const cut = (value: number) => Math.min(Math.max(value, 0), 1);
const plain = { draw: () => {}, relief: () => {} };

/** Young bark: grey and brown, with long shallow cracks and small pores across. */
const bark: Pixel = (x, y, noise, base) => {
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 5 });
  const bend = noise.fbm(x + 90, y, { across: 5, up: 3, octaves: 3 });
  const crack = noise.ridged(x + bend * 50, y, { across: 16, up: 3, octaves: 3 });
  const pore = Math.max(0.16 - noise.cells(x, y, 26, 40).edge, 0) * 1.2;
  const grain = noise.fbm(x, y, { across: 120, up: 60, octaves: 3 });
  const light = 0.84 + crack * 0.28 + cloud * 0.36 + grain * 0.28 + pore * 0.5;
  const grey = cut(cloud * 1.2) * 0.3;
  const mix = (from: number, to: number) => (from + (to - from) * grey) * light;
  return [mix(base[0], 140), mix(base[1], 134), mix(base[2], 120), cut(0.3 + crack * 0.45 + grain * 0.2 + pore * 0.4)];
};
export const barkTexture = (): TextureSpec => ({ metres: 0.16, reliefDepth: 0.0016, pixel: bark, ...plain });

const petal: Pixel = (x, y, noise, base) => {
  const cloud = noise.fbm(x, y, { across: 5, up: 4, octaves: 4 });
  const vein = noise.ridged(x + cloud * 20, y, { across: 36, up: 4, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 3 });
  const light = 0.96 + cloud * 0.18 + vein * 0.14 + grain * 0.18;
  return [base[0] * light, base[1] * light, base[2] * light, cut(0.35 + vein * 0.35 + grain * 0.22)];
};
export const petalTexture = (): TextureSpec => ({ metres: 0.1, reliefDepth: 0.0004, pixel: petal, ...plain });

/** A dull skin with a pale bloom in patches. */
const berry: Pixel = (x, y, noise, base) => {
  const cloud = noise.fbm(x, y, { across: 4, up: 4, octaves: 5 });
  const pore = Math.max(0.12 - noise.cells(x, y, 50, 50).edge, 0);
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 3 });
  const pale = cut(cloud * 0.35 + pore * 0.8) * 0.3;
  const light = 0.95 + cloud * 0.2 + grain * 0.2;
  const mix = (from: number) => from * light + (196 - from) * pale;
  return [mix(base[0]), mix(base[1]), mix(base[2]), cut(0.5 + cloud * 0.2 + grain * 0.24)];
};
export const berryTexture = (): TextureSpec => ({ metres: 0.05, reliefDepth: 0.0003, pixel: berry, tuning: { wear: 0.3 }, ...plain });

/** Old paint on iron, dull, with rust where it is thin. */
const metal: Pixel = (x, y, noise, base) => {
  const cloud = noise.fbm(x, y, { across: 5, up: 5, octaves: 5 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const rust = cut((noise.fbm(x + 500, y, { across: 9, up: 9, octaves: 4 }) - 0.32) * 5) * 0.7;
  const light = 0.95 + cloud * 0.2 + grain * 0.24;
  const mix = (from: number, to: number) => (from + (to - from) * rust) * light;
  return [mix(base[0], 122), mix(base[1], 82), mix(base[2], 58), cut(0.55 - rust * 0.25 + grain * 0.3)];
};
export const metalTexture = (): TextureSpec => ({ metres: 0.25, reliefDepth: 0.0008, pixel: metal, ...plain });
