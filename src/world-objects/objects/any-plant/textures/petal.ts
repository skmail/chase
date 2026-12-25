import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const pixel: Pixel = (x, y, noise, base) => {
  const cloud = noise.fbm(x, y, { across: 5, up: 4, octaves: 4 });
  const vein = noise.ridged(x + cloud * 20, y, { across: 40, up: 4, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 3 });
  const light = 0.98 + cloud * 0.18 + vein * 0.16 + grain * 0.18;
  return [base[0] * light, base[1] * light, base[2] * light, Math.min(Math.max(0.35 + vein * 0.35 + grain * 0.22, 0), 1)];
};

export const petalTexture = (): TextureSpec => ({ metres: 0.12, reliefDepth: 0.0006, pixel, draw: () => {}, relief: () => {} });
