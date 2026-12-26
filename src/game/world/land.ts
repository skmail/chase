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

/** Rows of the land whose corners are kept, and the corners of a row near the way. A row takes the place of the one that lies KEPT metres behind it. */
const KEPT = 512;
const ACROSS = FINE * 2 + 1;
const rows = new Float64Array(KEPT).fill(Number.NaN);
const ways = new Float64Array(KEPT);
const corners = new Float64Array(KEPT * ACROSS);

/** The place of a row in the tables. */
function slotOf(row: number): number {
  const slot = ((row % KEPT) + KEPT) % KEPT;
  if (rows[slot] !== row) {
    rows[slot] = row;
    ways[slot] = wayX(row);
    corners.fill(Number.NaN, slot * ACROSS, (slot + 1) * ACROSS);
  }
  return slot;
}

/** The height of a corner. Feet, birds, dust and the camera ask for the same ones many times, so each is made only once. */
function cornerAt(slot: number, column: number): number {
  const place = slot * ACROSS + column;
  if (Number.isNaN(corners[place])) corners[place] = heightBeside(rows[slot], (column - FINE) * FINE_STEP);
  return corners[place];
}

/** Height of the land as it is drawn: straight between the corners of its grid, so that a foot stands on it and not in it. */
export function heightAt(x: number, s: number): number {
  const row = Math.floor(s);
  const t = s - row;
  const [here, there] = [slotOf(row), slotOf(row + 1)];
  const beside = x - mix(ways[here], ways[there], t);
  // Near the way the columns are even. The animals and the camera never leave this part.
  const u = clamp(beside, -FINE * FINE_STEP, FINE * FINE_STEP - 0.001) / FINE_STEP + FINE;
  const left = Math.floor(u);
  const near = mix(cornerAt(here, left), cornerAt(here, left + 1), u - left);
  const next = mix(cornerAt(there, left), cornerAt(there, left + 1), u - left);
  return mix(near, next, t);
}
