import type { Noise } from "./noise.ts";
import type { Rng } from "./rng.ts";

/** Drawings use a square of this many units, whatever the pixel resolution is. */
export const UNITS = 1024;

export type TextureVars = Record<string, number | string>;
/** Reads only its arguments: a value it needs from the generator goes through `vars`. */
export type Draw = (ctx: OffscreenCanvasRenderingContext2D, rng: Rng, vars: TextureVars) => void;

/**
 * The fine structure of a surface, worked out for every point: red, green, blue (0 to 255) and height (0 to 1).
 * `base` is the surface colour. The kit darkens the gaps, so do not paint shadows here.
 */
export type Pixel = (
  x: number,
  y: number,
  noise: Noise,
  base: readonly [number, number, number],
  vars: TextureVars
) => [number, number, number, number];
