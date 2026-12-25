import { clamp, layers, mix, noise, smooth } from './noise.ts';
import { sharesAt, type Shares } from './worlds.ts';

/**
 * The land as pure functions. `s` is the way in metres, forward is -z, so z = -s. `d` is the distance to the middle of the way, along x.
 * x stays small for ever, only s grows, and every place in the noise is a whole number with a rest.
 */

/** Height of the water in every marsh. */
export const WATER = -0.07;
const SEED = 71;

/** The middle of the way. */
export const wayX = (s: number): number => 24 * Math.sin(s / 83) + 9 * Math.sin(s / 41 + 1.3) + 2.5 * Math.sin(s / 17.7 + 4);
/** Metres to the side for each metre forward. */
export const waySlope = (s: number): number => (24 / 83) * Math.cos(s / 83) + (9 / 41) * Math.cos(s / 41 + 1.3) + (2.5 / 17.7) * Math.cos(s / 17.7 + 4);

/** Rock that rises in steps: a wall with ledges, and flat land on top. */
function canyonHeight(s: number, d: number): number {
  const side = d < 0 ? 5 : 0;
  const foot = 15 + noise(s / 31, side, SEED + 1) * 5 + noise(s / 9, side, SEED + 2) * 1.6;
  const far = Math.abs(d) - foot;
  const rise = smooth(0, 7, far) * 15 + smooth(9, 13, far) * 11 + smooth(17, 24, far) * 14;
  const top = smooth(24, 40, far) * layers(s / 60, d / 60, SEED + 3, 3) * 9;
  return rise * (1 + noise(s / 47, side, SEED + 4) * 0.28) + top;
}

function marshHeight(s: number, d: number): number {
  const pools = layers(s / 7.5, d / 7.5, SEED + 5, 3) * 0.34 + noise(s / 26, d / 26, SEED + 6) * 0.2;
  const dry = smooth(1.5, 0, Math.abs(noise(s / 38, 3, SEED + 7) * 2.2 - d)) * 0.1;
  return clamp(pools - 0.02 + dry, -0.42, 0.4) + smooth(110, 380, Math.abs(d)) * (9 + layers(s / 90, d / 90, SEED + 8, 2) * 7);
}

/** Metres of the way in one piece of land, with a row of corners for each metre. */
export const CHUNK = 48;

const shares: Shares = [0, 0, 0, 0, 0];

/** Height of the land at a distance from the way. */
export function heightBeside(s: number, d: number): number {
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
    const roll = noise(s / 95, 0.5, SEED + 11) * 3.2;
    const hills = layers(s / 130, d / 130, SEED + 12, 4) * 0.5 + 0.35;
    height += grassland * (roll + smooth(10, 190, far) * hills * 34 + off * layers(s / 34, d / 34, SEED + 13, 2) * 1.6 + rough);
  }
  if (canyon > 0) height += canyon * (canyonHeight(s, d) + noise(s / 88, 0.5, SEED + 14) * 1.6 + rough * 0.8);
  if (marsh > 0) height += marsh * marshHeight(s, d);
  return height;
}

/** Height of the land as it is drawn: straight between the corners of its grid, so that a foot stands on it and not in it. */
export function heightAt(x: number, s: number): number {
  const row = Math.floor(s);
  const t = s - row;
  const beside = x - mix(wayX(row), wayX(row + 1), t);
  // Near the way the columns are even. The animals and the camera never leave this part.
  const u = clamp(beside, -FINE * FINE_STEP, FINE * FINE_STEP - 0.001) / FINE_STEP;
  const left = Math.floor(u);
  const [a, b] = [left * FINE_STEP, (left + 1) * FINE_STEP];
  const near = mix(heightBeside(row, a), heightBeside(row, b), u - left);
  const next = mix(heightBeside(row + 1, a), heightBeside(row + 1, b), u - left);
  return mix(near, next, t);
}

/**
 * The columns of the land lie close together near the way and far apart beside it. `column` goes from 0 to COLUMNS, the way is in the middle.
 * The shaders have the same two functions, see land-grid.wgsl.ts.
 */
export const COLUMNS = 256;
export const FINE = 64;
export const FINE_STEP = 0.5;
export const GROWTH = 0.06;
export function distanceOf(column: number): number {
  const u = column - COLUMNS / 2;
  const far = Math.abs(u);
  const d = far <= FINE ? far * FINE_STEP : FINE * FINE_STEP + (Math.exp((far - FINE) * GROWTH) - 1) * (FINE_STEP / GROWTH);
  return Math.sign(u) * d;
}
