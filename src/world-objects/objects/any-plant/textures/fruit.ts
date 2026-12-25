import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const pixel: Pixel = (x, y, noise, base) => {
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 5 });
  const pores = noise.cells(x, y, 60, 60);
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 3 });
  const pale = Math.max(0.12 - pores.edge, 0) * pores.id * 1.6;
  const light = 0.95 + cloud * 0.24 + grain * 0.18;
  const mix = (from: number) => from * light + (215 - from) * pale;
  return [mix(base[0]), mix(base[1]), mix(base[2]), Math.min(Math.max(0.5 + cloud * 0.2 + grain * 0.22, 0), 1)];
};

export const fruitTexture = (): TextureSpec => ({ metres: 0.12, reliefDepth: 0.0006, pixel, draw: () => {}, relief: () => {} });
