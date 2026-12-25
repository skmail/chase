import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const soft = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

/** Birch bark: chalky white skin with short dark pores across the trunk, and a few black places where it split. */
const pixel: Pixel = (x, y, noise, base) => {
  const drift = noise.fbm(x, y, { across: 4, up: 5, octaves: 3 });
  const pore = noise.fbm(x + drift * 20, y, { across: 11, up: 72, octaves: 2 });
  const band = noise.fbm(x + 300, y + drift * 30, { across: 3, up: 26, octaves: 3 });
  const split = noise.fbm(x + 90, y + 510, { across: 5, up: 9, octaves: 4 });
  const patch = noise.fbm(x + 700, y + 20, { across: 3, up: 3, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const [line, scar] = [soft(0.24, 0.42, pore) * 0.55, soft(0.33, 0.47, split) * 0.8];
  const dark = Math.max(line, scar);
  const light = (1 + patch * 0.1 + band * 0.08 + grain * 0.05) * (1 - dark * 0.72);
  return [base[0] * light, base[1] * light * (1 - patch * 0.02), base[2] * light * (1 - patch * 0.05), 0.55 + band * 0.16 + patch * 0.1 + grain * 0.12 + scar * 0.25 - line * 0.22];
};
export const birchTexture = (metres: number): TextureSpec => ({ metres, reliefDepth: 0.004, pixel, draw: () => {}, relief: () => {}, tuning: { wear: 0.3 } });
