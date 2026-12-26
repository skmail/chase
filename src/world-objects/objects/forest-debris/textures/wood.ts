/** Torn wood and the inner side of bark: long fibres, splits along them, and soft brown crumbs where it rots. */
import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const rise = (low: number, high: number, value: number) => {
  const t = Math.min(Math.max((value - low) / (high - low), 0), 1);
  return t * t * (3 - 2 * t);
};
const woodPixel: Pixel = (x, y, noise, [r, g, b], vars) => {
  const rot = Number(vars.rot);
  const pull = noise.fbm(x, y, { across: 5, up: 3, octaves: 3 }) * 14;
  const wide = noise.fbm(x, y, { across: 5, up: 2, octaves: 4 });
  const fibre = noise.fbm(x + pull, y, { across: 90, up: 3, octaves: 3 });
  const fine = noise.fbm(x + pull, y, { across: 150, up: 26, octaves: 2 });
  const split = rise(0.84, 0.99, noise.ridged(x + pull, y, { across: 34, up: 2, octaves: 2 }));
  let light = 1 + wide * 0.1 + fibre * 0.1 + fine * 0.035 - split * 0.07;
  let height = 0.62 + fibre * 0.22 + fine * 0.07 - split * 0.11 + wide * 0.06;
  if (rot > 0.05) {
    // Brown rot breaks wood into small blocks, along and across the fibres.
    const bent = noise.fbm(x + 31, y + 5, { across: 22, up: 22, octaves: 2 }) * 9;
    const along = rise(0.8, 0.97, noise.ridged(x + pull + bent, y, { across: 11, up: 4, octaves: 1 }));
    const across = rise(0.82, 0.97, noise.ridged(x + 200, y + bent * 1.5, { across: 6, up: 13, octaves: 1 }));
    const soft = rise(0.5 - rot * 0.6, 0.85 - rot * 0.5, noise.fbm(x + 77, y + 400, { across: 5, up: 4, octaves: 4 }) * 0.5 + 0.5);
    const gap = Math.max(along, across * 0.85) * soft;
    light *= 1 - gap * 0.2 - soft * 0.14;
    height -= gap * 0.2;
  }
  return [r * light, g * light * (1 - wide * 0.012), b * light * (1 - wide * 0.04), height];
};
const none = () => {};
export const woodTexture = (rot: number, size: number): TextureSpec => ({
  metres: 0.16 * size, reliefDepth: 0.0022 * size, pixel: woodPixel, draw: none, relief: none, tuning: { wear: 0.4 }, vars: { rot: Math.round(rot * 10) / 10 },
});
