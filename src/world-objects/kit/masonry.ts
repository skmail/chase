/**
 * Laid stones for a texture that repeats: field stones, rough blocks or cut blocks. The stones are laid and shaped as
 * real bodies once per texture, with straight broken edges, facets and their own depth. A pixel then looks up what it sees.
 */
import { UNITS } from "./draw.ts";
import type { Noise } from "./noise.ts";
import { createRng, type Rng } from "./rng.ts";

export interface Masonry {
  /** Rows of stones in one tile. */
  courses: number;
  /** Stones side by side in one tile, on average. */
  across: number;
  /** 0 is a wall of cut blocks, 1 a wall of field stones. */
  irregular: number;
  /** Width of the joints as a part of the height of a row. */
  joint: number;
  /** Every number is another way to lay the stones. Each one is a texture of its own, so share a few between objects. */
  layout: number;
}
export interface MasonryPoint {
  /** From the back of the joints, 0, to the stone that stands out most, 1. */
  height: number;
  /** 1 on the face of a stone, falling to 0 at its rim and between the stones. */
  stone: number;
  /** A fixed random number for each stone, 0 to 1. */
  id: number;
  /** A place on the rock this stone was cut from, in drawing units, so no two stones show the same grain. */
  x: number;
  y: number;
}

type Point = readonly [number, number];
/** Left and right end of the lower side, then right and left end of the upper side. Lengths are in rows. */
type Quad = readonly [Point, Point, Point, Point];
interface Edge {
  nx: number;
  ny: number;
  /** Distance of the edge from the origin along its normal, which points into the stone. */
  at: number;
  /** How far inside the edge the stone reaches its full height. */
  round: number;
}
interface Stone {
  quad: Quad;
  id: number;
  edges: Edge[];
  /** Broken planes of the face: height in the middle and the slope in both directions. */
  facets: readonly (readonly [number, number, number])[];
  middle: Point;
  turn: number;
  from: Point;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function edgeOf(a: Point, b: Point, inset: number, round: number): Edge {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [nx, ny] = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  return { nx, ny, at: a[0] * nx + a[1] * ny + inset, round };
}

export function shapeStone(quad: Quad, { irregular, joint }: Masonry, proud: number, rng: Rng): Stone {
  const tall = (quad[2][1] + quad[3][1] - quad[0][1] - quad[1][1]) / 2;
  const wide = (quad[1][0] + quad[2][0] - quad[0][0] - quad[3][0]) / 2;
  const small = Math.min(tall, wide);
  const round = () => small * mix(0.07, rng.range(0.1, 0.42), irregular);
  const edges = quad.map((corner, i) => edgeOf(corner, quad[(i + 1) % 4]!, joint / 2 + rng.range(0, 0.035) * irregular, round()));
  // Broken corners: some are hardly touched, others are lost.
  quad.forEach((corner, i) => {
    const [before, after] = [quad[(i + 3) % 4]!, quad[(i + 1) % 4]!];
    const cut = small * rng.range(0, 1) ** 1.6 * 0.75 * irregular;
    if (cut < 0.04) return;
    const towards = (other: Point, by: number): Point => {
      const length = Math.hypot(other[0] - corner[0], other[1] - corner[1]) || 1;
      return [corner[0] + ((other[0] - corner[0]) / length) * by, corner[1] + ((other[1] - corner[1]) / length) * by];
    };
    edges.push(edgeOf(towards(before, cut * rng.range(0.6, 1.5)), towards(after, cut * rng.range(0.6, 1.5)), 0, round()));
  });
  const high = mix(0.72, rng.range(0.5, 0.82), irregular) + proud;
  const facets = Array.from({ length: 3 }, (_, i) => {
    const slope = (i === 0 ? 0.12 : 0.55) * mix(0.15, 1, irregular);
    return [high + (i === 0 ? 0 : rng.range(0.02, 0.16)), rng.range(-slope, slope), rng.range(-slope, slope)] as const;
  });
  const middle: Point = [(quad[0][0] + quad[1][0] + quad[2][0] + quad[3][0]) / 4, (quad[0][1] + quad[1][1] + quad[2][1] + quad[3][1]) / 4];
  return { quad, id: rng.range(0, 1), edges, facets, middle, turn: rng.range(-0.22, 0.22) * irregular, from: [rng.range(0, UNITS), rng.range(0, UNITS)] };
}

/** Lengths that add up to `total`, uneven by `irregular`. */
function shares(count: number, total: number, uneven: number, rng: Rng): number[] {
  const weights = Array.from({ length: count }, () => mix(1, rng.range(0.5, 1.6), uneven));
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((weight) => (weight / sum) * total);
}

function layStones(spec: Masonry, rng: Rng): Stone[] {
  const { courses, across, irregular } = spec;
  const rows = shares(courses, courses, irregular * 0.75, rng.fork("rows"));
  const starts = rows.map((_, k) => rows.slice(0, k).reduce((a, b) => a + b, 0));
  // Each line between two rows has its own corners and runs straight from one to the next.
  const knots = across * 2;
  const bends = rows.map((_, k) => {
    const own = rng.fork(`line ${k}`);
    const room = Math.min(rows[k]!, rows[(k + courses - 1) % courses]!) * 0.24 * irregular;
    return Array.from({ length: knots }, () => own.range(-room, room));
  });
  const lineAt = (k: number, x: number) => {
    const line = bends[k % courses]!;
    const place = (((x / courses) % 1) + 1) * knots;
    const n = Math.floor(place);
    return (k === courses ? courses : starts[k]!) + mix(line[n % knots]!, line[(n + 1) % knots]!, place - n);
  };
  const corner = (line: number, at: number): Point => [at, lineAt(line, at)];
  const stones: Stone[] = [];
  for (let k = 0; k < courses; k++) {
    const own = rng.fork(`row ${k}`);
    const tall = rows[k]!;
    const widths = shares(across, courses, irregular, own);
    let x = (k % 2) * (courses / across) * 0.5 + own.range(0, courses / across) * irregular;
    const lean = () => own.range(-0.2, 0.2) * tall * irregular;
    const first = lean();
    let left = first;
    widths.forEach((wide, n) => {
      const right = n === across - 1 ? first : lean();
      const [a, b] = [x, x + wide];
      const quad: Quad = [corner(k, a - left), corner(k, b - right), corner(k + 1, b + right), corner(k + 1, a + left)];
      place(stones, spec, quad, own.fork(`stone ${n}`));
      x = b;
      left = right;
    });
  }
  return stones;
}

const along = (a: Point, b: Point, t: number): Point => [mix(a[0], b[0], t), mix(a[1], b[1], t)];

/** Puts one stone in a place, or two thin ones, or a large one with two small ones beside it. */
function place(stones: Stone[], spec: Masonry, quad: Quad, rng: Rng): void {
  const [a, b, c, d] = quad;
  const [wide, tall] = [(b[0] + c[0] - a[0] - d[0]) / 2, (c[1] + d[1] - a[1] - b[1]) / 2];
  const add = (part: Quad, proud = 0) => stones.push(shapeStone(part, spec, proud, rng.fork(`part ${stones.length}`)));
  const layers = ([p, q, r, s]: Quad) => {
    const [left, right] = [rng.range(0.34, 0.66), rng.range(0.34, 0.66)];
    const [l, m] = [along(p, s, left), along(q, r, right)];
    add([p, q, m, l]);
    add([l, m, r, s]);
  };
  const kind = rng.range(0, 1) / Math.max(spec.irregular, 0.001);
  if (kind < 0.2 && wide > tall * 1.1) layers(quad);
  else if (kind < 0.42 && wide > tall * 1.35) {
    const at = rng.chance(0.5) ? rng.range(0.26, 0.38) : rng.range(0.62, 0.74);
    const [low, high] = [along(a, b, at), along(d, c, at + rng.range(-0.05, 0.05))];
    const [one, two]: Quad[] = [[a, low, high, d], [low, b, c, high]];
    layers(at < 0.5 ? one! : two!);
    add(at < 0.5 ? two! : one!);
  } else if (kind < 0.56) {
    // It reaches into the row above and stands in front of what lies there.
    const up = tall * rng.range(0.25, 0.6);
    add([a, b, [c[0], c[1] + up], [d[0], d[1] + up]], 0.14);
  } else add(quad);
}

/** The stones of one tile, sorted into squares, so a point only looks at the few stones near it. */
interface Laid {
  spec: Masonry;
  near: { stone: Stone; dx: number; dy: number }[][];
  numbers?: Float32Array;
}
const SQUARES = 64;
/** The most that a rough edge moves, in rows. A stone further away cannot be seen. */
const ROUGHEST = 0.12;

function layTile(spec: Masonry): Laid {
  const { courses } = spec;
  const near: Laid["near"] = Array.from({ length: SQUARES * SQUARES }, () => []);
  const scale = SQUARES / courses;
  const wrap = (n: number) => ((n % SQUARES) + SQUARES) % SQUARES;
  for (const stone of layStones(spec, createRng(spec.layout))) {
    const [xs, ys] = [stone.quad.map(([x]) => x), stone.quad.map(([, y]) => y)];
    const range = (all: number[]) => [Math.floor((Math.min(...all) - ROUGHEST) * scale), Math.floor((Math.max(...all) + ROUGHEST) * scale)] as const;
    const [[left, right], [low, high]] = [range(xs), range(ys)];
    for (let y = low; y <= high; y++) {
      for (let x = left; x <= right; x++) near[wrap(y) * SQUARES + wrap(x)]!.push({ stone, dx: Math.floor(x / SQUARES) * courses, dy: Math.floor(y / SQUARES) * courses });
    }
  }
  for (const square of near) square.sort((a, b) => b.stone.facets[0]![0] - a.stone.facets[0]![0]);
  return { spec, near };
}

/** 0 outside the stone, rising in a round curve to 1 on its face. */
export function rimOf({ edges }: Stone, x: number, y: number, worn: number): number {
  let lost = 0;
  for (const { nx, ny, at, round } of edges) {
    const inside = x * nx + y * ny - at + worn;
    if (inside <= 0) return 0;
    if (inside < round) lost += (1 - inside / round) ** 2;
  }
  return lost >= 1 ? 0 : Math.sqrt(1 - lost);
}

export function faceOf({ facets, middle }: Stone, x: number, y: number): number {
  let height = Infinity;
  for (const [high, sx, sy] of facets) height = Math.min(height, high + (x - middle[0]) * sx + (y - middle[1]) * sy);
  return height;
}

const known = new Map<string, Laid>();
/** A picture asks a million times for the same stones, so the last answer is tried first. */
let last: Laid | null = null;
function laidFor(spec: Masonry): Laid {
  if (last) {
    const { courses, across, irregular, joint, layout } = last.spec;
    if (courses === spec.courses && across === spec.across && irregular === spec.irregular && joint === spec.joint && layout === spec.layout) return last;
  }
  const key = `${spec.courses} ${spec.across} ${spec.irregular} ${spec.joint} ${spec.layout}`;
  last = known.get(key) ?? layTile({ ...spec });
  // A slider makes a new wall at every step.
  if (known.size > 40) known.clear();
  known.set(key, last);
  return last;
}

/**
 * The same stones for the graphics card, see `stones` in drawing/stones.ts. First where the list of each square begins and how long it is, then the lists
 * with a stone and how far it is moved, and the stones themselves.
 */
export function stoneNumbers(spec: Masonry): Float32Array {
  const laid = laidFor(spec);
  if (laid.numbers) return laid.numbers;
  const all: number[] = Array.from({ length: laid.near.length * 2 }, () => 0);
  const places = new Map<Stone, number>();
  for (const { stone } of laid.near.flat()) {
    if (places.has(stone)) continue;
    const { id, turn, from, middle, edges, facets } = stone;
    places.set(stone, all.length);
    all.push(id, turn, ...from, ...middle, edges.length, facets.length, ...edges.flatMap(({ nx, ny, at, round }) => [nx, ny, at, round]), ...facets.flat());
  }
  laid.near.forEach((list, square) => {
    [all[square * 2], all[square * 2 + 1]] = [all.length, list.length];
    for (const { stone, dx, dy } of list) all.push(places.get(stone)!, dx, dy);
  });
  return (laid.numbers = Float32Array.from(all));
}

function reaches({ edges }: Stone, x: number, y: number): boolean {
  for (const { nx, ny, at } of edges) if (x * nx + y * ny - at < -ROUGHEST) return false;
  return true;
}

/** What is at a point of the wall. `x` and `y` are drawing units, and the wall repeats once per tile. */
export function masonry(x: number, y: number, noise: Noise, spec: Masonry): MasonryPoint {
  const { courses, across, irregular } = spec;
  const [tx, ty] = [((((x / UNITS) % 1) + 1) % 1) * courses, ((((y / UNITS) % 1) + 1) % 1) * courses];
  const square = Math.floor((ty / courses) * SQUARES) * SQUARES + Math.floor((tx / courses) * SQUARES);
  const shape = { across: courses * 2, up: courses * 3, octaves: 7 };
  let height = 0;
  let rim = 0;
  let seen: Stone | null = null;
  for (const { stone, dx, dy } of laidFor(spec).near[square]!) {
    const px = tx + dx;
    const py = ty + dy;
    const face = faceOf(stone, px, py);
    // The stones that stand out most come first, so most of the hidden ones end here.
    if (face + 0.1 < height || !reaches(stone, px, py)) continue;
    // Each stone shows another part of the same roughness.
    const bump = noise.fbm(x + stone.from[0], y + stone.from[1], shape);
    const inside = rimOf(stone, px, py, bump * 0.09 * (0.25 + irregular));
    if (inside <= 0) continue;
    const high = face * (0.12 + 0.88 * inside) + bump * 0.12 * (0.2 + 0.8 * irregular);
    if (high <= height) continue;
    height = high;
    rim = inside;
    seen = stone;
  }
  // Small stones and earth fill what the large stones leave open. They never reach higher than this.
  if (!seen || height < 0.04 + 0.2 * irregular) {
    const filling = noise.cells(x, y, across * 9, courses * 6);
    const back = 0.04 + 0.2 * Math.min(filling.edge * 2, 1) * (0.4 + 0.6 * filling.id) * irregular;
    if (!seen || height < back) return { height: back, stone: 0.25 * Math.min(filling.edge * 2, 1), id: filling.id, x, y };
  }
  const { id, turn, from } = seen;
  return { height: Math.min(height, 1), stone: rim, id, x: x + y * turn + from[0], y: y - x * turn + from[1] };
}
