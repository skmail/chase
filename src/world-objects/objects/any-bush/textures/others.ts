import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num, type Num } from "../../../kit/drawing.ts";

const plain = { draw: () => {}, relief: () => {} };

/** Young bark: grey and brown, with long shallow cracks and small pores across. */
const bark = drawing(({ x, y, base }) => {
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 5 });
  const bend = noise.fbm(x.plus(90), y, { across: 5, up: 3, octaves: 3 });
  const crack = noise.ridged(x.plus(bend.times(50)), y, { across: 16, up: 3, octaves: 3 });
  const pore = num(0.16).minus(noise.cells(x, y, 26, 40).edge).max(0).times(1.2);
  const grain = noise.fbm(x, y, { across: 120, up: 60, octaves: 3 });
  const light = crack.times(0.28).plus(0.84).plus(cloud.times(0.36)).plus(grain.times(0.28)).plus(pore.times(0.5));
  const grey = cloud.times(1.2).clamp().times(0.3);
  const mix = (from: Num, to: number) => from.plus(num(to).minus(from).times(grey)).times(light);
  return [mix(base[0], 140), mix(base[1], 134), mix(base[2], 120), crack.times(0.45).plus(0.3).plus(grain.times(0.2)).plus(pore.times(0.4)).clamp()];
});
export const barkTexture = (): TextureSpec => ({ metres: 0.16, reliefDepth: 0.0016, pixel: bark, ...plain });

const petal = drawing(({ x, y, base }) => {
  const cloud = noise.fbm(x, y, { across: 5, up: 4, octaves: 4 });
  const vein = noise.ridged(x.plus(cloud.times(20)), y, { across: 36, up: 4, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 3 });
  const light = cloud.times(0.18).plus(0.96).plus(vein.times(0.14)).plus(grain.times(0.18));
  return [base[0].times(light), base[1].times(light), base[2].times(light), vein.times(0.35).plus(0.35).plus(grain.times(0.22)).clamp()];
});
export const petalTexture = (): TextureSpec => ({ metres: 0.1, reliefDepth: 0.0004, pixel: petal, ...plain });

/** A dull skin with a pale bloom in patches. */
const berry = drawing(({ x, y, base }) => {
  const cloud = noise.fbm(x, y, { across: 4, up: 4, octaves: 5 });
  const pore = num(0.12).minus(noise.cells(x, y, 50, 50).edge).max(0);
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 3 });
  const pale = cloud.times(0.35).plus(pore.times(0.8)).clamp().times(0.3);
  const light = cloud.times(0.2).plus(0.95).plus(grain.times(0.2));
  const mix = (from: Num) => from.times(light).plus(num(196).minus(from).times(pale));
  return [mix(base[0]), mix(base[1]), mix(base[2]), cloud.times(0.2).plus(0.5).plus(grain.times(0.24)).clamp()];
});
export const berryTexture = (): TextureSpec => ({ metres: 0.05, reliefDepth: 0.0003, pixel: berry, tuning: { wear: 0.3 }, ...plain });

/** Old paint on iron, dull, with rust where it is thin. */
const metal = drawing(({ x, y, base }) => {
  const cloud = noise.fbm(x, y, { across: 5, up: 5, octaves: 5 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const rust = noise.fbm(x.plus(500), y, { across: 9, up: 9, octaves: 4 }).minus(0.32).times(5).clamp().times(0.7);
  const light = cloud.times(0.2).plus(0.95).plus(grain.times(0.24));
  const mix = (from: Num, to: number) => from.plus(num(to).minus(from).times(rust)).times(light);
  return [mix(base[0], 122), mix(base[1], 82), mix(base[2], 58), num(0.55).minus(rust.times(0.25)).plus(grain.times(0.3)).clamp()];
});
export const metalTexture = (): TextureSpec => ({ metres: 0.25, reliefDepth: 0.0008, pixel: metal, ...plain });
