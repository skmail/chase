import type * as MATHS from "../../../maths/index.ts";

export type Flat = readonly [number, number];
export const LAYOUTS = ["straight", "curve", "T junction", "crossing", "dead end", "parking bay"] as const;

export interface Settings {
  layout: string;
  length: number;
  lanes: number;
  laneWidth: number;
  angle: number;
  radius: number;
  corner: number;
  circle: number;
  bay: number;
  gutter: number;
  kerbWidth: number;
  zebra: boolean;
  median: number;
  /** Width and kind of the side on the left (-u) and on the right (+u). */
  sides: readonly [Side, Side];
  detail: number;
}
export interface Side {
  width: number;
  paved: boolean;
}
export interface Station {
  /** Foot of the kerb, and the direction from the road into the pavement. */
  at: Flat;
  n: Flat;
  /** Outer edge of the pavement. */
  out: Flat;
  /** Metres along the strip. */
  s: number;
  /** 1 where the kerb goes down for a crossing. */
  drop: number;
  /** 0 at an open end of the piece, 1 further inside. */
  calm: number;
}
export interface Strip extends Side {
  /** Height of the grass mound behind the kerb, in the middle of an avenue. */
  mound?: number;
  stations: Station[];
  /** Turns the faces of a mirrored strip the right way. */
  turn: 1 | -1;
  caps: readonly [boolean, boolean];
  /**
   * Place in the drawing, for a point at distance `d` from the kerb. `row` is the part of the strip between two stations,
   * and `down` is how much further the drawing has run over upright faces.
   */
  uv(row: number, station: Station, d: number, down: number, point: Flat, tile: number): Flat;
  /** Stretches where things can stand, as numbers of stations. */
  runs: Flat[];
}
/** A stretch of road with lanes, seen outwards from the middle: `at(across, along)`. */
export interface Leg {
  at(across: number, along: number): Flat;
  inverse(point: Flat): Flat;
  from: number;
  to: number;
  zebra: Flat | null;
  /** Both ends are open, so both ways of the traffic come from outside. */
  whole: boolean;
}
export interface Row {
  v: number;
  left: number;
  right: number;
}
/** The sizes of a piece after all settings are made to fit each other. */
export interface Frame {
  half: number;
  reach: number;
  /** Radius of the corners, of the bend, of the turning circle and of the bend that leads into it. */
  corner: number;
  bend: number;
  circle: number;
  fillet: number;
  /** Middle of the turning circle, and how far from there the straight road starts. */
  middle: number;
  swing: number;
  isJunction: boolean;
  open: Plan["open"];
  fine: boolean;
  /** Metres between two stations, and steps in a corner. */
  pace: number;
  arc: number;
}
/** Where the lanes lie. A green strip can part the two directions, and both halves move out by its width. */
export interface Lanes {
  /** Half of the road, from kerb to kerb. */
  half: number;
  /** Half of the green strip, 0 without one, and the line in its middle. */
  green: number;
  centre: number;
  /** The line between two lanes, counted from the left. Half a lane further is the middle of the lane. */
  at(count: number): number;
}
export function lanesOf({ lanes, laneWidth, median }: Pick<Settings, "lanes" | "laneWidth" | "median">): Lanes {
  const count = Math.round(lanes);
  const green = count > 1 && median >= 0.6 ? median / 2 : 0;
  const half = (count * laneWidth) / 2 + green;
  const left = Math.floor(count / 2);
  return { half, green, centre: -half + left * laneWidth + green, at: (lane) => -half + lane * laneWidth + (lane > left ? green * 2 : 0) };
}

export interface Plan {
  half: number;
  lanes: Lanes;
  /** The kerbs and the grass of the green strip. */
  islands: Strip[];
  /** Half of the length and of the width of the piece, between its open ends. */
  reach: number;
  /** Depth of the parking bay, 0 without one. */
  bay: number;
  strips: Strip[];
  legs: Leg[];
  rows: Row[];
  columns: number[];
  /** Ends of side arms at -u and +u, and of the road at -v and +v. */
  open: { left: boolean; right: boolean; start: boolean; end: boolean };
  cross(point: Flat): number;
  calm(point: Flat): number;
  /** Only a curve moves the plan. In all other pieces u is x and v is z. */
  isBent: boolean;
  place(u: number, v: number, y: number): MATHS.Vector3;
}

export const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const rise = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Numbers from a to b with steps of at most `step`. */
export const steps = (a: number, b: number, step: number) => {
  const count = Math.max(Math.ceil(Math.abs(b - a) / step - 1e-6), 1);
  return Array.from({ length: count + 1 }, (_, i) => mix(a, b, i / count));
};
/** So many metres of a drawing that the length holds a whole number of tiles. */
export const whole = (length: number, tile: number) => (Math.max(Math.round(length / tile), 1) * tile) / length;

/** Sorts numbers and leaves out those that lie too near to another one. Both ends stay. */
export function apart(values: number[], least: number): number[] {
  const sorted = values.toSorted((a, b) => a - b);
  const kept: number[] = [];
  sorted.forEach((value, i) => {
    if (i === 0 || i === sorted.length - 1 || (value - kept.at(-1)! > least && sorted.at(-1)! - value > least)) kept.push(value);
  });
  return kept;
}

