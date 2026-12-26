import type { Pixel } from "../../../kit/draw.ts";
import { masonry } from "../../../kit/masonry.ts";
import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num, type Num } from "../../../kit/drawing.ts";

const nothing = () => {};
const limit = (value: number) => Math.min(Math.max(value, 0), 1);

/** Old climbers have stringy bark that comes off in long strips. */
const barkPixel = drawing(({ x, y, base }) => {
  const bend = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const strips = noise.ridged(x.plus(bend.times(60)), y, { across: 14, up: 2, octaves: 4 });
  const fibre = noise.fbm(x.plus(bend.times(60)), y, { across: 70, up: 4, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 120, up: 90, octaves: 3 });
  const patch = noise.fbm(x.plus(400), y, { across: 4, up: 3, octaves: 4 });
  const light = strips.times(0.5).plus(0.62).plus(fibre.times(0.26)).plus(grain.times(0.22)).plus(patch.times(0.2));
  const grey = patch.times(1.4).plus(0.2).clamp().times(0.35);
  const tone = (from: Num, pale: number) => from.plus(num(pale).minus(from).times(grey)).times(light);
  return [tone(base[0], 142), tone(base[1], 134), tone(base[2], 120), strips.times(0.55).plus(0.18).plus(fibre.times(0.24)).plus(grain.times(0.12)).clamp()];
});
export const barkTexture = (): TextureSpec => ({ metres: 0.32, reliefDepth: 0.006, pixel: barkPixel, draw: nothing, relief: nothing });

/** Petals: fine veins and soft folds, paler where they are thin. */
const flowerPixel = drawing(({ x, y, base }) => {
  const bend = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const { edge, id } = noise.cells(x.plus(bend.times(26)), y.plus(bend.times(26)), 15, 13);
  const fold = edge.times(1.5).min(1);
  const vein = noise.fbm(x.plus(bend.times(40)), y, { across: 60, up: 9, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 120, up: 120, octaves: 3 });
  const light = fold.times(0.12).plus(0.88).plus(id.minus(0.5).times(0.16)).plus(vein.times(0.12)).plus(grain.times(0.2));
  const pale = id.times(0.5).plus(bend.times(0.6)).clamp().times(0.32);
  const tone = (from: Num) => from.plus(num(246).minus(from).times(pale)).times(light);
  return [tone(base[0]), tone(base[1]), tone(base[2]), fold.times(0.24).plus(0.38).plus(id.times(0.1)).plus(vein.times(0.1)).plus(grain.times(0.1)).clamp()];
});
export const flowerTexture = (): TextureSpec => ({ metres: 0.2, reliefDepth: 0.003, pixel: flowerPixel, draw: nothing, relief: nothing });

const wallPixel: Pixel = (x, y, noise, base, vars) => {
  const stone = masonry(x, y, noise, { courses: 9, across: 6, irregular: 0.55, joint: 0.055, layout: Number(vars.layout) });
  const patch = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const grain = noise.fbm(stone.x, stone.y, { across: 110, up: 110, octaves: 3 });
  const light = 0.86 + (stone.id - 0.5) * 0.2 * stone.stone + patch * 0.18 + grain * 0.12;
  const tone = (from: number, joint: number) => (from * stone.stone + joint * (1 - stone.stone)) * light;
  return [tone(base[0], 172), tone(base[1], 164), tone(base[2], 150), limit(stone.height * 0.34 + grain * 0.04 + 0.48)];
};
export const wallTexture = (layout: number): TextureSpec => ({ metres: 1.7, reliefDepth: 0.02, vars: { layout }, pixel: wallPixel, draw: nothing, relief: nothing });

const metalPixel = drawing(({ x, y, base }) => {
  const patch = noise.fbm(x, y, { across: 5, up: 5, octaves: 4 });
  const scale = noise.cells(x.plus(patch.times(30)), y, 26, 26);
  const grain = noise.fbm(x, y, { across: 120, up: 120, octaves: 3 });
  const rust = patch.minus(0.12).times(3.5).clamp();
  const light = patch.times(0.16).plus(0.88).plus(grain.times(0.28)).plus(scale.id.times(0.08));
  const tone = (from: Num, old: number) => from.plus(num(old).minus(from).times(rust).times(0.7)).times(light);
  return [tone(base[0], 122), tone(base[1], 84), tone(base[2], 56), patch.times(0.18).plus(0.5).plus(grain.times(0.2)).minus(rust.times(0.12)).clamp()];
});
export const metalTexture = (): TextureSpec => ({ metres: 0.3, reliefDepth: 0.0015, pixel: metalPixel, draw: nothing, relief: nothing });
