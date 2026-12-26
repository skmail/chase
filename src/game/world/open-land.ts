import { canyonHeight } from './canyon.ts';
import { clamp, layers, mix, noise, smooth } from './noise.ts';
import { sharesAt, type Shares } from './worlds.ts';

/** Height of the water in every marsh, over the ground line of `climbAt`. */
export const MARSH_WATER = -0.07;
const SEED = 71;

function marshHeight(s: number, d: number): number {
  const pools = layers(s / 7.5, d / 7.5, SEED + 5, 3) * 0.34 + noise(s / 26, d / 26, SEED + 6) * 0.2;
  // The animals run through long pools, with firm ground between them.
  const ford = smooth(4.5, 1, Math.abs(noise(s / 38, 3, SEED + 7) * 2.2 - d)) * smooth(-0.25, 0.1, noise(s / 19, 9, SEED + 15)) * 0.24;
  return clamp(pools - 0.02 - ford, mix(-0.42, -0.24, smooth(7, 3.5, Math.abs(d))), 0.4) + smooth(110, 380, Math.abs(d)) * (9 + layers(s / 90, d / 90, SEED + 8, 2) * 7);
}

const shares: Shares = [0, 0, 0, 0, 0];

/** Height of the land before rivers, lakes and cliffs are cut into it. */
export function openLand(s: number, d: number): number {
  const [forest, grassland, canyon, marsh, twilight] = sharesAt(s, shares);
  const far = Math.abs(d);
  const off = smooth(3, 26, far);
  let height = 0;
  const wood = forest + twilight;
  // Small steps in the ground: they stay low on the way itself.
  const rough = layers(s / 5.5, d / 5.5, SEED, 3) * mix(0.07, 0.34, off);
  if (wood > 0) {
    const roll = noise(s / 74, 0.5, SEED + 9) * 1.3;
    height += wood * (roll + off * (2.2 + layers(s / 28, d / 28, SEED + 10, 3) * 3.2) + smooth(40, 260, far) * 16 + rough);
  }
  if (grassland > 0) {
    const roll = noise(s / 95, 0.5, SEED + 11) * 1.6;
    const hills = layers(s / 130, d / 130, SEED + 12, 4) * 0.5 + 0.35;
    height += grassland * (roll + smooth(10, 190, far) * hills * 34 + off * layers(s / 34, d / 34, SEED + 13, 2) * 1.6 + rough);
  }
  if (canyon > 0) height += canyon * (canyonHeight(s, d) + noise(s / 88, 0.5, SEED + 14) * 0.8 + rough * 0.8);
  if (marsh > 0) height += marsh * marshHeight(s, d);
  return height;
}
