import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num, type Num } from "../../../kit/drawing.ts";

const wood = drawing(({ x, y, base }) => {
  const wave = noise.fbm(x, y, { across: 4, up: 2, octaves: 3 });
  const fibre = noise.fbm(x.plus(wave.times(30)), y, { across: 70, up: 4, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 140, up: 60, octaves: 3 });
  const light = wave.times(0.28).plus(0.92).plus(fibre.times(0.4)).plus(grain.times(0.2));
  return [base[0].times(light), base[1].times(light), base[2].times(light), fibre.times(0.5).plus(0.5).plus(grain.times(0.2)).clamp()];
});

const metal = drawing(({ x, y, base }) => {
  const cloud = noise.fbm(x, y, { across: 5, up: 5, octaves: 5 });
  const brushed = noise.fbm(x, y, { across: 8, up: 110, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 150, up: 150, octaves: 2 });
  const rust = cloud.minus(0.15).times(3).clamp(0, 0.6);
  const light = cloud.times(0.2).plus(0.92).plus(brushed.times(0.16)).plus(grain.times(0.2));
  const mix = (from: Num, brown: number) => from.plus(num(brown).minus(from).times(rust)).times(light);
  return [mix(base[0], 118), mix(base[1], 84), mix(base[2], 58), brushed.times(0.25).plus(0.5).plus(grain.times(0.25)).minus(rust.times(0.2)).clamp()];
});

const none = () => {};
export const woodTexture = (): TextureSpec => ({ metres: 0.25, reliefDepth: 0.0014, pixel: wood, draw: none, relief: none });
export const metalTexture = (): TextureSpec => ({ metres: 0.2, reliefDepth: 0.0006, pixel: metal, draw: none, relief: none });
