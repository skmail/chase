/** Bare soil: earth, mud, dry cracked earth and ash. */
import type { Draw, Pixel } from "../../../kit/draw.ts";
import { once, stoneAt, stoneBed } from "./laid.ts";

/** Everything stands in the pixels, so nothing is drawn over them. */
export const nothing: Draw = () => undefined;

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

const crumbs = once(() => stoneBed({ sizes: [{ from: 9, to: 15, tries: 60 }, { from: 4, to: 8, tries: 900 }, { from: 1.8, to: 3.6, tries: 6500 }], broken: 0.45, crowded: 0.1, seed: 11 }));
/** Trodden earth: soft lumps, crumbs that lie half in it, and a few small stones. */
export const earth: Pixel = (x, y, noise, [r, g, b]) => {
  const lumps = noise.fbm(x, y, { across: 14, up: 14, octaves: 4 });
  const patch = noise.fbm(x + 300, y, { across: 5, up: 5, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 70, up: 70, octaves: 4 });
  const { height, inside, stone } = stoneAt(crumbs(), x, y, grain * 0.25);
  const bed = 0.4 + lumps * 0.3 + patch * 0.12 + grain * 0.05;
  let light = 1 + patch * 0.09 + lumps * 0.1 + grain * 0.07;
  let top = bed;
  let grey = 0;
  if (stone) {
    const isStone = stone.a > 8.6;
    const high = bed - 0.05 + height * (isStone ? 0.34 : 0.26) * smooth(0, 0.2, inside);
    if (high > bed) {
      top = high;
      light += (stone.id - 0.42) * 0.12;
      grey = isStone ? 0.55 : 0.08 * stone.hue;
    }
  }
  const pale = (r + g + b) / 3 * 1.14;
  return [(r + (pale - r) * grey) * light, (g + (pale - g) * grey) * light, (b + (pale * 0.95 - b) * grey) * light, top];
};

/** Wet, soft mud: it flows together, so only broad lobes, small pits of rain and a few smears are left. */
export const mud: Pixel = (x, y, noise, [r, g, b]) => {
  const bend = noise.fbm(x, y, { across: 4, up: 4, octaves: 2 }) * 60;
  const lobes = noise.fbm(x + bend, y - bend, { across: 9, up: 9, octaves: 3 });
  const folds = noise.ridged(x - bend, y + bend, { across: 7, up: 7, octaves: 2 });
  const grain = noise.fbm(x, y, { across: 52, up: 52, octaves: 4 });
  const { height, inside } = stoneAt(crumbs(), y, x, 0.12);
  const lump = height * 0.13 * smooth(0, 0.55, inside);
  const light = 1 + lobes * 0.13 + folds * 0.06 + grain * 0.07;
  const warm = 1 + lobes * 0.02;
  return [r * light * warm, g * light, b * light, 0.36 + lobes * 0.34 + folds * folds * 0.16 + grain * 0.05 + lump];
};

/** Clay that dried and shrank. The plates are a hand wide, their rims curl up a little, and dust lies in the gaps. */
export const cracked: Pixel = (x, y, noise, [r, g, b]) => {
  const grain = noise.fbm(x, y, { across: 60, up: 60, octaves: 4 });
  const clouds = noise.fbm(x, y, { across: 6, up: 6, octaves: 3 });
  const [wx, wy] = [x + noise.fbm(x, y, { across: 15, up: 15, octaves: 5 }) * 26, y + noise.fbm(x + 500, y, { across: 15, up: 15, octaves: 5 }) * 26];
  const large = noise.cells(wx, wy, 7, 7);
  const small = noise.cells(wx + 200, wy + 70, 15, 15);
  // Each crack opened by another amount.
  const wide = 0.018 + 0.075 * smooth(-0.35, 0.5, noise.fbm(x, y + 300, { across: 9, up: 9, octaves: 3 }));
  const gap = 1 - smooth(wide * 0.35, wide * 1.6, large.edge);
  // Second cracks run through some of the plates only, and are thin.
  const hair = (1 - smooth(0.015, 0.075, small.edge)) * smooth(-0.15, 0.3, noise.fbm(x + 800, y, { across: 8, up: 8, octaves: 2 })) * 0.6;
  const open = Math.max(gap, hair);
  const curl = smooth(0.34, 0.06, large.edge) * 0.1;
  const light = 1 + (large.id - 0.5) * 0.07 + clouds * 0.08 + grain * 0.06 + curl * 0.45;
  const deep = 1 - open * 0.3;
  return [r * light * deep, g * light * deep * (1 - open * 0.03), b * light * deep * (1 - open * 0.06), 0.72 + curl + (large.id - 0.5) * 0.07 + clouds * 0.05 + grain * 0.035 - open * 0.55];
};

const cinders = once(() => stoneBed({ sizes: [{ from: 6, to: 12, tries: 130 }, { from: 2.2, to: 5, tries: 1500 }], broken: 0.8, crowded: 0, seed: 23 }));
/** Fine ash that settled in soft heaps, with some burnt crumbs in it. */
export const ash: Pixel = (x, y, noise, [r, g, b]) => {
  const heaps = noise.fbm(x, y, { across: 8, up: 8, octaves: 4 });
  const flakes = noise.fbm(x + 90, y, { across: 38, up: 38, octaves: 5 });
  const { height, inside, stone } = stoneAt(cinders(), x, y, flakes * 0.3);
  const bed = 0.42 + heaps * 0.36 + flakes * 0.1;
  const high = stone ? bed - 0.07 + height * 0.26 * smooth(0, 0.25, inside) : 0;
  const burnt = high > bed ? 0.03 + stone!.id * 0.12 : 0;
  const light = (1 + heaps * 0.1 + flakes * 0.08) * (1 - burnt);
  return [r * light, g * light, b * light, Math.max(bed, high)];
};
