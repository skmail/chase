import type { BakedObject, BakedTexture } from '../baked-file.ts';

/** Turns the pictures of a finished object from the blocks of desktop cards into those of phones, in place: a block is 4 by 4 points and has the same number of bytes in both. */

const TO_PHONE: Partial<Record<GPUTextureFormat, GPUTextureFormat>> = {
  'bc4-r-unorm': 'eac-r11unorm', 'bc5-rg-unorm': 'eac-rg11unorm', 'bc7-rgba-unorm': 'astc-4x4-unorm', 'bc7-rgba-unorm-srgb': 'astc-4x4-unorm-srgb',
};

/** The steps of an EAC block around its middle, in the 16 kinds of the format. */
const KINDS = [
  [-3, -6, -9, -15, 2, 5, 8, 14], [-3, -7, -10, -13, 2, 6, 9, 12], [-2, -5, -8, -13, 1, 4, 7, 12], [-2, -4, -6, -13, 1, 3, 5, 12],
  [-3, -6, -8, -12, 2, 5, 7, 11], [-3, -7, -9, -11, 2, 6, 8, 10], [-4, -7, -8, -11, 3, 6, 7, 10], [-3, -5, -8, -11, 2, 4, 7, 10],
  [-2, -6, -8, -10, 1, 5, 7, 9], [-2, -5, -8, -10, 1, 4, 7, 9], [-2, -4, -8, -10, 1, 3, 7, 9], [-2, -5, -7, -10, 1, 4, 6, 9],
  [-3, -4, -7, -10, 2, 3, 6, 9], [-1, -2, -3, -10, 0, 1, 2, 9], [-4, -6, -8, -9, 3, 5, 7, 8], [-3, -5, -7, -9, 2, 4, 6, 8],
] as const;
/** The kind and the step that change nothing. */
const STILL = { kind: 13, step: 4 };

const ramp = new Float64Array(8);
const codes = new Uint8Array(16);
const chosen = new Uint8Array(8);
const best = { error: 0, kind: 0, wide: 0, base: 0, steps: new Uint8Array(8) };

/** The eight values that a BC4 block can have, and which one each point has. */
function readOne(bytes: Uint8Array, at: number): void {
  const [first, second] = [bytes[at], bytes[at + 1]];
  [ramp[0], ramp[1]] = [first, second];
  for (let k = 2; k < 8; k++) ramp[k] = first > second ? ((8 - k) * first + (k - 1) * second) / 7 : first;
  for (let half = 0; half < 2; half++) {
    const o = at + 2 + half * 3;
    const bits = bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16);
    for (let i = 0; i < 8; i++) codes[half * 8 + i] = (bits >> (i * 3)) & 7;
  }
}

/** Tries one kind of steps for the eight values, and keeps it when it is the nearest up to now. */
function tryKind(kind: number, wide: number, base: number): void {
  const steps = KINDS[kind];
  let error = 0;
  for (let k = 0; k < 8 && error < best.error; k++) {
    let nearest = Infinity;
    for (let step = 0; step < 8; step++) {
      const away = Math.abs(Math.min(Math.max(base + steps[step] * wide, 0), 255) - ramp[k]);
      if (away < nearest) [nearest, chosen[k]] = [away, step];
    }
    error += nearest * nearest;
  }
  if (error >= best.error) return;
  [best.error, best.kind, best.wide, best.base] = [error, kind, wide, base];
  best.steps.set(chosen);
}

/**
 * The best block for each pair of end values, found when the first block has them: the search takes thousands of steps, and a picture has the same few pairs
 * again and again. Three bytes for each pair, the first two as in the block and the last one 1 when it is known, and its eight steps with three bits each.
 */
const known = { heads: new Uint8Array(3 << 16), steps: new Uint32Array(1 << 16) };
function learn(pair: number): void {
  const [high, low] = [Math.max(ramp[0], ramp[1]), Math.min(ramp[0], ramp[1])];
  best.error = Infinity;
  if (high === low) {
    [best.kind, best.wide, best.base] = [STILL.kind, 1, high];
    best.steps.fill(STILL.step);
  } else for (let kind = 0; kind < 16; kind++) {
    const [least, most] = [KINDS[kind][3], KINDS[kind][7]];
    const exact = (high - low) / (most - least);
    for (const wide of [Math.floor(exact), Math.ceil(exact)]) if (wide > 0 && wide < 16) tryKind(kind, wide, Math.min(Math.max(Math.round((high + low - (most + least) * wide) / 2), 0), 255));
  }
  known.heads.set([best.base, (best.wide << 4) | best.kind, 1], pair * 3);
  known.steps[pair] = best.steps.reduce((all, step, k) => all | (step << (k * 3)), 0);
}

/** BC4 into EAC: one channel in 8 bytes. */
function oneChannel(bytes: Uint8Array, at: number): void {
  readOne(bytes, at);
  const pair = (bytes[at] << 8) | bytes[at + 1];
  if (known.heads[pair * 3 + 2] === 0) learn(pair);
  const steps = known.steps[pair];
  bytes[at] = known.heads[pair * 3];
  bytes[at + 1] = known.heads[pair * 3 + 1];
  bytes.fill(0, at + 2, at + 8);
  // The points go down each column, and the highest bit comes first.
  for (let i = 0; i < 16; i++) {
    const step = (steps >> (codes[(i & 3) * 4 + (i >> 2)] * 3)) & 7;
    for (let b = 0; b < 3; b++) if ((step >> (2 - b)) & 1) { const bit = i * 3 + b; bytes[at + 2 + (bit >> 3)] |= 128 >> (bit & 7); }
  }
}

/** ASTC keeps the ends of the line of colours in bits with a rest of three. `bits` for each value, and `scale` and `spread` of the format for it. */
interface Ends { mode: number; values: number; bits: number; code: Uint8Array; value: Uint8Array }

/** For each value from 0 to 255 the nearest code, and the value that the card makes of it. */
function endsOf(mode: number, values: number, bits: number, scale: number, spread: (high: number) => number): Ends {
  const made = Array.from({ length: 3 << bits }, (_, code) => {
    const low = code & 1 ? 511 : 0;
    const whole = ((code >> bits) * scale + spread((code >> 1) & ((1 << (bits - 1)) - 1))) ^ low;
    return (low & 128) | (whole >> 2);
  });
  const code = Uint8Array.from({ length: 256 }, (_, wanted) => made.reduce((nearest, value, k) => (Math.abs(value - wanted) < Math.abs(made[nearest] - wanted) ? k : nearest), 0));
  return { mode, values, bits, code, value: code.map((one) => made[one]) };
}
/** Four channels in 48 steps, and three in 192 steps for a block that nothing shines through. */
const CLEAR = endsOf(12, 8, 4, 22, (high) => (high << 6) | high);
const FULL = endsOf(8, 6, 6, 5, (high) => (high << 4) | (high >> 4));

/** Five numbers from 0 to 2 in 8 bits, as the format unpacks them. */
function threesOf(packed: number): number[] {
  const isTop = ((packed >> 2) & 7) === 7;
  const [middle, last] = [(packed >> 5) & 3, packed >> 7];
  const c = isTop ? ((packed >> 5) << 2) | (packed & 3) : packed & 31;
  const upper = isTop ? [2, 2] : middle === 3 ? [last, 2] : [middle, last];
  if ((c & 3) === 3) return [lower(c >> 2), c >> 4, 2, ...upper];
  if (((c >> 2) & 3) === 3) return [c & 3, 2, 2, ...upper];
  return [lower(c), (c >> 2) & 3, c >> 4, ...upper];
}
/** Two bits of which the lower one counts only without the upper one. */
const lower = (two: number): number => (two & 2 ? 2 : two & 1);
const packs = new Uint8Array(243);
for (let packed = 255; packed >= 0; packed--) packs[threesOf(packed).reduce((sum, three, k) => sum + three * 3 ** k, 0)] = packed;
/** Where the bits of the packed threes go: behind each of the five values. */
const AFTER = [[0, 2], [2, 2], [4, 1], [5, 2], [7, 1]] as const;

const words = new Uint8Array(16);
let bitAt = 0;
function put(value: number, count: number): void {
  for (let i = 0; i < count; i++, bitAt++) if ((value >> i) & 1) words[bitAt >> 3] |= 1 << (bitAt & 7);
}
const ends = new Uint8Array(8);

/** Seven bits, or fewer, from any place of a block. */
const take = (bytes: Uint8Array, at: number, bit: number, count: number): number => (((bytes[at + (bit >> 3)] | (bytes[at + (bit >> 3) + 1] << 8)) >> (bit & 7)) & ((1 << count) - 1));

/** The steps lie at the end of the block, from the last bit back. The first one has a bit less in BC7. */
function putSteps(bytes: Uint8Array, at: number, isTurned: boolean): void {
  for (let i = 0; i < 16; i++) {
    const step = i === 0 ? take(bytes, at, 65, 3) : take(bytes, at, 64 + i * 4, 4);
    const own = isTurned ? 15 - step : step;
    for (let b = 0; b < 4; b++) if ((own >> b) & 1) { const place = 127 - (i * 4 + b); words[place >> 3] |= 1 << (place & 7); }
  }
}

/** BC7 with one line of colours and 16 steps, the only one that the library makes, into ASTC with the same line and steps. */
function color(bytes: Uint8Array, at: number): void {
  if ((bytes[at] & 127) !== 64) throw new Error('The library packs colours in another way now: src/game/objects/build/phone-pictures.ts must learn it.');
  for (let k = 0; k < 8; k++) ends[k] = (take(bytes, at, 7 + k * 7, 7) << 1) | take(bytes, at, 63 + (k & 1), 1);
  const form = ends[6] >= 254 && ends[7] >= 254 ? FULL : CLEAR;
  const sum = (from: number): number => form.value[ends[from]] + form.value[ends[from + 2]] + form.value[ends[from + 4]];
  // The brighter end comes second: the other order means another way to pack.
  const turned = sum(1) < sum(0) ? 1 : 0;
  words.fill(0);
  bitAt = 0;
  put(0x242, 11);
  put(0, 2);
  put(form.mode, 4);
  for (let first = 0; first < form.values; first += 5) {
    const count = Math.min(form.values - first, 5);
    let threes = 0;
    for (let k = count - 1; k >= 0; k--) threes = threes * 3 + (form.code[ends[(first + k) ^ turned]] >> form.bits);
    for (let k = 0; k < count; k++) {
      put(form.code[ends[(first + k) ^ turned]] & ((1 << form.bits) - 1), form.bits);
      put(packs[threes] >> AFTER[k][0], AFTER[k][1]);
    }
  }
  putSteps(bytes, at, turned === 1);
  bytes.set(words, at);
}

/** Every picture of an object, each one once: levels of detail share them. */
function* picturesOf({ head }: BakedObject): Generator<BakedTexture> {
  for (const { first, second, palette, cover } of Object.values(head.surfaces)) yield* [first, second, palette, ...(cover ? [cover] : [])];
  for (const { parts } of head.levels) for (const { pattern } of parts) if (pattern) yield pattern;
}

export function forPhones(made: BakedObject): BakedObject {
  const done = new Set<number>();
  for (const picture of picturesOf(made)) {
    const format = TO_PHONE[picture.format];
    if (!format) continue;
    const isColor = picture.format.startsWith('bc7');
    const step = isColor ? 16 : 8;
    for (const { blob: [start, length] } of picture.mips) {
      if (done.has(start)) continue;
      done.add(start);
      for (let at = start; at < start + length; at += step) if (isColor) color(made.bytes, at); else oneChannel(made.bytes, at);
    }
    picture.format = format;
  }
  return made;
}
