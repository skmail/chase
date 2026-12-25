import type { Noise } from "../../../kit/noise.ts";

const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);

/**
 * Broken faces: sheets that came off one after the other. Each lies flat, and drops to the next one at a sharp lip.
 * Returns the height, about -1 to 1, and how close the foot of a lip is.
 */
export function sheets(noise: Noise, x: number, y: number, [across, up, steps]: readonly [number, number, number]): [number, number] {
  const way = noise.fbm(x, y, { across, up, octaves: 3 }) * steps;
  const level = Math.floor(way);
  const past = way - level;
  const own = (((level * 0.618) % 1) + 1) % 1;
  // Not every lip is sharp: some fade out.
  const sharp = 0.05 + 0.4 * own;
  return [(level + clamp(past / sharp) * 0.8 + past * 0.2) / steps * 1.6, clamp(1 - Math.abs(past - 0.02) * 14) * (1 - own)];
}
