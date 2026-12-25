import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const pixel: Pixel = (x, y, noise, base) => {
  const bend = noise.fbm(x, y, { across: 4, up: 3, octaves: 4 });
  const furrow = noise.ridged(x + bend * 60, y, { across: 14, up: 3, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 140, up: 60, octaves: 3 });
  const patch = noise.fbm(x + 300, y, { across: 3, up: 3, octaves: 4 });
  const light = 0.72 + furrow * 0.4 + grain * 0.3 + patch * 0.3;
  return [base[0] * light, base[1] * light, base[2] * light, Math.min(Math.max(0.25 + furrow * 0.5 + grain * 0.15, 0), 1)];
};

export const barkTexture = (metres: number): TextureSpec => ({ metres, reliefDepth: metres * 0.02, pixel, draw: () => {}, relief: () => {} });
