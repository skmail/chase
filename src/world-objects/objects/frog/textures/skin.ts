/** The skin of a frog: smooth and wet, grained, or with warts. Colours come from the corners of the mesh. */
import type { Pixel } from "../../../kit/draw.ts";
import { Known } from "../../../kit/known.ts";
import { drawing, noise } from "../../../kit/drawing.ts";

export const SKINS = ["smooth", "grained", "bumpy"] as const;
const rise = (a: number, b: number, t: number): number => {
  const u = Math.min(Math.max((t - a) / (b - a), 0), 1);
  return u * u * (3 - 2 * u);
};
const luck = (m: number, n: number) => Math.abs(Math.sin(m * 127.1 + n * 311.7) * 43758.5) % 1;
/** Of each grain: its place in its cell, its radius, how high it is, and its own tone. */
const grainsOf = (count: number) => new Known(count, count, 5, (a, b) => [0.25 + 0.5 * luck(b, a + 3), 0.25 + 0.5 * luck(a + 5, b), 0.34 + 0.3 * luck(a, b), 0.6 + 0.4 * luck(a, b + 9), luck(a + 2, b)]);
const [SMALL, LARGE] = [78, 21];
const [smallGrains, largeGrains] = [grainsOf(SMALL), grainsOf(LARGE)];
/** Round grains beside each other: their height, and their own tone. */
function grains(x: number, y: number, count: number, all: Known): readonly [height: number, id: number] {
  const [u, v] = [(x / 1024) * count, (y / 1024) * count];
  const [left, top] = [Math.floor(u) - 1, Math.floor(v) - 1];
  const { values } = all;
  let [high, id] = [0, 0.5];
  for (let m = left; m <= left + 2; m++) for (let n = top; n <= top + 2; n++) {
    const at = all.at(((m % count) + count) % count, ((n % count) + count) % count);
    const [dx, dy, r] = [u - m - values[at]!, v - n - values[at + 1]!, values[at + 2]!];
    if (Math.abs(dx) >= r || Math.abs(dy) >= r) continue;
    const far = Math.hypot(dx, dy) / r;
    const own = Math.sqrt(Math.max(1 - far * far, 0)) * values[at + 3]!;
    if (own > high) [high, id] = [own, values[at + 4]!];
  }
  return [high, id];
}

export const frogPixel: Pixel = (x, y, noise, [r, g, b], vars) => {
  const { kind = 0, grain = 0.5 } = vars as Record<string, number>;
  const cloud = noise.fbm(x, y, { across: 6, up: 6, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 190, up: 190, octaves: 2 });
  const [small, id] = grains(x, y, SMALL, smallGrains);
  const [large, own] = kind === 2 ? grains(x, y, LARGE, largeGrains) : [0, 0.5];
  const amount = grain * (kind === 0 ? 0.35 : 1);
  const light = 1 + cloud * 0.07 + fine * 0.05 + amount * (0.12 * (small - 0.45) + 0.08 * (id - 0.5)) + grain * (kind === 2 ? 0.16 * rise(0, 0.6, large) + 0.1 * (own - 0.5) - 0.06 : 0);
  return [r * light, g * light, b * light, Math.min(Math.max(0.3 + cloud * 0.11 + amount * 0.22 * small + grain * 0.42 * large + fine * 0.04, 0.02), 0.98)];
};
/** Wet and even: eyes, webs and the sac. */
export const wetPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const light = noise.fbm(x, y, { across: 14, up: 14, octaves: 3 }).times(0.05).plus(1);
  return [r.times(light), g.times(light), b.times(light), noise.fbm(x, y, { across: 40, up: 40, octaves: 2 }).times(0.08).plus(0.5)];
});
