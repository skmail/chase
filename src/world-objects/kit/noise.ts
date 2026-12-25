/** Noise that repeats exactly once per tile. Coordinates are drawing units, so it has no resolution. */
import { UNITS } from "./draw.ts";

export interface NoiseShape {
  /** Features across the tile and up the tile, as whole numbers. 4 by 40 gives long thin grain. */
  across: number;
  up: number;
  octaves: number;
}

export interface CellPoint {
  /** 0 at the border between two cells, rising towards the middle. Low values are cracks. */
  edge: number;
  /** A fixed random number per cell, 0 to 1. */
  id: number;
}

export interface Noise {
  /** How many pixels the picture has on each side, so a costly drawing works out no more points than it shows. */
  readonly pixels: number;
  /** Cloudy variation, about -1 to 1. */
  fbm(x: number, y: number, shape: NoiseShape): number;
  /** Sharp crests with wide valleys, 0 to 1: furrows, veins, cracked mud. */
  ridged(x: number, y: number, shape: NoiseShape): number;
  /** Irregular plates: bark, scales, stones, dried clay. */
  cells(x: number, y: number, across: number, up: number): CellPoint;
}

/** Above this many grid points a table costs more memory than it saves time. */
const LARGEST_TABLE = 1 << 20;
/** One square of the grid: the slopes at its four corners, and what its left and right side add at the height `y`: `a * dx + b`. */
interface Square {
  cx: number;
  cy: number;
  y: number;
  /** Cosine and sine of the corners: left low, left high, right low, right high. */
  c00: number;
  s00: number;
  c01: number;
  s01: number;
  c10: number;
  s10: number;
  c11: number;
  s11: number;
  a0: number;
  b0: number;
  a1: number;
  b1: number;
}
/** One layer of a noise. */
interface Grid {
  px: number;
  py: number;
  seed: number;
  /** Cosine and sine of each grid point, NaN where nothing was asked yet. Without room for all of them it holds only the last one. */
  slopes: Float64Array;
  isWhole: boolean;
  /** The next pixel is nearly always in the same square. Two of them, because a drawing often reads the same noise at two places. */
  last: Square;
  other: Square;
}
/** All layers of one kind of noise, worked out once, because a drawing asks for the same few kinds at every point. */
interface Plan {
  across: number;
  up: number;
  octaves: number;
  layers: { grid: Grid; weight: number }[];
  total: number;
}
interface CellGrid {
  across: number;
  up: number;
  seed: number;
  cx: number;
  cy: number;
  /** x, y and number of the nine points around the last square. */
  around: Float64Array;
}
/** Places for kinds of noise, a power of two, and so many of them are tried for one kind. Beyond that a kind is worked out again. */
const PLACES = 256;
const TRIES = 8;
/** The number of a square that is not there. A whole number, because the engine keeps those without a box. */
const NOWHERE = 0x3fffffff;
const TURN = Math.PI * 2;

const newSquare = (): Square => ({ cx: NOWHERE, cy: NOWHERE, y: NaN, c00: 0, s00: 0, c01: 0, s01: 0, c10: 0, s10: 0, c11: 0, s11: 0, a0: 0, b0: 0, a1: 0, b1: 0 });

function newGrid(px: number, py: number, seed: number): Grid {
  const isWhole = Number.isInteger(px) && Number.isInteger(py) && px * py <= LARGEST_TABLE;
  return { px, py, seed, slopes: new Float64Array(isWhole ? px * py * 2 : 2).fill(NaN), isWhole, last: newSquare(), other: newSquare() };
}

function randomAt(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
function wrap(value: number, period: number): number {
  return value >= 0 && value < period ? value : ((value % period) + period) % period;
}
/** Another height in the same square, as in a drawing that bends its lines: only two sums, and no slopes are read. */
function moveTo(square: Square, y: number): void {
  const dy = y - square.cy;
  const v = fade(dy);
  square.a0 = square.c00 * (1 - v) + square.c01 * v;
  square.b0 = square.s00 * dy * (1 - v) + square.s01 * (dy - 1) * v;
  square.a1 = square.c10 * (1 - v) + square.c11 * v;
  square.b1 = square.s10 * dy * (1 - v) + square.s11 * (dy - 1) * v;
  square.y = y;
}

/** Noise whose finest features are at least this many per tile is grain. */
const GRAIN = 200;

/** Where the slope of a grid point is in `slopes`. A picture asks for the same points millions of times, so each one is worked out once. */
function slopeAt({ px, slopes, isWhole, seed }: Grid, cx: number, cy: number): number {
  const at = isWhole ? (cy * px + cx) * 2 : 0;
  if (!isWhole || Number.isNaN(slopes[at]!)) {
    const angle = randomAt(cx, cy, seed) * TURN;
    slopes[at] = Math.cos(angle);
    slopes[at + 1] = Math.sin(angle);
  }
  return at;
}
function enterSquare(grid: Grid, square: Square, before: Square, cx: number, cy: number): void {
  const { slopes } = grid;
  const x1 = wrap(cx + 1, grid.px);
  const y0 = wrap(cy, grid.py);
  const y1 = wrap(cy + 1, grid.py);
  // Along a row the square before it is the left neighbour, which has two of the four corners.
  if (before.cx === cx - 1 && before.cy === cy) {
    square.c00 = before.c10;
    square.s00 = before.s10;
    square.c01 = before.c11;
    square.s01 = before.s11;
  } else {
    const x0 = wrap(cx, grid.px);
    const low = slopeAt(grid, x0, y0);
    square.c00 = slopes[low]!;
    square.s00 = slopes[low + 1]!;
    const high = slopeAt(grid, x0, y1);
    square.c01 = slopes[high]!;
    square.s01 = slopes[high + 1]!;
  }
  const low = slopeAt(grid, x1, y0);
  square.c10 = slopes[low]!;
  square.s10 = slopes[low + 1]!;
  const high = slopeAt(grid, x1, y1);
  square.c11 = slopes[high]!;
  square.s11 = slopes[high + 1]!;
  square.cx = cx;
  square.cy = cy;
  square.y = NaN;
}
/** The height of one layer of noise at a place in its grid. */
function gradient(x: number, y: number, grid: Grid): number {
  const cx = Math.floor(x) | 0;
  const cy = Math.floor(y) | 0;
  let square = grid.last;
  if (cx !== square.cx || cy !== square.cy) {
    const before = square;
    square = grid.other;
    grid.other = before;
    grid.last = square;
    if (cx !== square.cx || cy !== square.cy) enterSquare(grid, square, before, cx, cy);
  }
  if (y !== square.y) moveTo(square, y);
  const dx = x - cx;
  const u = fade(dx);
  return ((square.a0 * dx + square.b0) * (1 - u) + (square.a1 * (dx - 1) + square.b1) * u) * 1.5;
}

function enterCells(grid: CellGrid, cx: number, cy: number): void {
  const { across, up, seed, around } = grid;
  // One step to the right keeps six of the nine points.
  const isNext = cx === grid.cx + 1 && cy === grid.cy;
  for (let row = 0; row < 3; row++) {
    const y = cy + row - 1;
    const wy = wrap(y, up);
    const from = row * 9;
    if (isNext) for (let at = from; at < from + 6; at++) around[at] = around[at + 3]!;
    for (let column = isNext ? 2 : 0; column < 3; column++) {
      const x = cx + column - 1;
      const wx = wrap(x, across);
      const at = from + column * 3;
      around[at] = x + randomAt(wx, wy, seed ^ 101);
      around[at + 1] = y + randomAt(wx, wy, seed ^ 202);
      around[at + 2] = randomAt(wx, wy, seed ^ 303);
    }
  }
  grid.cx = cx;
  grid.cy = cy;
}

/** A class, so all pictures share one set of functions. With new functions for each picture the engine makes them fast again and again. */
class TileNoise implements Noise {
  readonly pixels: number;
  private readonly seed: number;
  private readonly plans = Array.from<Plan | undefined>({ length: PLACES });
  private readonly cellPlaces = Array.from<CellGrid | undefined>({ length: PLACES });
  /** Kinds with the same first grid share all their grids. */
  private readonly grids = new Map<number, Grid[]>();

  constructor(seed: number, pixels: number) {
    this.seed = seed;
    this.pixels = pixels;
  }

  fbm(x: number, y: number, { across, up, octaves }: NoiseShape): number {
    const { layers, total } = this.planOf(across, up, octaves);
    let sum = 0;
    for (let i = 0; i < layers.length; i++) {
      const { grid, weight } = layers[i]!;
      sum += gradient((x / UNITS) * grid.px, (y / UNITS) * grid.py, grid) * weight;
    }
    return sum / total;
  }

  ridged(x: number, y: number, { across, up, octaves }: NoiseShape): number {
    const { layers, total } = this.planOf(across, up, octaves);
    let sum = 0;
    for (let i = 0; i < layers.length; i++) {
      const { grid, weight } = layers[i]!;
      sum += (1 - Math.min(Math.abs(gradient((x / UNITS) * grid.px, (y / UNITS) * grid.py, grid)) * 1.6, 1)) * weight;
    }
    return sum / total;
  }

  cells(x: number, y: number, across: number, up: number): CellPoint {
    const grid = this.cellsOf(across, up);
    const gx = (x / UNITS) * across;
    const gy = (y / UNITS) * up;
    const cx = Math.floor(gx) | 0;
    const cy = Math.floor(gy) | 0;
    if (cx !== grid.cx || cy !== grid.cy) enterCells(grid, cx, cy);
    const { around } = grid;
    // Squared until the end: the order is the same and only two roots are needed. Without branches, because nobody can guess them.
    let first = Infinity;
    let second = Infinity;
    let nearest = 0;
    for (let at = 0; at < 27; at += 3) {
      const dx = around[at]! - gx;
      const dy = around[at + 1]! - gy;
      const distance = dx * dx + dy * dy;
      const isNearest = distance < first;
      second = Math.min(second, isNearest ? first : distance);
      nearest = isNearest ? at : nearest;
      first = Math.min(first, distance);
    }
    return { edge: Math.sqrt(second) - Math.sqrt(first), id: around[nearest + 2]! };
  }

  private planOf(across: number, up: number, octaves: number): Plan {
    const first = across * 31 + up * 7 + octaves;
    for (let i = 0; i < TRIES; i++) {
      const plan = this.plans[(first + i) & (PLACES - 1)];
      if (plan === undefined) return (this.plans[(first + i) & (PLACES - 1)] = this.newPlan(across, up, octaves));
      if (plan.across === across && plan.up === up && plan.octaves === octaves) return plan;
    }
    return (this.plans[first & (PLACES - 1)] = this.newPlan(across, up, octaves));
  }

  private cellsOf(across: number, up: number): CellGrid {
    const first = across * 31 + up * 7;
    const newCells = () => ({ across, up, seed: this.seed, cx: NOWHERE, cy: NOWHERE, around: new Float64Array(27) });
    for (let i = 0; i < TRIES; i++) {
      const grid = this.cellPlaces[(first + i) & (PLACES - 1)];
      if (grid === undefined) return (this.cellPlaces[(first + i) & (PLACES - 1)] = newCells());
      if (grid.across === across && grid.up === up) return grid;
    }
    return (this.cellPlaces[first & (PLACES - 1)] = newCells());
  }

  private newPlan(across: number, up: number, octaves: number): Plan {
    const key = across * 65536 + up;
    let grids = this.grids.get(key);
    if (!grids) this.grids.set(key, (grids = []));
    const layers: Plan["layers"] = [];
    let weight = 1;
    let total = 0;
    const { pixels } = this;
    const finest = Math.max(across, up);
    const limit = pixels > UNITS && finest * 2 ** (octaves - 1) >= GRAIN ? pixels / 2 : 0;
    for (let i = 0; i < octaves || finest * 2 ** i <= limit; i++) {
      // A layer that is too fine still counts in the total, so the picture has the same contrast at every size.
      const isTooFine = i > 0 && Math.min(across, up) * 2 ** i > pixels;
      if (!isTooFine) layers.push({ grid: (grids[i] ??= newGrid(across * 2 ** i, up * 2 ** i, this.seed ^ i)), weight });
      // Added grain is not in the total, so the rest of the picture keeps its contrast.
      if (isTooFine || i < octaves) total += weight;
      weight *= 0.5;
    }
    return { across, up, octaves, layers, total };
  }
}

/** `pixels` is the width of the picture. Noise finer than that would only flicker. Grain goes on as far as a larger picture can show it. */
export const createNoise = (seed: number, pixels: number = UNITS): Noise => new TileNoise(seed, pixels);
