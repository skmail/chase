import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise } from "../../../kit/drawing.ts";

const pixel = drawing(({ x, y, base }) => {
  const cloud = noise.fbm(x, y, { across: 5, up: 4, octaves: 4 });
  const vein = noise.ridged(x.plus(cloud.times(20)), y, { across: 40, up: 4, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 3 });
  const light = cloud.times(0.18).plus(0.98).plus(vein.times(0.16)).plus(grain.times(0.18));
  return [base[0].times(light), base[1].times(light), base[2].times(light), vein.times(0.35).plus(0.35).plus(grain.times(0.22)).clamp()];
});

export const petalTexture = (): TextureSpec => ({ metres: 0.12, reliefDepth: 0.0006, pixel, draw: () => {}, relief: () => {} });
