/**
 * Single stones, bricks, tiles and boards as bodies, each with its own broken edges and faces, baked into small pictures. A wall puts
 * thousands of them together. The pictures hold no colour, so walls of every colour share them.
 */
import { UNITS } from "../draw.ts";
import { faceOf, rimOf, shapeStone } from "../masonry.ts";
import { createNoise, type Noise } from "../noise.ts";
import { createRng, hash, type Rng } from "../rng.ts";
import type { PieceKind } from "./spec.ts";

/** Four numbers for each point: slope along, slope up, height, tone. 128 is flat and the plain tone. */
export interface Baked {
  data: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
  layers: number;
}
/** Height from 0, the bed, to 1, and tone around 0. `x` goes from 0 to the aspect of the piece, `y` from 0 to 1, upwards. */
type Body = (x: number, y: number) => readonly [height: number, tone: number];
type Maker = (aspect: number, noise: Noise, rng: Rng) => Body;

interface Kind {
  /** Width by height of the first and the last picture. A piece takes the picture that is nearest to its own form. */
  aspects: readonly [number, number];
  layers: number;
  /** Real height of a piece and of its relief, in metres. */
  tall: number;
  deep: number;
  make: Maker;
}

const clamp = (t: number) => Math.min(Math.max(t, 0), 1);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Drawing units in the height of one piece. */
const GRAIN = 300;
const soft = (t: number) => t * t * (3 - 2 * t);

/** Stones, broken or cut. */
const stoneOf = (irregular: number): Maker => (aspect, noise, rng) => {
  const stone = shapeStone([[0, 0], [aspect, 0], [aspect, 1], [0, 1]], { courses: 1, across: 1, irregular, joint: 0.01, layout: 1 }, 0, rng);
  const [ox, oy] = stone.from;
  const lean = rng.range(-0.3, 0.3);
  return (x, y) => {
    const [gx, gy] = [ox + (x + y * lean) * GRAIN, oy + y * GRAIN];
    const rough = noise.fbm(gx, gy, { across: 14, up: 18, octaves: 6 });
    const rim = rimOf(stone, x, y, rough * mix(0.02, 0.05, irregular));
    const face = faceOf(stone, x, y);
    const height = rim <= 0 ? 0 : face * (0.1 + 0.9 * rim) + rough * mix(0.03, 0.09, irregular);
    const bed = noise.fbm(gx * 0.5 + 300, gy, { across: 5, up: 22, octaves: 3 });
    return [clamp(height), rough * 0.12 + bed * 0.1 - (1 - soft(clamp(rim * 1.3))) * 0.2];
  };
};

const brick: Maker = (aspect, noise, rng) => {
  const from = [rng.range(0, UNITS), rng.range(0, UNITS)] as const;
  const chips = Array.from({ length: 3 }, () => [rng.range(0, aspect), rng.chance(0.5) ? 0 : 1, rng.range(0, 0.08)] as const);
  const [tiltX, tiltY] = [rng.range(-0.05, 0.05), rng.range(-0.12, 0.12)];
  return (x, y) => {
    const [gx, gy] = [from[0] + x * GRAIN * 0.5, from[1] + y * GRAIN * 0.5];
    const rough = noise.fbm(gx, gy, { across: 26, up: 34, octaves: 5 });
    const wave = noise.fbm(gx, gy, { across: 9, up: 9, octaves: 2 });
    let inside = Math.min(x, aspect - x, y, 1 - y) - 0.03 + wave * 0.035;
    for (const [cx, cy, size] of chips) inside = Math.min(inside, Math.hypot(x - cx, y - cy) - size - rough * 0.12);
    const rim = Math.sqrt(1 - (1 - clamp(inside / 0.1)) ** 2);
    const height = inside <= 0 ? 0 : 0.8 * rim * (1 + (x - aspect / 2) * tiltX + (y - 0.5) * tiltY) + rough * 0.07;
    return [clamp(height), rough * 0.1 + wave * 0.12 - (1 - rim) * 0.16];
  };
};

/** Tiles and slates that lie on the row below. `round` is the form of the lower edge, `split` how it breaks. */
const lapped = (round: number, split: number, wood: boolean): Maker => (aspect, noise, rng) => {
  const from = [rng.range(0, UNITS), rng.range(0, UNITS)] as const;
  const [slant, bow, cup] = [rng.range(-0.06, 0.06) * split, rng.range(-0.12, 0.12), rng.range(-0.25, 0.25) * split];
  const broken = rng.chance(0.4 * split) ? rng.range(0.1, 0.3) : 0;
  const side = rng.chance(0.5) ? 1 : -1;
  return (x, y) => {
    const place = (x / aspect) * 2 - 1;
    const [gx, gy] = [from[0] + x * GRAIN * (wood ? 1.4 : 0.8), from[1] + y * GRAIN * (wood ? 0.12 : 0.8)];
    const rough = noise.fbm(gx, gy, { across: 22, up: 22, octaves: 5 });
    const layer = noise.fbm(gx * 0.6 + 90, gy, { across: 7, up: 9, octaves: 3 });
    const tail = round * (1 - Math.sqrt(Math.max(1 - place * place, 0))) * Math.min(aspect / 2, 0.6);
    const lost = Math.max(place * side - (1 - broken * 2), 0) * 0.5 * Math.sign(broken);
    const up = y - 0.015 - tail - lost - (slant * place + slant) - rough * 0.03 * split;
    const inside = Math.min(up * 1.2, Math.min(x, aspect - x) - 0.008 - Math.abs(rough) * 0.012 * split);
    if (inside <= 0) return [0, -0.2];
    const rim = Math.sqrt(1 - (1 - clamp(inside / 0.035)) ** 2);
    const height = (0.78 - y * 0.32 + place * place * bow + place * cup * 0.4) * (0.35 + 0.65 * rim) + rough * 0.05 + layer * 0.05 * split;
    return [clamp(Math.max(height, 0.14)), rough * 0.09 + layer * 0.12 - (1 - rim) * 0.1];
  };
};

const board: Maker = (aspect, noise, rng) => {
  const from = [rng.range(0, UNITS), rng.range(0, UNITS)] as const;
  const knots = Array.from({ length: 3 }, () => [rng.range(0.5, aspect - 0.5), rng.range(0.2, 0.8), rng.range(0.05, 0.13)] as const);
  const cup = rng.range(-0.5, 0.5);
  return (x, y) => {
    let [push, ring] = [0, 0];
    for (const [cx, cy, size] of knots) {
      const [dx, dy] = [(x - cx) / 3, y - cy];
      const near = Math.exp(-(dx * dx + dy * dy) / (size * size * 2));
      push += near * dy * 0.9;
      ring = Math.max(ring, clamp(1.4 - Math.hypot(dx * 1.8, dy) / (size * 0.62)));
    }
    const [gx, gy] = [from[0] + x * 16, from[1] + (y - push) * GRAIN];
    const grain = noise.fbm(gx, gy, { across: 9, up: 40, octaves: 5 });
    const wide = noise.fbm(gx, gy, { across: 4, up: 8, octaves: 2 });
    const edge = noise.fbm(gx, 40, { across: 30, up: 4, octaves: 3 });
    const inside = Math.min(Math.min(y, 1 - y) - 0.01 - Math.max(edge, 0) * 0.02, Math.min(x, aspect - x) - 0.02);
    const rim = Math.sqrt(1 - (1 - clamp(inside / 0.035)) ** 2);
    const height = inside <= 0 ? 0 : (0.76 + (y - 0.5) ** 2 * cup) * rim + grain * 0.07;
    return [clamp(height), grain * 0.1 + wide * 0.14 - ring * 0.22 - (1 - rim) * 0.1];
  };
};

/** A bundle of straw: combed stalks that end at slightly different heights. */
const straw: Maker = (aspect, noise, rng) => {
  const from = [rng.range(0, UNITS), rng.range(0, UNITS)] as const;
  const lean = rng.range(-0.12, 0.12);
  return (x, y) => {
    const [gx, gy] = [from[0] + (x + y * lean) * GRAIN * 1.6, from[1] + y * 60];
    const stalks = noise.fbm(gx, gy, { across: 60, up: 6, octaves: 3 });
    const locks = noise.fbm(gx, gy, { across: 10, up: 3, octaves: 2 });
    const end = y - 0.03 - (stalks + 0.5) * 0.05 - (locks + 0.5) * 0.16;
    const inside = Math.min(end * 2.5, (Math.min(x, aspect - x) + stalks * 0.08) * 3);
    if (inside <= 0) return [0, -0.1];
    const rim = soft(clamp(inside / 0.5));
    return [clamp(0.2 + rim * 0.3 - y * 0.1 + stalks * 0.12 + locks * 0.16), stalks * 0.07 + locks * 0.09 - (1 - rim) * 0.05];
  };
};

const KINDS: Record<PieceKind, Kind> = {
  stone: { aspects: [0.7, 3], layers: 16, tall: 0.2, deep: 0.045, make: stoneOf(0.75) },
  block: { aspects: [1, 4], layers: 8, tall: 0.3, deep: 0.022, make: stoneOf(0.16) },
  brick: { aspects: [1.2, 4.2], layers: 8, tall: 0.065, deep: 0.007, make: brick },
  slate: { aspects: [0.5, 1.7], layers: 8, tall: 0.28, deep: 0.016, make: lapped(0, 1, false) },
  tail: { aspects: [0.6, 1.2], layers: 8, tall: 0.22, deep: 0.016, make: lapped(1, 0.25, false) },
  shingle: { aspects: [0.3, 1.1], layers: 12, tall: 0.24, deep: 0.018, make: lapped(0, 0.8, true) },
  board: { aspects: [9, 22], layers: 8, tall: 0.17, deep: 0.008, make: board },
  straw: { aspects: [0.6, 1.4], layers: 6, tall: 0.42, deep: 0.05, make: straw },
};
/** How many rows high the picture of a lapped piece is. The rest lies under the next row. */
export const LAP = 1.4;
export const piecesOf = (kind: PieceKind): Pick<Kind, "aspects" | "layers"> => KINDS[kind];

/** Heights in metres and tones to the four numbers of a picture. A side that `wraps` goes on at the other side. */
export function encode(out: Uint8Array, heights: Float32Array, tones: Float32Array, size: { width: number; height: number }, step: { x: number; y: number; deep: number }, wraps: boolean): void {
  const { width, height } = size;
  const at = (x: number, y: number) =>
    wraps ? heights[((y + height) % height) * width + ((x + width) % width)]! : heights[Math.min(Math.max(y, 0), height - 1) * width + Math.min(Math.max(x, 0), width - 1)]!;
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      const sx = ((at(x - 1, y) - at(x + 1, y)) * step.deep) / (2 * step.x);
      const sy = ((at(x, y - 1) - at(x, y + 1)) * step.deep) / (2 * step.y);
      const length = Math.sqrt(sx * sx + sy * sy + 1);
      out[i * 4] = (sx / length) * 127 + 128;
      out[i * 4 + 1] = (sy / length) * 127 + 128;
      out[i * 4 + 2] = heights[i]! * 255;
      out[i * 4 + 3] = clamp(0.5 + tones[i]!) * 255;
    }
  }
}

/** All pictures of one kind. `height` is the size of one in pixels, and it is twice as wide. */
export function bakePieces(kind: PieceKind, height: number): Baked {
  const { aspects, layers, tall, deep, make } = KINDS[kind];
  const width = height * 2;
  const data = new Uint8Array(width * height * 4 * layers);
  const noise = createNoise(hash(kind), height);
  const [heights, tones] = [new Float32Array(width * height), new Float32Array(width * height)];
  for (let layer = 0; layer < layers; layer++) {
    const aspect = aspects[0] * (aspects[1] / aspects[0]) ** (layer / (layers - 1));
    const body = make(aspect, noise, createRng(hash(`${kind} ${layer}`)));
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) [heights[i], tones[i]] = body(((x + 0.5) / width) * aspect, (y + 0.5) / height) as [number, number];
    }
    encode(data.subarray(layer * width * height * 4), heights, tones, { width, height }, { x: (aspect * tall) / width, y: tall / height, deep }, false);
  }
  return { data, width, height, layers };
}
