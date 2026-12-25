/** Ground that people laid: stones, slabs, bricks, planks, asphalt and concrete. */
import type { Pixel } from "../../../kit/draw.ts";
import { masonry } from "../../../kit/masonry.ts";
import { sawnWood } from "../../../kit/material.ts";
import { GROUND_PIXELS } from "../../road/generator.ts";

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};
const chance = (a: number, b: number) => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Field stones of a hand's size with round heads, in rows that wander a little. */
export const cobbles: Pixel = (x, y, noise, [r, g, b]) => {
  const [bx, by] = [noise.fbm(x, y, { across: 3, up: 3, octaves: 2 }) * 14, noise.fbm(x + 400, y, { across: 3, up: 3, octaves: 2 }) * 14];
  const { height, stone, id, x: ox, y: oy } = masonry(x + bx, y + by, noise, { courses: 17, across: 15, irregular: 0.34, joint: 0.12, layout: 3 });
  const grain = noise.fbm(ox, oy, { across: 90, up: 90, octaves: 3 });
  const speck = noise.fbm(ox, oy, { across: 24, up: 24, octaves: 3 });
  // Feet and wheels made the heads round.
  const head = Math.sqrt(smooth(0, 1, stone));
  const light = 0.8 + head * 0.18 + (id - 0.5) * 0.17 * head + speck * 0.08 + grain * 0.06;
  const warm = (chance(id * 91, 3) - 0.5) * 0.09 * head + (1 - head) * 0.05;
  return [r * light * (1 + warm), g * light, b * light * (1 - warm), 0.12 + height * 0.35 + head * 0.42 + speck * 0.03];
};

/** Cut slabs of sandstone, half a metre wide, with a rough face and worn corners. */
export const slabs: Pixel = (x, y, noise, [r, g, b]) => {
  const { height, stone, id, x: ox, y: oy } = masonry(x, y, noise, { courses: 4, across: 3, irregular: 0.1, joint: 0.045, layout: 6 });
  const grain = noise.fbm(ox, oy, { across: 80, up: 80, octaves: 4 });
  const bed = noise.fbm(ox, oy, { across: 5, up: 9, octaves: 5 });
  const face = smooth(0, 0.8, stone);
  // The stone splits along its layers, so the face has low flat steps.
  const step = smooth(0.42, 0.58, (bed * 3 + 9) % 1);
  const light = 0.84 + face * 0.15 + (id - 0.5) * 0.14 * face + bed * 0.07 + grain * 0.06;
  const warm = (chance(id * 53, 7) - 0.5) * 0.1 * face;
  return [r * light * (1 + warm), g * light, b * light * (1 - warm), 0.1 + height * 0.12 + face * 0.6 + step * 0.035 * face + grain * 0.035];
};

/** Hard burnt bricks on their long side, in rows that are half a brick apart. */
export const bricks: Pixel = (x, y, noise, [r, g, b]) => {
  const { height, stone, id, x: ox, y: oy } = masonry(x, y, noise, { courses: 18, across: 9, irregular: 0.07, joint: 0.11, layout: 4 });
  const grain = noise.fbm(ox, oy, { across: 90, up: 90, octaves: 3 });
  const burnt = noise.fbm(ox, oy, { across: 12, up: 12, octaves: 3 });
  const face = smooth(0, 0.75, stone);
  const own = chance(id * 77, 5);
  const light = (0.96 + (id - 0.5) * 0.2 + burnt * 0.1 + grain * 0.07) * face + (0.8 + grain * 0.1) * (1 - face);
  const grey = (r + g + b) / 3;
  // Mortar and sand between them have no red.
  const red = face * (0.86 + own * 0.2);
  return [(grey * 1.06 + (r - grey * 1.06) * red) * light, (grey + (g - grey) * red) * light, (grey * 0.92 + (b - grey * 0.92) * red) * light, 0.14 + height * 0.14 + face * (0.5 + (own - 0.5) * 0.1) + burnt * 0.04 + grain * 0.03];
};

const BOARDS = 14;
const GREY_WOOD = { metres: 2, rings: 60, age: 0.75, cracks: 0.5, grime: 0.25, knots: 1 };
/** Boards along y that rain made grey. Each one is cut from another place of the tree and ends at another joint. */
export const planks: Pixel = (x, y, noise, base) => {
  const board = Math.floor((x / 1024) * BOARDS);
  const at = (x / 1024) * BOARDS - board;
  const own = chance(board, 9);
  const wide = 1024 / BOARDS;
  const end = Math.abs(((y + own * 1024 + 512) % 1024) - 512);
  const side = Math.min(at, 1 - at) * wide;
  const wander = noise.fbm(x, y, { across: 30, up: 30, octaves: 3 });
  const inside = Math.min(side, end) - 1.6 + wander * 0.8;
  const [r, g, b, height] = sawnWood((x + own * 700) % 1024, (y + own * 911) % 1024, noise, base, GREY_WOOD);
  const face = smooth(-0.6, 1.4, inside);
  const rim = smooth(0, 9, inside);
  // Two nails on each side of an end.
  const nail = smooth(4, 2.6, Math.hypot(Math.abs(at - 0.5) * wide - wide * 0.27, end - 16));
  const light = (0.94 + own * 0.12 + (rim - 1) * 0.06) * (0.4 + 0.6 * face) * (1 - nail * 0.35);
  return [r * light, g * light, b * light, (0.3 + height * 0.34 + rim * 0.14 + (own - 0.5) * 0.05 - nail * 0.08) * face];
};

/** Old asphalt: stones in tar, with fine cracks. */
export const asphalt: Pixel = (x, y, noise, base) => {
  const road = GROUND_PIXELS.asphalt(x, y, noise, base, { age: 0.6, cracks: 0.35 });
  // The large cracks go all the way through, and their edges crumble.
  const [bx, by] = [noise.fbm(x, y, { across: 9, up: 9, octaves: 5 }) * 60, noise.fbm(x + 300, y + 90, { across: 9, up: 9, octaves: 5 }) * 60];
  const { edge, id } = noise.cells(x + bx, y + by, 4, 4);
  const wide = 0.012 + 0.03 * smooth(-0.3, 0.5, noise.fbm(x, y + 500, { across: 6, up: 6, octaves: 3 }));
  const open = 1 - smooth(wide * 0.5, wide * 1.5, edge);
  const crumbled = smooth(wide * 4, wide, edge) * 0.12;
  const light = 1 - open * 0.3 - crumbled * 0.4 + (id - 0.5) * 0.05;
  return [road[0] * light, road[1] * light, road[2] * light, 0.36 + (road[3] - 0.4) * 0.5 + (id - 0.5) * 0.08 + 0.3 * (1 - open) - crumbled];
};

/** Cast concrete with a joint every two metres. */
export const concrete: Pixel = (x, y, noise, base) => {
  const cast = GROUND_PIXELS.concrete(x, y, noise, base, { age: 0.5, cracks: 0.55 });
  const stain = smooth(0.1, 0.5, noise.fbm(x + 200, y, { across: 4, up: 4, octaves: 4 })) * 0.07;
  return [cast[0] * (1 - stain), cast[1] * (1 - stain), cast[2] * (1 - stain * 1.2), cast[3]];
};
