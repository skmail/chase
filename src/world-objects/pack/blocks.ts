/** Encoders for the blocks that a graphics chip unpacks by itself: 4 by 4 points each. */

/** One channel in 8 bytes: two ends and 3 bits for each point. `at` gives the value of a point, 0 to 255. */
function oneChannel(values: ArrayLike<number>, out: Uint8Array, to: number): void {
  let [low, high] = [255, 0];
  for (let i = 0; i < 16; i++) {
    low = Math.min(low, values[i]!);
    high = Math.max(high, values[i]!);
  }
  low = Math.round(low);
  high = Math.round(high);
  out[to] = high;
  out[to + 1] = low;
  // Equal ends mean another mode, in which code 0 is still the first end.
  if (high === low) return void out.fill(0, to + 2, to + 8);
  let [bits, held, at] = [0, 0, to + 2];
  for (let i = 0; i < 16; i++) {
    const step = Math.min(Math.max(Math.round(((high - values[i]!) / (high - low)) * 7), 0), 7);
    bits |= (step === 0 ? 0 : step === 7 ? 1 : step + 1) << held;
    held += 3;
    while (held >= 8) {
      out[at++] = bits & 255;
      bits >>= 8;
      held -= 8;
    }
  }
}

/** Two channels in 16 bytes: BC5. */
export function encodeTwo(first: ArrayLike<number>, second: ArrayLike<number>, size: number): Uint8Array<ArrayBuffer> {
  const wide = Math.max(size, 4);
  const out = new Uint8Array((wide / 4) ** 2 * 16);
  const [a, b] = [new Float32Array(16), new Float32Array(16)];
  for (let y = 0, to = 0; y < wide; y += 4) for (let x = 0; x < wide; x += 4, to += 16) {
    for (let i = 0; i < 16; i++) {
      const from = ((y + (i >> 2)) % size) * size + ((x + (i & 3)) % size);
      a[i] = first[from]!;
      b[i] = second[from]!;
    }
    oneChannel(a, out, to);
    oneChannel(b, out, to + 8);
  }
  return out;
}

const WEIGHTS = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];

/** One channel, half a byte for each point. */
export const encodeOne = (values: ArrayLike<number>, size: number): Uint8Array<ArrayBuffer> => encodeTwo(values, values, size).filter((_, i) => i % 16 < 8);

/** Colour in 16 bytes: BC7 in the mode with one line and 16 steps. `colors` has four bytes for each point. */
export function encodeColor(colors: ArrayLike<number>, size: number): Uint8Array<ArrayBuffer> {
  const wide = Math.max(size, 4);
  const out = new Uint8Array((wide / 4) ** 2 * 16);
  const block = new Float32Array(64);
  for (let y = 0, to = 0; y < wide; y += 4) for (let x = 0; x < wide; x += 4, to += 16) {
    for (let i = 0; i < 16; i++) {
      const from = (((y + (i >> 2)) % size) * size + ((x + (i & 3)) % size)) * 4;
      for (let k = 0; k < 4; k++) block[i * 4 + k] = colors[from + k]!;
    }
    oneLine(block, out, to);
  }
  return out;
}

// A picture has many thousand blocks, so all of this works in fixed places and makes no lists.
const middle = new Float64Array(4);
const way = new Float64Array(4);
const sum = new Float64Array(4);
/** The middle of the colours, and the way in which they differ most. */
function findLine(block: Float32Array): void {
  middle.fill(0);
  for (let i = 0; i < 64; i++) middle[i & 3]! += block[i]! / 16;
  way.fill(1);
  way[3] = 0;
  for (let turn = 0; turn < 6; turn++) {
    sum.fill(0);
    for (let i = 0; i < 64; i += 4) {
      const [r, g, b, a] = [block[i]! - middle[0]!, block[i + 1]! - middle[1]!, block[i + 2]! - middle[2]!, block[i + 3]! - middle[3]!];
      const far = r * way[0]! + g * way[1]! + b * way[2]! + a * way[3]!;
      sum[0]! += far * r;
      sum[1]! += far * g;
      sum[2]! += far * b;
      sum[3]! += far * a;
    }
    const length = Math.sqrt(sum[0]! * sum[0]! + sum[1]! * sum[1]! + sum[2]! * sum[2]! + sum[3]! * sum[3]!);
    if (length < 1e-6) break;
    for (let k = 0; k < 4; k++) way[k] = sum[k]! / length;
  }
}

const sevenOf = (wanted: number, shared: number) => Math.min(Math.max(Math.round((wanted - shared) / 2), 0), 127);
/** An end of the line with 7 bits for each channel, into `sevens`. Gives the lowest bit, which all four share. */
function findEnd(far: number, sevens: Int32Array): number {
  let [even, odd] = [0, 0];
  for (let k = 0; k < 4; k++) {
    const wanted = middle[k]! + far * way[k]!;
    even += (sevenOf(wanted, 0) * 2 - wanted) ** 2;
    odd += (sevenOf(wanted, 1) * 2 + 1 - wanted) ** 2;
  }
  const shared = even <= odd ? 0 : 1;
  for (let k = 0; k < 4; k++) sevens[k] = sevenOf(middle[k]! + far * way[k]!, shared);
  return shared;
}

/** The nearest of the 16 steps for each part of 64, in halves, because the middle between two steps can be one. A middle belongs to the lower step. */
const NEAREST = Uint8Array.from({ length: 129 }, (_, half) => WEIGHTS.reduce((best, weight, s) => (Math.abs(weight - half / 2) < Math.abs(WEIGHTS[best]! - half / 2) ? s : best), 0));
const stepOf = (wanted: number): number => {
  const step = NEAREST[Math.floor(wanted * 2)]!;
  return step < 15 && WEIGHTS[step + 1]! - wanted < wanted - WEIGHTS[step]! ? step + 1 : step;
};

const [first, last, steps, words] = [new Int32Array(4), new Int32Array(4), new Int32Array(16), new Uint32Array(4)];
/** Writes the lowest `count` bits of a value at `bit` of the block. */
function put(value: number, bit: number, count: number): void {
  const at = bit >> 5;
  words[at]! |= value << (bit & 31);
  if ((bit & 31) + count > 32) words[at + 1]! |= value >>> (32 - (bit & 31));
}

function oneLine(block: Float32Array, out: Uint8Array, to: number): void {
  findLine(block);
  let [low, high] = [Infinity, -Infinity];
  for (let i = 0; i < 64; i += 4) {
    const far = (block[i]! - middle[0]!) * way[0]! + (block[i + 1]! - middle[1]!) * way[1]! + (block[i + 2]! - middle[2]!) * way[2]! + (block[i + 3]! - middle[3]!) * way[3]!;
    low = Math.min(low, far);
    high = Math.max(high, far);
  }
  const [a, b] = [findEnd(low, first), findEnd(high, last)];
  let square = 0;
  for (let k = 0; k < 4; k++) square += ((last[k]! - first[k]!) * 2 + b - a) ** 2;
  for (let i = 0; i < 16; i++) {
    let far = 0;
    for (let k = 0; k < 4; k++) far += ((last[k]! - first[k]!) * 2 + b - a) * (block[i * 4 + k]! - first[k]! * 2 - a);
    steps[i] = stepOf(Math.min(Math.max(far / (square || 1), 0), 1) * 64);
  }
  // The highest bit of the first step is not stored, so it must be 0.
  const isTurned = steps[0]! > 7;
  const [start, end] = isTurned ? [last, first] : [first, last];
  words.fill(0);
  put(1 << 6, 0, 7);
  for (let k = 0; k < 4; k++) {
    put(start[k]!, 7 + k * 14, 7);
    put(end[k]!, 14 + k * 14, 7);
  }
  put(isTurned ? b : a, 63, 1);
  put(isTurned ? a : b, 64, 1);
  for (let i = 0; i < 16; i++) put(isTurned ? 15 - steps[i]! : steps[i]!, i === 0 ? 65 : 64 + i * 4, i === 0 ? 3 : 4);
  for (let i = 0; i < 16; i++) out[to + i] = words[i >> 2]! >>> ((i & 3) * 8);
}
