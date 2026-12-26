import { climbAt } from './climb.ts';
import { shapeLand, waterBeside } from './forms.ts';
import { clamp, mix } from './noise.ts';
import { openLand } from './open-land.ts';
import { wayX } from './way.ts';

export { waySlope, wayX } from './way.ts';

/**
 * The land as pure functions. `s` is the way in metres, forward is -z, so z = -s. `d` is the distance to the middle of the way, along x.
 * x stays small for ever, only s grows, and every place in the noise is a whole number with a rest.
 */

/** Metres of the way in one piece of land, with a row of corners for each metre. */
export const CHUNK = 48;

/** Height of the land at a distance from the way. */
export const heightBeside = (s: number, d: number): number => shapeLand(s, d, openLand(s, d) + climbAt(s));

/** Height of the water at a place. Where it lies under the ground there is none: a foot is wet when it is lower than this. */
export const waterAt = (x: number, s: number): number => waterBeside(s, x - wayX(s));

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
