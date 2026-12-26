/** Bark of a branch: furrows between long plates, smooth grey skin with small ridges, or white birch with dark lines. */
import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";
import type { BarkKind } from "../parts/spec.ts";

const rise = (low: number, high: number, value: number) => {
  const t = Math.min(Math.max((value - low) / (high - low), 0), 1);
  return t * t * (3 - 2 * t);
};
const KINDS: readonly BarkKind[] = ["furrowed", "smooth", "birch"];

const barkPixel: Pixel = (x, y, noise, [r, g, b], vars) => {
  const [kind, depth, lichen] = [Number(vars.kind), Number(vars.furrows), Number(vars.lichen)];
  const wide = noise.fbm(x, y, { across: 4, up: 3, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 110, up: 50, octaves: 3 });
  let [height, light, red] = [0.6, 1 + wide * 0.1 + grain * 0.04, wide * 0.02];
  if (kind === 0) {
    // The trunk grew faster than its skin, so it tore into long ridges that part and meet again, and cross cracks cut them.
    const pull = noise.fbm(x + 90, y, { across: 8, up: 4, octaves: 3 }) * 34;
    const ridge = noise.fbm(x + pull, y, { across: 30, up: 6, octaves: 2 });
    const second = noise.fbm(x + pull * 1.4 + 300, y + 200, { across: 46, up: 13, octaves: 2 });
    const furrow = Math.max(1 - Math.abs(ridge) * 5.2, 0) * rise(-0.5, 0.15, second + wide * 0.4);
    const cut = Math.max(1 - Math.abs(second) * 6.5, 0) * 0.55;
    const flake = noise.fbm(x + pull * 0.5, y, { across: 62, up: 26, octaves: 3 });
    const deep = Math.max(furrow, cut);
    height = 0.7 - depth * deep * 0.52 + flake * 0.15 + Math.abs(ridge) * 0.2 * depth;
    light *= 1 - depth * deep * 0.3 + flake * 0.13 + Math.abs(ridge) * 0.12;
    red += deep * 0.035;
  } else {
    // Fine rings around the limb, and pores in short rows across it.
    const rings = noise.fbm(x, y, { across: 6, up: 70, octaves: 3 });
    const pore = noise.cells(x, y, kind === 1 ? 26 : 9, kind === 1 ? 46 : 26);
    const dash = (1 - rise(0.05, 0.2, Math.abs(pore.edge - 0.62))) * rise(0.52, 0.6, pore.id);
    height += rings * 0.1 + grain * 0.05 + dash * (kind === 1 ? 0.14 : -0.1);
    light *= 1 + rings * 0.05 + (kind === 1 ? dash * 0.16 : 0);
    if (kind === 2) {
      const line = rise(0.3, 0.42, noise.fbm(x + 500, y, { across: 7, up: 34, octaves: 3 }));
      const scar = rise(0.36, 0.5, noise.fbm(x, y + 200, { across: 5, up: 7, octaves: 4 }));
      const dark = Math.max(line * 0.8, scar, dash * 0.5);
      light *= 1 - dark * 0.72;
      height -= dark * 0.16 * depth + scar * noise.ridged(x, y, { across: 30, up: 16, octaves: 2 }) * 0.2 * depth;
    } else {
      const crack = rise(0.72, 0.95, noise.ridged(x, y, { across: 16, up: 4, octaves: 3 }));
      height -= crack * 0.3 * depth;
      light *= 1 - crack * 0.24 * depth;
    }
  }
  const color: [number, number, number] = [r * light * (1 + red), g * light, b * light * (1 - red)];
  if (lichen < 0.02) return [...color, height];
  // Crusts of lichen: pale grey green with a lighter rim, and never in the furrows.
  const crust = noise.fbm(x + 640, y + 130, { across: 7, up: 7, octaves: 5 }) + noise.cells(x, y, 13, 13).edge * 0.3;
  const from = 0.62 - lichen * 0.62;
  const on = rise(from, from + 0.07, crust) * rise(0.42, 0.55, height);
  const pale = 0.9 + rise(from + 0.14, from, crust) * 0.14 + grain * 0.1;
  const over = (value: number, to: number) => value + (to * pale - value) * on * 0.82;
  return [over(color[0], 150), over(color[1], 156), over(color[2], 132), height + on * (0.1 + grain * 0.12)];
};
const none = () => {};
const tenth = (value: number) => Math.round(value * 10) / 10;
export const barkTexture = (kind: BarkKind, furrows: number, lichen: number, size: number): TextureSpec => ({
  metres: 0.24 * size, reliefDepth: 0.0062 * size, pixel: barkPixel, draw: none, relief: none, tuning: { wear: 0.6 },
  vars: { kind: KINDS.indexOf(kind), furrows: tenth(furrows), lichen: tenth(lichen) },
});
