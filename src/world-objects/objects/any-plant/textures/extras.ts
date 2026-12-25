import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const wood: Pixel = (x, y, noise, base) => {
  const wave = noise.fbm(x, y, { across: 4, up: 2, octaves: 3 });
  const fibre = noise.fbm(x + wave * 30, y, { across: 70, up: 4, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 140, up: 60, octaves: 3 });
  const light = 0.92 + wave * 0.28 + fibre * 0.4 + grain * 0.2;
  return [base[0] * light, base[1] * light, base[2] * light, Math.min(Math.max(0.5 + fibre * 0.5 + grain * 0.2, 0), 1)];
};

const metal: Pixel = (x, y, noise, base) => {
  const cloud = noise.fbm(x, y, { across: 5, up: 5, octaves: 5 });
  const brushed = noise.fbm(x, y, { across: 8, up: 110, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 150, up: 150, octaves: 2 });
  const rust = Math.min(Math.max((cloud - 0.15) * 3, 0), 0.6);
  const light = 0.92 + cloud * 0.2 + brushed * 0.16 + grain * 0.2;
  const mix = (from: number, brown: number) => (from + (brown - from) * rust) * light;
  return [mix(base[0], 118), mix(base[1], 84), mix(base[2], 58), Math.min(Math.max(0.5 + brushed * 0.25 + grain * 0.25 - rust * 0.2, 0), 1)];
};

const none = () => {};
export const woodTexture = (): TextureSpec => ({ metres: 0.25, reliefDepth: 0.0014, pixel: wood, draw: none, relief: none });
export const metalTexture = (): TextureSpec => ({ metres: 0.2, reliefDepth: 0.0006, pixel: metal, draw: none, relief: none });
