/** Moss and earth at the foot, and the worked parts that some worlds add. */
import type { Draw, Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const nothing: Draw = () => undefined;

const moss: Pixel = (x, y, noise, [r, g, b]) => {
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const tuft = noise.fbm(x, y, { across: 26, up: 26, octaves: 3 });
  const leaf = noise.fbm(x, y, { across: 90, up: 90, octaves: 3 });
  const tone = 0.9 + cloud * 0.1 + tuft * 0.09 + leaf * 0.06;
  return [r * (tone + cloud * 0.05), g * tone, b * (tone - cloud * 0.05), 0.5 + tuft * 0.3 + leaf * 0.22];
};

const trim: Pixel = (x, y, noise, [r, g, b]) => {
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const worn = noise.fbm(x, y, { across: 20, up: 20, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 70, up: 70, octaves: 3 });
  const tone = 0.93 + cloud * 0.07 + worn * 0.035 + grain * 0.022;
  return [r * tone, g * (tone - worn * 0.02), b * (tone - worn * 0.03), 0.6 + worn * 0.12 + grain * 0.1];
};

export const mossTexture = (metres: number): TextureSpec => ({ metres, pixel: moss, draw: nothing, relief: nothing, reliefDepth: metres * 0.012 });
export const trimTexture = (metres: number): TextureSpec => ({ metres, pixel: trim, draw: nothing, relief: nothing, reliefDepth: metres * 0.003 });
