/** What the hand of a style does with a finished drawing: it takes the grain away, keeps the large forms, and paints them anew. */
import { UNITS } from "./draw.ts";
import type { Rng } from "./rng.ts";

type Ctx = OffscreenCanvasRenderingContext2D;
/** Works on the whole picture, after the drawing of the generator. `heights` go from 0 to 255. */
export type Over = (ctx: Ctx, heights: Float32Array, rng: Rng) => void;

const WORK = 512;
function small(ctx: Ctx, size: number): { ctx: Ctx; image: ImageData } {
  const made = new OffscreenCanvas(size, size).getContext("2d", { willReadFrequently: true })!;
  made.drawImage(ctx.canvas, 0, 0, size, size);
  return { ctx: made, image: made.getImageData(0, 0, size, size) };
}
function putBack(ctx: Ctx, work: Ctx, image: ImageData): void {
  work.putImageData(image, 0, 0);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(work.canvas, 0, 0, ctx.canvas.width, ctx.canvas.width);
}

/**
 * Each point takes the mean of the calmest of the four squares around it. Grain and specks go, and the edges of stones and boards stay
 * sharp: the filter of Kuwahara. `radius` is in points of a picture with 512.
 */
export function flatten(ctx: Ctx, radius: number): void {
  const size = Math.min(WORK, ctx.canvas.width);
  const r = Math.max(1, Math.round((radius * size) / WORK));
  const { ctx: work, image } = small(ctx, size);
  const { data } = image;
  // Sums over all points above and to the left, with a border of 2 r that goes on at the other side: three colours, and the square of the light.
  const wide = size + 4 * r + 1;
  const sums = new Float64Array(wide * wide * 4);
  const row = new Float64Array(4);
  for (let y = 1; y < wide; y++) {
    row.fill(0);
    const from = ((y - 1 - 2 * r + size) % size) * size;
    for (let x = 1; x < wide; x++) {
      const at = (from + ((x - 1 - 2 * r + size) % size)) * 4;
      const light = data[at]! * 0.3 + data[at + 1]! * 0.59 + data[at + 2]! * 0.11;
      const to = (y * wide + x) * 4;
      for (let k = 0; k < 4; k++) {
        row[k]! += k < 3 ? data[at + k]! : light * light;
        sums[to + k] = sums[to + k - wide * 4]! + row[k]!;
      }
    }
  }
  const out = new Uint8ClampedArray(data.length);
  const count = (r + 1) ** 2;
  const [right, down] = [(r + 1) * 4, (r + 1) * wide * 4];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let [red, green, blue, total] = [0, 0, 0, 1e-9];
    for (let q = 0; q < 4; q++) {
      const a = ((y + 2 * r - (q >> 1) * r) * wide + x + 2 * r - (q & 1) * r) * 4;
      const one = (sums[a + down + right]! - sums[a + down]! - sums[a + right]! + sums[a]!) / count;
      const two = (sums[a + down + right + 1]! - sums[a + down + 1]! - sums[a + right + 1]! + sums[a + 1]!) / count;
      const three = (sums[a + down + right + 2]! - sums[a + down + 2]! - sums[a + right + 2]! + sums[a + 2]!) / count;
      const square = (sums[a + down + right + 3]! - sums[a + down + 3]! - sums[a + right + 3]! + sums[a + 3]!) / count;
      const light = one * 0.3 + two * 0.59 + three * 0.11;
      const weight = 1 / (1 + Math.max(square - light * light, 0)) ** 3;
      red += one * weight;
      green += two * weight;
      blue += three * weight;
      total += weight;
    }
    const at = (y * size + x) * 4;
    out[at] = red / total;
    out[at + 1] = green / total;
    out[at + 2] = blue / total;
    out[at + 3] = data[at + 3]!;
  }
  putBack(ctx, work, new ImageData(out, size, size));
}

/** The mean over 2 r + 1 points of each row or column, with a sum that walks along. The picture goes on at its other side. */
function blurred(map: Float32Array, size: number, r: number, isUpright: boolean): Float32Array {
  const next = new Float32Array(map.length);
  const [step, line] = isUpright ? [size, 1] : [1, size];
  for (let k = 0; k < size; k++) {
    const from = k * line;
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += map[from + ((i + size) % size) * step]!;
    for (let i = 0; i < size; i++) {
      next[from + i * step] = sum / (2 * r + 1);
      sum += map[from + ((i + r + 1) % size) * step]! - map[from + ((i - r + size) % size) * step]!;
    }
  }
  return next;
}
/** The heights without their grain, in a small picture. */
function calmHeights(heights: Float32Array, size: number, r: number): Float32Array {
  const full = Math.sqrt(heights.length);
  let map = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const row = Math.floor((y * full) / size) * full;
    for (let x = 0; x < size; x++) map[y * size + x] = heights[row + Math.floor((x * full) / size)]!;
  }
  for (const isUpright of [false, true, false, true]) map = blurred(map, size, r, isUpright) as Float32Array<ArrayBuffer>;
  return map;
}
/** How much light adds to red, green and blue, what the dark side takes, and what a gap takes. */
const [LIT, DARK, GAP] = [[0.36, 0.32, 0.22], [0.42, 0.42, 0.3], [0.5, 0.52, 0.36]] as const;
/** Paints a light and a dark side on everything that stands up from the ground, and a soft shadow with a colour into the gaps. */
export function paintSides(ctx: Ctx, heights: Float32Array, strength: number): void {
  const size = Math.min(WORK, ctx.canvas.width);
  const { ctx: work, image } = small(ctx, size);
  const near = calmHeights(heights, size, Math.max(1, Math.round(size / 256)));
  const wide = calmHeights(near, size, Math.round(size / 40));
  const reach = Math.max(1, Math.round(size / 170));
  for (let i = 0; i < near.length; i++) {
    const [x, y] = [i % size, Math.floor(i / size)];
    const over = near[((y - reach + size) % size) * size + ((x - reach + size) % size)]!;
    const under = near[((y + reach) % size) * size + ((x + reach) % size)]!;
    const side = Math.tanh((under - over) / 45) * strength;
    const gap = Math.min(Math.max((wide[i]! - near[i]! - 8) / 60, 0), 1) * strength;
    for (let k = 0; k < 3; k++) {
      const value = image.data[i * 4 + k]!;
      const lit = side > 0 ? value + (255 - value) * side * LIT[k]! : value * (1 + side * DARK[k]!);
      image.data[i * 4 + k] = lit * (1 - gap * GAP[k]!);
    }
  }
  putBack(ctx, work, image);
}

/** Strokes of a full brush, large ones first. Each takes its colour from the picture under it and runs along the part. */
function oil(ctx: Ctx, rng: Rng, sizes: readonly (readonly [count: number, width: number, long: number])[], change: number): void {
  const { image } = small(ctx, 128);
  const scale = ctx.canvas.width / UNITS;
  for (const [count, width, long] of sizes) for (let i = 0; i < count; i++) {
    const [x, y, turn] = [rng.range(0, UNITS), rng.range(0, UNITS), rng.range(-0.22, 0.22)];
    const at = (Math.floor(y / 8) * 128 + Math.floor(x / 8)) * 4;
    const [light, warm] = [1 + rng.range(-change, change), rng.range(-change, change) * 40];
    const tone = [image.data[at]! * light + warm, image.data[at + 1]! * light, image.data[at + 2]! * light - warm];
    const [half, bend] = [long * rng.range(0.6, 1) * 0.5, rng.range(-0.2, 0.2) * width];
    // A brush has bristles: a few thin lines next to each other, some a little lighter.
    for (const [mx, my] of [[0, 0], [UNITS, 0], [-UNITS, 0], [0, UNITS], [0, -UNITS]] as const) {
      if (x + mx < -long || x + mx > UNITS + long || y + my < -long || y + my > UNITS + long) continue;
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.translate(x + mx, y + my);
      ctx.rotate(turn);
      ctx.lineCap = "round";
      for (let b = 0; b < 5; b++) {
        const shift = (b - 2) * width * 0.2;
        const ridge = 1 + (b % 2 === 0 ? 0.035 : -0.035);
        ctx.strokeStyle = `rgba(${tone.map((value) => Math.min(Math.max(value * ridge, 0), 255) | 0).join()},0.8)`;
        ctx.lineWidth = width * 0.27;
        ctx.beginPath();
        ctx.moveTo(shift, -half * (1 - Math.abs(b - 2) * 0.12));
        ctx.quadraticCurveTo(shift + bend, 0, shift, half * (1 - ((b * 7) % 5) * 0.06));
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

/** Short hairs in all directions, a little lighter and darker than the wool. */
const fibres: Over = (ctx, _heights, rng) => {
  const scale = ctx.canvas.width / UNITS;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.lineCap = "round";
  for (let i = 0; i < 5200; i++) {
    const [x, y, turn, long, bend] = [rng.range(0, UNITS), rng.range(0, UNITS), rng.range(0, 6.3), rng.range(14, 46), rng.range(-12, 12)];
    ctx.strokeStyle = rng.chance(0.55) ? `rgba(255,250,240,${rng.range(0.05, 0.2)})` : `rgba(30,20,40,${rng.range(0.04, 0.14)})`;
    ctx.lineWidth = rng.range(1.6, 3.4);
    const [dx, dy] = [Math.cos(turn) * long, Math.sin(turn) * long];
    for (const mx of x > UNITS - 50 ? [0, -UNITS] : x < 50 ? [0, UNITS] : [0]) for (const my of y > UNITS - 50 ? [0, -UNITS] : y < 50 ? [0, UNITS] : [0]) {
      ctx.beginPath();
      ctx.moveTo(x + mx, y + my);
      ctx.quadraticCurveTo(x + mx + dx / 2 - (dy / long) * bend, y + my + dy / 2 + (dx / long) * bend, x + mx + dx, y + my + dy);
      ctx.stroke();
    }
  }
  ctx.restore();
};

/** A small palette with an even pattern of points between two tones, as on the first consoles. */
function fewColours(ctx: Ctx, steps: number): void {
  const size = ctx.canvas.width;
  const image = ctx.getImageData(0, 0, size, size);
  const order = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let i = 0; i < size * size; i++) {
    const shift = (order[(Math.floor(i / size) % 4) * 4 + (i % size % 4)]! / 16 - 0.47) * 0.6;
    for (let k = 0; k < 3; k++) image.data[i * 4 + k] = (Math.min(Math.max(Math.round((image.data[i * 4 + k]! / 255) * steps + shift), 0), steps) / steps) * 255;
  }
  ctx.putImageData(image, 0, 0);
}

/** One cell of a voxel or a brick for each picture: a light upper edge, a dark lower one, and a joint between two. */
const cellFace = (joint: number): Over => (ctx) => {
  const size = ctx.canvas.width;
  const at = (x: number, y: number, w: number, h: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x * size, y * size, w * size, h * size);
  };
  at(0, 0, 1, 0.07, "rgba(255,248,230,0.22)");
  at(0, 0, 0.07, 1, "rgba(255,248,230,0.12)");
  at(0, 0.93, 1, 0.07, `rgba(20,14,40,${joint})`);
  at(0.93, 0, 0.07, 1, `rgba(20,14,40,${joint * 0.7})`);
};

export const HANDS = {
  /** Large calm forms without grain. */
  calm: (ctx) => flatten(ctx, 7),
  gouache: (ctx, heights) => {
    flatten(ctx, 8);
    paintSides(ctx, heights, 0.75);
    flatten(ctx, 3);
  },
  oil: (ctx, heights, rng) => {
    flatten(ctx, 8);
    paintSides(ctx, heights, 0.6);
    oil(ctx, rng, [[260, 92, 300], [330, 58, 210], [160, 30, 130]], 0.1);
  },
  figure: (ctx, heights) => {
    flatten(ctx, 5);
    paintSides(ctx, heights, 1.25);
  },
  fibres,
  plain: (ctx) => flatten(ctx, 10),
  few: (ctx) => {
    flatten(ctx, 12);
    fewColours(ctx, 8);
  },
  voxel: cellFace(0.16),
  brick: cellFace(0.42),
} satisfies Record<string, Over>;
