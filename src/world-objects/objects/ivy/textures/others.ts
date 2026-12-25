import type { Pixel } from "../../../kit/draw.ts";
import { masonry } from "../../../kit/masonry.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const nothing = () => {};
const limit = (value: number) => Math.min(Math.max(value, 0), 1);

/** Old climbers have stringy bark that comes off in long strips. */
const barkPixel: Pixel = (x, y, noise, base) => {
  const bend = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const strips = noise.ridged(x + bend * 60, y, { across: 14, up: 2, octaves: 4 });
  const fibre = noise.fbm(x + bend * 60, y, { across: 70, up: 4, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 120, up: 90, octaves: 3 });
  const patch = noise.fbm(x + 400, y, { across: 4, up: 3, octaves: 4 });
  const light = 0.62 + strips * 0.5 + fibre * 0.26 + grain * 0.22 + patch * 0.2;
  const grey = limit(patch * 1.4 + 0.2) * 0.35;
  const tone = (from: number, pale: number) => (from + (pale - from) * grey) * light;
  return [tone(base[0], 142), tone(base[1], 134), tone(base[2], 120), limit(0.18 + strips * 0.55 + fibre * 0.24 + grain * 0.12)];
};
export const barkTexture = (): TextureSpec => ({ metres: 0.32, reliefDepth: 0.006, pixel: barkPixel, draw: nothing, relief: nothing });

/** Petals: fine veins and soft folds, paler where they are thin. */
const flowerPixel: Pixel = (x, y, noise, base) => {
  const bend = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const { edge, id } = noise.cells(x + bend * 26, y + bend * 26, 15, 13);
  const fold = Math.min(edge * 1.5, 1);
  const vein = noise.fbm(x + bend * 40, y, { across: 60, up: 9, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 120, up: 120, octaves: 3 });
  const light = 0.88 + fold * 0.12 + (id - 0.5) * 0.16 + vein * 0.12 + grain * 0.2;
  const pale = limit(id * 0.5 + bend * 0.6) * 0.32;
  const tone = (from: number) => (from + (246 - from) * pale) * light;
  return [tone(base[0]), tone(base[1]), tone(base[2]), limit(0.38 + fold * 0.24 + id * 0.1 + vein * 0.1 + grain * 0.1)];
};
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

const metalPixel: Pixel = (x, y, noise, base) => {
  const patch = noise.fbm(x, y, { across: 5, up: 5, octaves: 4 });
  const scale = noise.cells(x + patch * 30, y, 26, 26);
  const grain = noise.fbm(x, y, { across: 120, up: 120, octaves: 3 });
  const rust = limit((patch - 0.12) * 3.5);
  const light = 0.88 + patch * 0.16 + grain * 0.28 + scale.id * 0.08;
  const tone = (from: number, old: number) => (from + (old - from) * rust * 0.7) * light;
  return [tone(base[0], 122), tone(base[1], 84), tone(base[2], 56), limit(0.5 + patch * 0.18 + grain * 0.2 - rust * 0.12)];
};
export const metalTexture = (): TextureSpec => ({ metres: 0.3, reliefDepth: 0.0015, pixel: metalPixel, draw: nothing, relief: nothing });
