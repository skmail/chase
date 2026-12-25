/**
 * A painted surface in a small form: for each point its place in a palette of 256 colours, and its height, in blocks that the graphics card reads by
 * itself. A second, much smaller picture says where the hue is another one. A print with many hues keeps its real colours, and the first
 * picture has only the height. Hair and leaves have one more picture that says how much is covered. The reader is in reader.ts.
 */
import { encodeColor, encodeOne, encodeTwo } from "./blocks.ts";
import type { Heights } from "../kit/texture.ts";

/** One picture with all its smaller copies, the largest one first. */
export interface Blocks {
  size: number;
  levels: Uint8Array<ArrayBuffer>[];
}
export interface PackedMaps {
  /** Two channels: the place in the palette and the height. One channel with `isDirect`: the height. */
  first: Blocks;
  /** How much more red, green and blue there is, or the real colours with `isDirect`. */
  second: Blocks;
  palette: Uint8Array<ArrayBuffer>;
  /** How much is covered, only with hair or leaves. */
  cover: Blocks | null;
  isDirect: boolean;
  steep: number;
  /** How strong the relief of each smaller copy is, 1 for the largest one. */
  strengths: number[];
}
interface Level {
  size: number;
  /** Four numbers for each point, in linear light. The last one is how much is covered: 0 in a hole, 1 without holes. */
  color: Float32Array<ArrayBuffer>;
  /** From 0 to 1. */
  height: Float32Array<ArrayBuffer>;
}

const toLight = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
/** Steps of the square root, because the dark colours need the finest ones. A power for each point would be most of the work. */
const SCREEN = Float32Array.from({ length: 4097 }, (_, i) => {
  const value = (i / 4096) ** 2;
  return value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
});
const toScreen = (value: number) => SCREEN[Math.round(Math.sqrt(Math.min(Math.max(value, 0), 1)) * 4096)]!;

function half(from: Float32Array<ArrayBuffer>, size: number, width: number): Float32Array<ArrayBuffer> {
  const side = size / 2;
  const to = new Float32Array(side * side * width);
  const [right, down] = [width, size * width];
  for (let y = 0, out = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const at = (y * 2 * size + x * 2) * width;
    for (let k = at; k < at + width; k++) to[out++] = (from[k]! + from[k + right]! + from[k + down]! + from[k + down + right]!) / 4;
  }
  return to;
}

/** A canvas gives a hole this alpha, so that its colour stays. */
const HOLE = 0.2;

/** The rows from the bottom to the top, as the graphics card reads them, and all smaller copies. */
function levelsOf(image: ImageData, { values }: Heights, hasHoles: boolean): Level[] {
  const size = image.width;
  const lights = Float32Array.from({ length: 256 }, (_, i) => toLight(i / 255));
  const first: Level = { size, color: new Float32Array(size * size * 4), height: new Float32Array(size * size) };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [from, to] = [(size - 1 - y) * size + x, y * size + x];
    first.height[to] = values[from]! / 255;
    for (let k = 0; k < 3; k++) first.color[to * 4 + k] = lights[image.data[from * 4 + k]!]!;
    first.color[to * 4 + 3] = hasHoles ? (image.data[from * 4 + 3]! / 255 - HOLE) / (1 - HOLE) : 1;
  }
  const levels = [first];
  for (let last = first; last.size > 1; levels.push(last)) {
    last = { size: last.size / 2, color: half(last.color, last.size, 4), height: half(last.height, last.size, 1) };
  }
  return levels;
}

function screenOf(values: Float32Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(values.length);
  for (let i = 0; i < out.length; i++) out[i] = (i & 3) < 3 ? Math.round(toScreen(values[i]!) * 255) : 255;
  return out;
}

/** The colours of a surface lie near one curve. This finds it: 256 colours, and for each point its place among them. */
function paletteOf(levels: readonly Level[]): { colors: Uint8Array<ArrayBuffer>; place: (color: Float32Array, i: number) => number } {
  // Colour as the screen shows it, because the eye judges the steps there. Every third point says enough about 256 colours.
  const { color } = levels[0]!;
  const count = Math.ceil(color.length / 4 / (color.length > 1 << 18 ? 3 : 1));
  const stride = (color.length > 1 << 18 ? 3 : 1) * 4;
  const seen = new Float32Array(count * 3);
  const middle = [0, 0, 0];
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
    seen[i * 3 + k] = toScreen(color[i * stride + k]!) * 255;
    middle[k]! += seen[i * 3 + k]! / count;
  }
  // How the three channels go together says the direction of the curve.
  const [mr, mg, mb] = middle as [number, number, number];
  let [rr, gg, bb, rg, rb, gb] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < count; i++) {
    const [r, g, b] = [seen[i * 3]! - mr, seen[i * 3 + 1]! - mg, seen[i * 3 + 2]! - mb];
    rr += r * r;
    gg += g * g;
    bb += b * b;
    rg += r * g;
    rb += r * b;
    gb += g * b;
  }
  let [wr, wg, wb] = [0.577, 0.577, 0.577];
  for (let turn = 0; turn < 24; turn++) {
    const [r, g, b] = [rr * wr + rg * wg + rb * wb, rg * wr + gg * wg + gb * wb, rb * wr + gb * wg + bb * wb];
    const length = Math.hypot(r, g, b) || 1;
    [wr, wg, wb] = [r / length, g / length, b / length];
  }
  const farOf = (r: number, g: number, b: number) => (r - mr) * wr + (g - mg) * wg + (b - mb) * wb;
  const fars = new Float32Array(count);
  for (let i = 0; i < count; i++) fars[i] = farOf(seen[i * 3]!, seen[i * 3 + 1]!, seen[i * 3 + 2]!);
  // A few stray points must not take the steps from all others.
  const sorted = fars.slice().sort();
  const [low, high] = [sorted[Math.floor(count * 0.0005)]!, sorted[Math.ceil(count * 0.9995) - 1]!];
  const by = 255 / (high - low || 1);
  const stepOf = (far: number) => Math.min(Math.max((far - low) * by, 0), 255);
  const sums = Array.from({ length: 256 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < count; i++) {
    const sum = sums[Math.round(stepOf(fars[i]!))]!;
    for (let k = 0; k < 3; k++) sum[k]! += seen[i * 3 + k]!;
    sum[3]!++;
  }
  const full = sums.flatMap((sum, i) => (sum[3]! > 0 ? [i] : []));
  const colors = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const [before, after] = [full.findLast((at) => at <= i) ?? full[0]!, full.find((at) => at >= i) ?? full.at(-1)!];
    const share = after === before ? 0 : (i - before) / (after - before);
    for (let k = 0; k < 3; k++) colors[i * 4 + k] = Math.round((sums[before]![k]! / sums[before]![3]!) * (1 - share) + (sums[after]![k]! / sums[after]![3]!) * share);
    colors[i * 4 + 3] = 255;
  }
  return { colors, place: (color, i) => stepOf(farOf(toScreen(color[i * 4]!) * 255, toScreen(color[i * 4 + 1]!) * 255, toScreen(color[i * 4 + 2]!) * 255)) };
}

/** How wrong the colour of a surface may be, in steps of 255: all points together, and the worst area of 8 by 8 points. A lamp or a word is small, and an average over everything hides it. */
const WRONG = 2.2;
const WORST = 10;
const AREA = 8;
interface Hue {
  side: number;
  ratio: Float32Array<ArrayBuffer>;
}
interface Seen {
  size: number;
  real: Float32Array<ArrayBuffer>;
  guess: Float32Array<ArrayBuffer>;
}

/** Whether the palette with this much more or less of red, green and blue looks like the real colours. Point by point, because the errors of an area can cancel each other out. */
function looksRight({ size, real, guess }: Seen, hue: Hue | null): boolean {
  const areas = (size / AREA) ** 2;
  const step = hue ? size / hue.side : AREA;
  const by = 85 / AREA ** 2;
  let all = 0;
  // Area by area, so a bad one ends the work at once.
  for (let top = 0; top < size; top += AREA) for (let left = 0; left < size; left += AREA) {
    let sum = 0;
    for (let y = top; y < top + AREA; y++) for (let x = left; x < left + AREA; x++) {
      const i = (y * size + x) * 4;
      if (hue) {
        const j = (Math.floor(y / step) * hue.side + Math.floor(x / step)) * 4;
        for (let k = 0; k < 3; k++) sum += Math.abs(toScreen(guess[i + k]! * hue.ratio[j + k]! * 2) - toScreen(real[i + k]!));
      } else for (let k = 0; k < 3; k++) sum += Math.abs(toScreen(guess[i + k]!) - toScreen(real[i + k]!));
    }
    if (sum * by >= WORST) return false;
    all += sum * by;
    if (all >= WRONG * areas) return false;
  }
  return true;
}

/** What the graphics card shows in the middle of four points: it mixes their places in the palette, and not their colours. */
function between({ size, color }: Level, places: Float32Array, lookUp: (places: Float32Array) => Float32Array<ArrayBuffer>): Seen {
  const [mixed, real] = [new Float32Array(places.length), new Float32Array(color.length)];
  for (let y = 0; y < size; y++) {
    const [row, next] = [y * size, ((y + 1) % size) * size];
    for (let x = 0; x < size; x++) {
      const beside = x + 1 === size ? 0 : x + 1;
      const [a, b, c, d] = [row + x, row + beside, next + x, next + beside];
      mixed[a] = (places[a]! + places[b]! + places[c]! + places[d]!) / 4;
      for (let k = 0; k < 3; k++) real[a * 4 + k] = (color[a * 4 + k]! + color[b * 4 + k]! + color[c * 4 + k]! + color[d * 4 + k]!) / 4;
    }
  }
  return { size, real, guess: lookUp(mixed) };
}

const ratioOf = ({ size, real, guess }: Seen): Hue => ({ side: size, ratio: real.map((value, i) => Math.min((value + 0.002) / (guess[i]! + 0.002) / 2, 1)) });

/**
 * What the palette cannot say, because a surface has more than one hue: how much more or less red, green and blue an area has. The eye sees light sharply and hue
 * softly, so a small picture is enough. The smallest one that is good enough is taken, or null when none is: then the surface is a print, and needs its real colours.
 */
function hueOf(levels: readonly Level[], places: readonly Float32Array[], colors: Uint8Array): readonly Hue[] | null {
  const light = Float32Array.from(colors, (value) => toLight(value / 255));
  const lookUp = (list: Float32Array) => {
    const found = new Float32Array(list.length * 4);
    for (let i = 0; i < list.length; i++) {
      const at = Math.round(list[i]!) * 4;
      for (let k = 0; k < 4; k++) found[i * 4 + k] = light[at + k]!;
    }
    return found;
  };
  const seen = levels.map(({ size, color }, i): Seen => ({ size, real: color, guess: lookUp(places[i]!) }));
  const judged = [...seen.filter(({ size }) => size >= 32), between(levels[0]!, places[0]!, lookUp)];
  if (judged.every((one) => looksRight(one, null))) return [];
  for (const parts of [8, 4]) {
    let { size, real, guess } = seen[0]!;
    for (const until = size / parts; size > until; size /= 2) [real, guess] = [half(real, size, 4), half(guess, size, 4)];
    // The smaller copies of the hue belong to copies of the palette with the same size, and repair exactly those.
    const hues = [ratioOf({ size, real, guess }), ...seen.filter((one) => one.size < size).map(ratioOf)];
    if (judged.every((one) => looksRight(one, hues.find(({ side }) => side <= one.size)!))) return hues;
  }
  return null;
}

/**
 * How strong the relief must be in each copy, so that it looks like a normal map from far away. The small copies of a normal map hold mean directions, and deep joints get
 * flat in them. The slope of a mean height keeps their full depth, which is too hard.
 */
function strengthsOf(levels: readonly Level[], steep: number): number[] {
  // As the shader does it: over both neighbours in the largest copy, and to the next one in the others.
  const slopesOf = ({ size, height }: Level, by: number, isLargest: boolean): Float32Array => {
    const slopes = new Float32Array(size * size * 2);
    for (let y = 0, i = 0; y < size; y++) {
      const [row, above, below] = [y * size, ((y + 1) % size) * size, ((y + size - 1) % size) * size];
      for (let x = 0; x < size; x++) {
        const [right, high] = [height[row + (x + 1 === size ? 0 : x + 1)]!, height[above + x]!];
        slopes[i++] = isLargest ? (height[row + (x === 0 ? size - 1 : x - 1)]! - right) * by : (height[row + x]! - right) * 2 * by;
        slopes[i++] = isLargest ? (height[below + x]! - high) * by : (height[row + x]! - high) * 2 * by;
      }
    }
    return slopes;
  };
  let { size } = levels[0]!;
  const own = slopesOf(levels[0]!, steep, true);
  let mean = new Float32Array(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    const [x, y] = [own[i * 2]!, own[i * 2 + 1]!];
    const long = 1 / Math.sqrt(x * x + y * y + 1);
    mean[i * 3] = x * long;
    mean[i * 3 + 1] = y * long;
    mean[i * 3 + 2] = long;
  }
  return levels.map((level, k) => {
    if (k === 0) return 1;
    mean = half(mean, size, 3);
    size /= 2;
    const slopes = slopesOf(level, steep / 2 ** k, false);
    let [both, square] = [0, 0];
    for (let i = 0; i < size * size; i++) for (const side of [0, 1]) {
      const slope = slopes[i * 2 + side]!;
      both += (slope * mean[i * 3 + side]!) / mean[i * 3 + 2]!;
      square += slope * slope;
    }
    return square > 1e-9 ? Math.min(Math.max(both / square, 0), 1) : 1;
  });
}

export function packMaps(image: ImageData, heights: Heights, hasHoles: boolean): PackedMaps {
  const levels = levelsOf(image, heights, hasHoles);
  const size = image.width;
  const { colors, place } = paletteOf(levels);
  const places = levels.map(({ height, color }) => {
    const list = new Float32Array(height.length);
    for (let i = 0; i < list.length; i++) list[i] = place(color, i);
    return list;
  });
  const high = levels.map(({ height }) => height.map((value) => value * 255));
  const hues = hueOf(levels, places, colors);
  const { steep } = heights;
  const strengths = strengthsOf(levels, steep);
  const cover = hasHoles ? { size, levels: levels.map((level) => encodeOne(Float32Array.from(level.height, (_, i) => level.color[i * 4 + 3]! * 255), level.size)) } : null;
  if (!hues) {
    const real = levels.map((level) => encodeColor(screenOf(level.color), level.size));
    return { first: { size, levels: levels.map((level, i) => encodeOne(high[i]!, level.size)) }, second: { size, levels: real }, palette: colors, cover, isDirect: true, steep, strengths };
  }
  const first = { size, levels: levels.map((level, i) => encodeTwo(places[i]!, high[i]!, level.size)) };
  // One hue everywhere: half of the range is no change.
  const used = hues.length > 0 ? hues : [{ side: 4, ratio: new Float32Array(64).fill(0.5) }];
  return { first, second: { size: used[0]!.side, levels: used.map(({ side, ratio }) => encodeColor(ratio.map((value) => value * 255), side)) }, palette: colors, cover, isDirect: false, steep, strengths };
}
