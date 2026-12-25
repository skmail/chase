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

function lineOf(block: Float32Array): { middle: number[]; way: number[] } {
  const middle = [0, 0, 0, 0];
  for (let i = 0; i < 64; i++) middle[i & 3]! += block[i]! / 16;
  const [mr, mg, mb, ma] = middle as [number, number, number, number];
  let [wr, wg, wb, wa] = [1, 1, 1, 0];
  for (let turn = 0; turn < 6; turn++) {
    let [nr, ng, nb, na] = [0, 0, 0, 0];
    for (let i = 0; i < 64; i += 4) {
      const [r, g, b, a] = [block[i]! - mr, block[i + 1]! - mg, block[i + 2]! - mb, block[i + 3]! - ma];
      const far = r * wr + g * wg + b * wb + a * wa;
      nr += far * r;
      ng += far * g;
      nb += far * b;
      na += far * a;
    }
    const length = Math.sqrt(nr * nr + ng * ng + nb * nb + na * na);
    if (length < 1e-6) break;
    [wr, wg, wb, wa] = [nr / length, ng / length, nb / length, na / length];
  }
  return { middle, way: [wr, wg, wb, wa] };
}

/** An end of the line with 7 bits for each channel and one shared lowest bit. */
function endOf(wanted: number[]): { sevens: number[]; shared: number; full: number[] } {
  const tries = [0, 1].map((shared) => {
    const sevens = wanted.map((value) => Math.min(Math.max(Math.round((value - shared) / 2), 0), 127));
    const full = sevens.map((seven) => seven * 2 + shared);
    return { sevens, shared, full, error: full.reduce((sum, value, k) => sum + (value - wanted[k]!) ** 2, 0) };
  });
  return tries[0]!.error <= tries[1]!.error ? tries[0]! : tries[1]!;
}

function oneLine(block: Float32Array, out: Uint8Array, to: number): void {
  const { middle, way } = lineOf(block);
  let [low, high] = [Infinity, -Infinity];
  for (let i = 0; i < 16; i++) {
    let far = 0;
    for (let k = 0; k < 4; k++) far += (block[i * 4 + k]! - middle[k]!) * way[k]!;
    low = Math.min(low, far);
    high = Math.max(high, far);
  }
  let [start, end] = [low, high].map((far) => endOf(middle.map((value, k) => value + far * way[k]!))) as [ReturnType<typeof endOf>, ReturnType<typeof endOf>];
  const span = end.full.map((value, k) => value - start.full[k]!);
  const square = span.reduce((sum, value) => sum + value * value, 0) || 1;
  let steps = Array.from({ length: 16 }, (_, i) => {
    const far = span.reduce((sum, value, k) => sum + value * (block[i * 4 + k]! - start.full[k]!), 0) / square;
    const wanted = Math.min(Math.max(far, 0), 1) * 64;
    let best = 0;
    for (let s = 1; s < 16; s++) if (Math.abs(WEIGHTS[s]! - wanted) < Math.abs(WEIGHTS[best]! - wanted)) best = s;
    return best;
  });
  // The highest bit of the first step is not stored, so it must be 0.
  if (steps[0]! > 7) {
    [start, end] = [end, start];
    steps = steps.map((step) => 15 - step);
  }
  let bit = to * 8;
  const put = (value: number, count: number) => {
    for (let i = 0; i < count; i++, bit++) out[bit >> 3]! |= ((value >> i) & 1) << (bit & 7);
  };
  put(1 << 6, 7);
  for (let k = 0; k < 4; k++) {
    put(start.sevens[k]!, 7);
    put(end.sevens[k]!, 7);
  }
  put(start.shared, 1);
  put(end.shared, 1);
  steps.forEach((step, i) => put(step, i === 0 ? 3 : 4));
}
