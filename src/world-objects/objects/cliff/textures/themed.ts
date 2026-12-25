import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const nothing = () => {};

/** Iron that has hung outside for years. */
const rusty: Pixel = (x, y, noise, [r, g, b]) => {
  const wide = noise.fbm(x, y, { across: 6, up: 6, octaves: 4 });
  const fine = noise.fbm(x, y, { across: 120, up: 120, octaves: 2 });
  const rust = Math.max(wide, 0) * 0.5;
  const light = 1 + wide * 0.1 + fine * 0.08;
  return [r * light * (1 + rust * 0.7), g * light * (1 + rust * 0.1), b * light * (1 - rust * 0.4), 0.5 + wide * 0.16 + fine * 0.16];
};
export const ironTexture: TextureSpec = { metres: 0.6, reliefDepth: 0.0015, pixel: rusty, draw: nothing, relief: nothing };

/** Wood without bark, split along its grain. */
const grey: Pixel = (x, y, noise, [r, g, b]) => {
  const sway = noise.fbm(x, y, { across: 4, up: 3, octaves: 2 }) * 16;
  const grain = noise.fbm(x + sway, y, { across: 64, up: 5, octaves: 3 });
  const split = Math.max(noise.ridged(x + sway, y, { across: 16, up: 2, octaves: 2 }) - 0.85, 0) * 5;
  const light = 1 + grain * 0.18 - split * 0.35;
  return [r * light, g * light, b * light, 0.6 + grain * 0.2 - split * 0.4];
};
export const rootTexture: TextureSpec = { metres: 0.6, reliefDepth: 0.004, pixel: grey, draw: nothing, relief: nothing };
