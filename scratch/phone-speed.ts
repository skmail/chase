// How long the change into the pictures of phones takes, and how far the heights move: node scratch/phone-speed.ts [id ...]
import { readFileSync } from 'node:fs';
import { FILM_NEEDS } from '../src/game/world/needs.ts';
import { forPhones } from '../src/game/objects/build/phone-pictures.ts';
import { unpackBaked } from '../src/game/objects/baked-file.ts';

const KINDS = [
  [-3, -6, -9, -15, 2, 5, 8, 14], [-3, -7, -10, -13, 2, 6, 9, 12], [-2, -5, -8, -13, 1, 4, 7, 12], [-2, -4, -6, -13, 1, 3, 5, 12], [-3, -6, -8, -12, 2, 5, 7, 11], [-3, -7, -9, -11, 2, 6, 8, 10], [-4, -7, -8, -11, 3, 6, 7, 10], [-3, -5, -8, -11, 2, 4, 7, 10],
  [-2, -6, -8, -10, 1, 5, 7, 9], [-2, -5, -8, -10, 1, 4, 7, 9], [-2, -4, -8, -10, 1, 3, 7, 9], [-2, -5, -7, -10, 1, 4, 6, 9], [-3, -4, -7, -10, 2, 3, 6, 9], [-1, -2, -3, -10, 0, 1, 2, 9], [-4, -6, -8, -9, 3, 5, 7, 8], [-3, -5, -7, -9, 2, 4, 6, 8],
];
const bc4 = (b: Uint8Array, at: number): number[] => {
  const [p, q] = [b[at], b[at + 1]];
  const ramp = Array.from({ length: 8 }, (_, k) => (k === 0 ? p : k === 1 ? q : p > q ? ((8 - k) * p + (k - 1) * q) / 7 : k === 6 ? 0 : k === 7 ? 255 : ((6 - k) * p + (k - 1) * q) / 5));
  return Array.from({ length: 16 }, (_, i) => { let v = 0; for (let k = 0; k < 3; k++) { const bit = 16 + i * 3 + k; v |= ((b[at + (bit >> 3)] >> (bit & 7)) & 1) << k; } return ramp[v]; });
};
const eac = (b: Uint8Array, at: number): number[] => {
  const [base, wide, kind] = [b[at], b[at + 1] >> 4, b[at + 1] & 15];
  return Array.from({ length: 16 }, (_, i) => { const n = (i & 3) * 4 + (i >> 2); let v = 0; for (let k = 0; k < 3; k++) { const bit = 16 + n * 3 + k; v = (v << 1) | ((b[at + (bit >> 3)] >> (7 - (bit & 7))) & 1); } return Math.min(Math.max(base + KINDS[kind][v] * wide, 0), 255); });
};
const manifest = JSON.parse(readFileSync('.baked/manifest.json', 'utf8')) as Record<string, string>;
const ids = process.argv.length > 2 ? process.argv.slice(2) : [...FILM_NEEDS];
let [all, sum, points, most] = [0, 0, 0, 0];
for (const id of ids) {
  const { head, bytes } = await unpackBaked(new Uint8Array(readFileSync(`.baked/${manifest[id]}`)));
  const before = bytes.slice();
  const heights = Object.values(head.surfaces).flatMap(({ first, second, palette, cover }) => [first, second, palette, ...(cover ? [cover] : [])]).filter(({ format }) => /^bc[45]/.test(format)).flatMap(({ mips }) => mips.map(({ blob }) => blob));
  const start = performance.now();
  forPhones({ head, bytes });
  const took = performance.now() - start;
  all += took;
  for (const [from, length] of heights) for (let at = from; at < from + length; at += 8 * 7) { const [a, b] = [bc4(before, at), eac(bytes, at)]; for (let i = 0; i < 16; i++) { const away = Math.abs(a[i] - b[i]); sum += away * away; points++; most = Math.max(most, away); } }
  console.log(id, `${took.toFixed(0)} ms, ${(bytes.length / 2 ** 20).toFixed(1)} MB`);
}
console.log(`all ${(all / 1000).toFixed(2)} s, heights differ by ${Math.sqrt(sum / points).toFixed(3)} of 255, at most ${most.toFixed(1)}`);
