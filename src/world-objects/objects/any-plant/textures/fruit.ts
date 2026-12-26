import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num, type Num } from "../../../kit/drawing.ts";

const pixel = drawing(({ x, y, base }) => {
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 5 });
  const pores = noise.cells(x, y, 60, 60);
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 3 });
  const pale = num(0.12).minus(pores.edge).max(0).times(pores.id).times(1.6);
  const light = cloud.times(0.24).plus(0.95).plus(grain.times(0.18));
  const mix = (from: Num) => from.times(light).plus(num(215).minus(from).times(pale));
  return [mix(base[0]), mix(base[1]), mix(base[2]), cloud.times(0.2).plus(0.5).plus(grain.times(0.22)).clamp()];
});

export const fruitTexture = (): TextureSpec => ({ metres: 0.12, reliefDepth: 0.0006, pixel, draw: () => {}, relief: () => {} });
