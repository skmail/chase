/**
 * Strong noise over a whole surface reads as speckle, not as a material. So the grain is laid down softly, and what stands
 * out stays as it was drawn: the spots of a coat, printed letters, a painted door, and everything that is cut deep.
 */

/** The least that is left of a strong grain. */
const SOFT = 0.4;
/** The mean difference from the surroundings, of 255, that looks calm. An even surface, such as glaze, stays as it is. */
const CALM = 4;
/** Fields across a tile. Each point is compared with the mean of the fields around it. */
const FIELDS = 8;
/** From this much higher or lower than its surroundings on, a place is a form and not grain: a joint, a crack, a nail. */
const DEPTH = [22, 60] as const;
/** The same for the colour: the edge of a spot or of a letter. */
const TONE = [45, 95] as const;
const isForm = (value: number, [from, sure]: readonly [number, number]) => Math.min(Math.max((Math.abs(value) - from) / (sure - from), 0), 1);
const CHANNELS = 4;

/** The mean colour and height of every field. */
export function meansOf(colors: Uint8ClampedArray, heights: Float32Array, size: number, fields: number): Float32Array {
  const means = new Float32Array(fields * fields * CHANNELS);
  const wide = size / fields;
  for (let y = 0, i = 0; y < size; y++) {
    const row = Math.floor(y / wide) * fields;
    for (let x = 0; x < size; x++, i++) {
      const at = (row + Math.floor(x / wide)) * CHANNELS;
      for (let c = 0; c < 3; c++) means[at + c]! += colors[i * 4 + c]!;
      means[at + 3]! += heights[i]!;
    }
  }
  for (let i = 0; i < means.length; i++) means[i]! /= wide * wide;
  return means;
}

/**
 * The means of the fields around every point, without a step between two fields. They go on over the edge, because the tile repeats.
 * Gives one row at a time: the four channels of each point.
 */
export function surroundings(means: Float32Array, size: number, fields: number): (y: number) => Float64Array {
  const places = Array.from({ length: size }, (_, x) => {
    const at = ((x + 0.5) / size) * fields - 0.5;
    const from = Math.floor(at);
    return { from: (from + fields) % fields, to: (from + 1) % fields, share: at - from };
  });
  /** Between two rows of fields only the share changes, so the two rows are kept. */
  const across = (field: number) => {
    const out = new Float64Array(size * CHANNELS);
    for (let x = 0, i = 0; x < size; x++) {
      const { from, to, share } = places[x]!;
      for (let c = 0; c < CHANNELS; c++, i++) {
        const [a, b] = [means[(field * fields + from) * CHANNELS + c]!, means[(field * fields + to) * CHANNELS + c]!];
        out[i] = a + (b - a) * share;
      }
    }
    return out;
  };
  let [above, below] = [new Float64Array(0), new Float64Array(0)];
  let field = -1;
  const row = new Float64Array(size * CHANNELS);
  return (y) => {
    const { from, to, share } = places[y]!;
    if (from !== field) {
      [above, below, field] = [across(from), across(to), from];
    }
    for (let i = 0; i < row.length; i++) row[i] = above[i]! + (below[i]! - above[i]!) * share;
    return row;
  };
}

/** Changes both in place. */
export function softenGrain(ctx: OffscreenCanvasRenderingContext2D, heights: Float32Array): void {
  const size = ctx.canvas.width;
  if (size < FIELDS * 4) return;
  const image = ctx.getImageData(0, 0, size, size);
  const colors = image.data;
  const nearOf = surroundings(meansOf(colors, heights, size, FIELDS), size, FIELDS);
  /** How much lighter a point is than what lies around it. `i` counts points, and `at` the channels of its row. */
  const toneAt = (near: Float64Array, i: number, at: number) => (colors[i * 4]! + colors[i * 4 + 1]! + colors[i * 4 + 2]! - near[at]! - near[at + 1]! - near[at + 2]!) / 3;
  let sum = 0;
  for (let y = 0; y < size; y += 4) {
    const near = nearOf(y);
    for (let x = 0; x < size; x += 4) sum += Math.abs(toneAt(near, y * size + x, x * CHANNELS));
  }
  const soft = Math.min(Math.max(CALM / (sum / (size / 4) ** 2 || 1), SOFT), 1);
  if (soft === 1) return;
  for (let y = 0, i = 0; y < size; y++) {
    const near = nearOf(y);
    for (let x = 0, at = 0; x < size; x++, i++, at += CHANNELS) {
      const height = near[at + 3]!;
      const kept = soft + (1 - soft) * Math.max(isForm(heights[i]! - height, DEPTH), isForm(toneAt(near, i, at), TONE));
      for (let c = 0; c < 3; c++) {
        const middle = near[at + c]!;
        colors[i * 4 + c] = middle + (colors[i * 4 + c]! - middle) * kept;
      }
      heights[i] = height + (heights[i]! - height) * kept;
    }
  }
  ctx.putImageData(image, 0, 0);
}
