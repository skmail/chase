/** The two small materials: fallen leaves and twigs, and old metal. */
import type { Pixel } from "../../../kit/draw.ts";

/** Dry plant fibre, along y. */
export const litter: Pixel = (x, y, noise, [r, g, b]) => {
  const fibre = noise.fbm(x, y, { across: 60, up: 12, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 6, up: 5, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 90, up: 90, octaves: 3 });
  const light = 1 + fibre * 0.13 + patch * 0.15 + grain * 0.08;
  return [r * light * (1 + patch * 0.04), g * light, b * light * (1 - patch * 0.04), 0.5 + fibre * 0.3 + patch * 0.18 + grain * 0.1];
};

/** Painted metal that lay outside for years: dull, with rust in soft patches. */
export const metal: Pixel = (x, y, noise, [r, g, b]) => {
  const patch = noise.fbm(x, y, { across: 6, up: 6, octaves: 5 });
  const grain = noise.fbm(x, y, { across: 70, up: 70, octaves: 4 });
  const rust = Math.min(Math.max((patch - 0.08) * 5, 0), 1);
  const light = 1 + patch * 0.1 + grain * 0.07;
  return [r * light * (1 + rust * 0.42), g * light * (1 + rust * 0.04), b * light * (1 - rust * 0.22), 0.55 + patch * 0.22 + grain * (0.1 + rust * 0.15)];
};
