import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const pixel: Pixel = (x, y, noise, base) => {
  const cloud = noise.fbm(x, y, { across: 4, up: 3, octaves: 4 });
  const fibre = noise.fbm(x, y, { across: 60, up: 5, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const woody = Math.min(Math.max(noise.fbm(x + 500, y, { across: 5, up: 4, octaves: 4 }) * 2, 0), 0.5);
  const light = 0.95 + cloud * 0.25 + fibre * 0.28 + grain * 0.22;
  const mix = (from: number, bark: number) => (from + (bark - from) * woody) * light;
  return [mix(base[0], 128), mix(base[1], 112), mix(base[2], 76), Math.min(Math.max(0.5 + fibre * 0.45 + grain * 0.25, 0), 1)];
};

export const stemTexture = (): TextureSpec => ({ metres: 0.2, reliefDepth: 0.0012, pixel, draw: () => {}, relief: () => {} });
