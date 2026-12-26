import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num, type Num } from "../../../kit/drawing.ts";

const pixel = drawing(({ x, y, base }) => {
  const cloud = noise.fbm(x, y, { across: 4, up: 3, octaves: 4 });
  const fibre = noise.fbm(x, y, { across: 60, up: 5, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const woody = noise.fbm(x.plus(500), y, { across: 5, up: 4, octaves: 4 }).times(2).clamp(0, 0.5);
  const light = cloud.times(0.25).plus(0.95).plus(fibre.times(0.28)).plus(grain.times(0.22));
  const mix = (from: Num, bark: number) => from.plus(num(bark).minus(from).times(woody)).times(light);
  return [mix(base[0], 128), mix(base[1], 112), mix(base[2], 76), fibre.times(0.45).plus(0.5).plus(grain.times(0.25)).clamp()];
});

export const stemTexture = (): TextureSpec => ({ metres: 0.2, reliefDepth: 0.0012, pixel, draw: () => {}, relief: () => {} });
