import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

/** Moss: small soft cushions close together, without single hard points. */
const mossPixel: Pixel = (x, y, noise, base) => {
  const drift = noise.fbm(x, y, { across: 9, up: 9, octaves: 4 });
  const cushion = noise.fbm(x + drift * 30, y + drift * 24, { across: 20, up: 20, octaves: 2 });
  const tuft = noise.fbm(x, y, { across: 58, up: 58, octaves: 3 });
  const grain = noise.fbm(x + 90, y, { across: 150, up: 150, octaves: 2 });
  const patch = noise.fbm(x + 300, y + 650, { across: 3, up: 3, octaves: 4 });
  const dome = Math.min(Math.max(0.5 + cushion * 0.8, 0), 1);
  const light = 0.93 + dome * 0.1 + tuft * 0.09 + grain * 0.05 + patch * 0.18;
  return [base[0] * light * (1 + patch * 0.14), base[1] * light, base[2] * light * (1 - patch * 0.1), 0.25 + dome * 0.4 + tuft * 0.22 + grain * 0.1];
};
/** Bracket fungus and iron: broad soft tones with a little fine structure. */
const softPixel: Pixel = (x, y, noise, base) => {
  const patch = noise.fbm(x, y, { across: 4, up: 4, octaves: 4 });
  const mid = noise.fbm(x + 320, y + 80, { across: 26, up: 26, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const light = 1 + patch * 0.15 + mid * 0.1 + grain * 0.07;
  return [base[0] * light, base[1] * light, base[2] * light, 0.5 + patch * 0.22 + mid * 0.22 + grain * 0.14];
};

export const mossTexture: TextureSpec = { metres: 0.34, reliefDepth: 0.006, pixel: mossPixel, draw: () => {}, relief: () => {}, tuning: { wear: 0.3 } };
export const softTexture: TextureSpec = { metres: 0.3, reliefDepth: 0.0015, pixel: softPixel, draw: () => {}, relief: () => {}, tuning: { wear: 0.4 } };
