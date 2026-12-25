/** Bodies that lie on one repeating tile: stones, blades, leaves. They are placed once, and a pixel looks up the few near it. */
import { UNITS } from "../../../kit/draw.ts";
import { createRng, type Rng } from "../../../kit/rng.ts";

export interface Body {
  x: number;
  y: number;
  /** Nothing of the body lies further from its place than this. */
  reach: number;
}
interface Near<T> {
  body: T;
  x: number;
  y: number;
}
/** Laid when a picture first asks for it, because most objects show one kind of ground only. */
export const once = <T>(make: () => T): (() => T) => {
  let made: T | undefined;
  return () => (made ??= make());
};
export type Laid<T> = readonly (readonly Near<T>[])[];

const SQUARES = 128;
const SIDE = UNITS / SQUARES;
const inTile = (n: number) => ((n % SQUARES) + SQUARES) % SQUARES;

/** Half the diagonal of a square. */
const ROOM = SIDE * 0.71;
/** Sorts the bodies into squares. `reaches` leaves out squares that a thin body passes at a distance: `x` and `y` are the middle of the square as seen from the body. Each square knows its bodies with the place that they have as seen from there. */
export function lay<T extends Body>(bodies: readonly T[], reaches?: (body: T, x: number, y: number, room: number) => boolean): Laid<T> {
  const squares: Near<T>[][] = Array.from({ length: SQUARES * SQUARES }, () => []);
  for (const body of bodies) {
    const { x, y, reach } = body;
    for (let row = Math.floor((y - reach) / SIDE); row <= (y + reach) / SIDE; row++) {
      for (let column = Math.floor((x - reach) / SIDE); column <= (x + reach) / SIDE; column++) {
        const [cx, cy] = [(column + 0.5) * SIDE - x, (row + 0.5) * SIDE - y];
        if (Math.hypot(cx, cy) > reach + ROOM || (reaches && !reaches(body, cx, cy, ROOM))) continue;
        const [left, top] = [inTile(column), inTile(row)];
        squares[top * SQUARES + left]!.push({ body, x: x + (left - column) * SIDE, y: y + (top - row) * SIDE });
      }
    }
  }
  return squares;
}

export const nearTo = <T>(laid: Laid<T>, x: number, y: number) => laid[Math.min(Math.floor(y / SIDE), SQUARES - 1) * SQUARES + Math.min(Math.floor(x / SIDE), SQUARES - 1)]!;

export interface StoneBed {
  /** Radii in drawing units and how many places are tried, from the largest stones to the smallest. */
  sizes: readonly { from: number; to: number; tries: number }[];
  /** 0 is worn round by water, 1 is freshly broken. */
  broken: number;
  /** How far two stones may lie over each other, as a part of their radii. */
  crowded: number;
  seed: number;
}
export interface Stone extends Body {
  a: number;
  b: number;
  cos: number;
  sin: number;
  /** Bends the outline, so it is an egg or a bean and not an ellipse. */
  bend: number;
  egg: number;
  edges: readonly (readonly [number, number, number])[];
  slopeX: number;
  slopeY: number;
  high: number;
  broken: number;
  id: number;
  hue: number;
}

function newStone(x: number, y: number, r: number, bed: StoneBed, largest: number, rng: Rng): Stone {
  const turn = rng.range(0, Math.PI * 2);
  const sides = rng.int(5, 7);
  const edges = Array.from({ length: sides }, (_, i) => {
    const angle = ((i + rng.range(-0.32, 0.32)) / sides) * Math.PI * 2;
    const at = rng.range(0.78, 1);
    return [Math.cos(angle) / at, Math.sin(angle) / at, 0] as const;
  });
  const slope = 0.1 + 0.35 * bed.broken;
  return {
    x, y, reach: r * 1.3, a: r, b: r * rng.range(0.62, 0.95), cos: Math.cos(turn), sin: Math.sin(turn),
    bend: rng.range(-0.22, 0.22), egg: rng.range(-0.18, 0.18), edges, slopeX: rng.range(-slope, slope), slopeY: rng.range(-slope, slope),
    high: (0.35 + 0.65 * Math.sqrt(r / largest)) * rng.range(0.8, 1), broken: bed.broken, id: rng.range(0, 1), hue: rng.range(0, 1),
  };
}

/** Lets stones fall until the bed is full: the large ones first, and smaller ones into the gaps. */
export function stoneBed(bed: StoneBed): Laid<Stone> {
  const rng = createRng(bed.seed);
  const largest = bed.sizes[0]!.to;
  const cells = Math.min(Math.max(Math.round(UNITS / largest), 16), 64);
  const wide = UNITS / cells;
  const grid: Stone[][] = Array.from({ length: cells * cells }, () => []);
  const stones: Stone[] = [];
  const isFree = (x: number, y: number, r: number) => {
    const far = Math.ceil((r + largest) / wide);
    const [cx, cy] = [Math.floor(x / wide), Math.floor(y / wide)];
    for (let i = -far; i <= far; i++) {
      for (let k = -far; k <= far; k++) {
        for (const other of grid[((cy + i + cells) % cells) * cells + ((cx + k + cells) % cells)]!) {
          const [dx, dy] = [Math.abs(other.x - x), Math.abs(other.y - y)];
          const apart = Math.hypot(Math.min(dx, UNITS - dx), Math.min(dy, UNITS - dy));
          if (apart < (r + (other.a + other.b) / 2) * (1 - bed.crowded)) return false;
        }
      }
    }
    return true;
  };
  for (const { from, to, tries } of bed.sizes) {
    for (let n = 0; n < tries; n++) {
      const [x, y, r] = [rng.range(0, UNITS), rng.range(0, UNITS), from + (to - from) * rng.range(0, 1) ** 1.6];
      if (!isFree(x, y, r * 0.88)) continue;
      const stone = newStone(x, y, r, bed, largest, rng);
      stones.push(stone);
      grid[Math.floor(y / wide) * cells + Math.floor(x / wide)]!.push(stone);
    }
  }
  return lay(stones);
}

export interface StonePoint {
  /** 0 on the bed, up to about 1 on the top of the largest stones. */
  height: number;
  /** 0 at the outline, 1 in the middle. */
  inside: number;
  stone: Stone | null;
}

const found: StonePoint = { height: 0, inside: 0, stone: null };
/** The highest stone at a point. `rough` moves the outline a little. The answer is used again by the next call. */
export function stoneAt(bed: Laid<Stone>, x: number, y: number, rough: number): StonePoint {
  found.height = 0;
  found.inside = 0;
  found.stone = null;
  for (const { body, x: left, y: top } of nearTo(bed, x, y)) {
    const [dx, dy] = [x - left, y - top];
    const u = (dx * body.cos + dy * body.sin) / body.a;
    const across = (dy * body.cos - dx * body.sin) / body.b;
    const v = (across + body.bend * (u * u - 0.4)) * (1 + body.egg * u);
    let q = Math.sqrt(u * u + v * v);
    if (q > 1.4) continue;
    if (body.broken > 0) {
      let flat = 0;
      for (const [nx, ny] of body.edges) flat = Math.max(flat, u * nx + v * ny);
      q += (flat * 1.04 - q) * body.broken;
    }
    q += rough;
    if (q >= 1) continue;
    const round = Math.sqrt(1 - q * q);
    const cut = 1 - Math.max(1 - (1 - q) / 0.42, 0) ** 2;
    const face = 1 + u * body.slopeX + v * body.slopeY;
    const height = body.high * (round + (Math.sqrt(cut) * 0.85 * face - round) * body.broken);
    if (height <= found.height) continue;
    found.height = height;
    found.inside = 1 - q;
    found.stone = body;
  }
  return found;
}
