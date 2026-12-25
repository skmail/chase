/** Sheets of bare material that repeat: the fine grain of every piece, seen from close by, and soft clouds for large tones. */
import { UNITS } from "../draw.ts";
import { createNoise, type Noise } from "../noise.ts";
import { encode, type Baked } from "./bodies.ts";
import type { Grain } from "./spec.ts";

interface Sheet {
  /** Metres of one repeat along and up. Each piece shows another part of it. */
  metres: readonly [number, number];
  /** Depth of the relief in metres. */
  deep: number;
  /** Height 0 to 1, and tone around 0. */
  point: (x: number, y: number, noise: Noise) => readonly [number, number];
}

export const SHEETS: Record<Grain, Sheet> = {
  rock: {
    metres: [0.5, 0.5], deep: 0.0035,
    point(x, y, noise) {
      const rough = noise.fbm(x, y, { across: 12, up: 12, octaves: 6 });
      const pits = noise.fbm(x, y, { across: 60, up: 60, octaves: 3 });
      return [0.5 + rough * 0.4 + Math.min(pits + 0.2, 0) * 0.5, rough * 0.16 + pits * 0.05];
    },
  },
  clay: {
    metres: [0.4, 0.4], deep: 0.0016,
    point(x, y, noise) {
      const sand = noise.fbm(x, y, { across: 90, up: 90, octaves: 3 });
      const drag = noise.fbm(x, y, { across: 8, up: 40, octaves: 3 });
      return [0.5 + sand * 0.3 + drag * 0.25, sand * 0.07 + drag * 0.08];
    },
  },
  wood: {
    metres: [1.6, 0.4], deep: 0.0016,
    point(x, y, noise) {
      const push = noise.fbm(x, y, { across: 3, up: 3, octaves: 2 }) * 30;
      const grain = noise.fbm(x, y + push, { across: 6, up: 72, octaves: 4 });
      const furrow = noise.ridged(x, y + push, { across: 5, up: 34, octaves: 2 });
      return [0.6 + grain * 0.35 - furrow ** 3 * 0.3, grain * 0.15 - furrow ** 3 * 0.1];
    },
  },
  plaster: {
    metres: [1.3, 1.3], deep: 0.004,
    point(x, y, noise) {
      const trowel = noise.fbm(x, y, { across: 7, up: 9, octaves: 3 });
      const sand = noise.fbm(x, y, { across: 110, up: 110, octaves: 2 });
      return [0.5 + trowel * 0.5 + sand * 0.09, trowel * 0.05 + sand * 0.05];
    },
  },
  straw: {
    metres: [0.35, 1.2], deep: 0.004,
    point(x, y, noise) {
      const bent = x + noise.fbm(x, y, { across: 4, up: 3, octaves: 2 }) * 34;
      const stalks = noise.fbm(bent, y, { across: 66, up: 5, octaves: 3 });
      return [0.5 + stalks * 0.4, stalks * 0.09];
    },
  },
};
export const GRAINS = Object.keys(SHEETS) as Grain[];
/** The layer behind the grains: four different clouds in the four numbers, 128 in the middle. */
export const CLOUDS = GRAINS.length;

export function bakeSheets(size: number): Baked {
  const data = new Uint8Array(size * size * 4 * (GRAINS.length + 1));
  const [heights, tones] = [new Float32Array(size * size), new Float32Array(size * size)];
  const each = (layer: number, use: (x: number, y: number, i: number, noise: Noise) => void) => {
    const noise = createNoise(layer + 11, size);
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) use(((x + 0.5) / size) * UNITS, ((y + 0.5) / size) * UNITS, i, noise);
  };
  GRAINS.forEach((grain, layer) => {
    const { metres, deep, point } = SHEETS[grain];
    each(layer, (x, y, i, noise) => ([heights[i], tones[i]] = point(x, y, noise) as [number, number]));
    encode(data.subarray(layer * size * size * 4), heights, tones, { width: size, height: size }, { x: metres[0] / size, y: metres[1] / size, deep }, true);
  });
  const clouds = data.subarray(CLOUDS * size * size * 4);
  each(CLOUDS, (x, y, i, noise) => {
    for (let k = 0; k < 4; k++) clouds[i * 4 + k] = 128 + noise.fbm(x + k * 251, y + k * 397, { across: 4 + k, up: 5 + k, octaves: 5 }) * 150;
  });
  return { data, width: size, height: size, layers: CLOUDS + 1 };
}
