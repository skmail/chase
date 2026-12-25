/** What a person sets on the finished maps of a texture: the colour, and the heights from which normal and shadow come. */
import { meansOf, surroundings } from "./grain.ts";
import type { Tuning } from "./layers.ts";

/** Fields across a tile. What is smaller than one of them is fine detail. */
const FIELDS = 64;
const FLAT = 127.5;

/** Changes both in place. */
export function adjustMaps(ctx: OffscreenCanvasRenderingContext2D, heights: Float32Array, { contrast = 1, light = 1, depth = 1, detail = 1 }: Tuning): void {
  const size = ctx.canvas.width;
  if (contrast !== 1 || light !== 1) {
    const image = ctx.getImageData(0, 0, size, size);
    const colors = image.data;
    const mean = meansOf(colors, heights, size, 1);
    for (let i = 0; i < colors.length; i += 4) for (let c = 0; c < 3; c++) colors[i + c] = (mean[c]! + (colors[i + c]! - mean[c]!) * contrast) * light;
    ctx.putImageData(image, 0, 0);
  }
  if (detail !== 1) {
    const fields = Math.min(FIELDS, size / 4);
    const nearOf = surroundings(meansOf(new Uint8ClampedArray(size * size * 4), heights, size, fields), size, fields);
    for (let y = 0, i = 0; y < size; y++) {
      const near = nearOf(y);
      for (let x = 0; x < size; x++, i++) {
        const middle = near[x * 4 + 3]!;
        heights[i] = middle + (heights[i]! - middle) * detail;
      }
    }
  }
  if (depth !== 1) for (let i = 0; i < heights.length; i++) heights[i] = FLAT + (heights[i]! - FLAT) * depth;
}

/** One side of a tile has so many cells. What is wider than a cell counts as a cloud. */
const CELLS = 9;

/** Divides the picture by its own blurred copy, so no part of the tile is darker or has another hue than the rest. */
export function evenOut(ctx: OffscreenCanvasRenderingContext2D, amount: number): void {
  const { width: size } = ctx.canvas;
  const image = ctx.getImageData(0, 0, size, size);
  const { data } = image;
  const sums = new Float32Array(CELLS * CELLS * 3);
  const cellOf = Int32Array.from({ length: size }, (_, i) => Math.floor((i / size) * CELLS));
  const counts = new Float32Array(CELLS * CELLS);
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i += 4) {
      const cell = cellOf[y]! * CELLS + cellOf[x]!;
      counts[cell]!++;
      for (let c = 0; c < 3; c++) sums[cell * 3 + c]! += data[i + c]!;
    }
  }
  const whole = [0, 1, 2].map((c) => sums.reduce((sum, value, i) => (i % 3 === c ? sum + value : sum), 0) / (size * size));
  /** What each cell is multiplied with. */
  const gains = sums.map((sum, i) => 1 + (whole[i % 3]! / Math.max(sum / counts[Math.floor(i / 3)]!, 1) - 1) * amount);
  // Between the middles of the cells the gain changes softly, also over the edge of the tile.
  const along = Array.from({ length: size }, (_, i) => {
    const place = ((i + 0.5) / size) * CELLS - 0.5 + CELLS;
    const [cell, part] = [Math.floor(place), place % 1];
    return { from: cell % CELLS, to: (cell + 1) % CELLS, part: part * part * (3 - 2 * part) };
  });
  for (let y = 0, i = 0; y < size; y++) {
    const { from: top, to: bottom, part: v } = along[y]!;
    for (let x = 0; x < size; x++, i += 4) {
      const { from: left, to: right, part: u } = along[x]!;
      for (let c = 0; c < 3; c++) {
        const above = gains[(top * CELLS + left) * 3 + c]! * (1 - u) + gains[(top * CELLS + right) * 3 + c]! * u;
        const below = gains[(bottom * CELLS + left) * 3 + c]! * (1 - u) + gains[(bottom * CELLS + right) * 3 + c]! * u;
        data[i + c]! *= above * (1 - v) + below * v;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** Differences in tone, for a white surface. Up to the first one it is a cloud, and from the second one on it is a mark. */
const [CLOUD, MARK] = [6, 18];

/**
 * For new paint, glaze and clean metal: makes faint clouds weaker, because from close by they look like cloth or paper. What
 * differs clearly from the main tone stays: joints, chips, rust, letters, another colour.
 */
export function calm(ctx: OffscreenCanvasRenderingContext2D, amount: number): void {
  const { width: size } = ctx.canvas;
  const image = ctx.getImageData(0, 0, size, size);
  const { data } = image;
  // The most frequent tone, and not the mean, which rust or a pattern would pull away.
  const counts = [0, 1, 2].map(() => new Float32Array(256));
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) counts[c]![data[i + c]!]!++;
  const main = counts.map((count) => {
    const near = count.map((_, tone) => [-3, -2, -1, 0, 1, 2, 3].reduce((sum, step) => sum + (count[tone + step] ?? 0), 0));
    return near.indexOf(Math.max(...near));
  });
  const scale = Math.max(...main, 80) / 255;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i]! - main[0]!, data[i + 1]! - main[1]!, data[i + 2]! - main[2]!];
    const far = Math.max(Math.abs(r), Math.abs(g), Math.abs(b)) / scale;
    if (far >= MARK) continue;
    const t = Math.max((far - CLOUD) / (MARK - CLOUD), 0);
    const keep = 1 - amount * (1 - t * t * (3 - 2 * t));
    data[i] = main[0]! + r * keep;
    data[i + 1] = main[1]! + g * keep;
    data[i + 2] = main[2]! + b * keep;
  }
  ctx.putImageData(image, 0, 0);
}
