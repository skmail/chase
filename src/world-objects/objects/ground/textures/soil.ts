/** Bare soil: earth, mud, dry cracked earth and ash. */
import type { Draw, Pixel } from "../../../kit/draw.ts";
import { once, stoneAt, stoneBed } from "./laid.ts";
import { drawing, noise, num } from "../../../kit/drawing.ts";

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
export const cracked = drawing(({ x, y, base: [r, g, b] }) => {
  const grain = noise.fbm(x, y, { across: 60, up: 60, octaves: 4 });
  const clouds = noise.fbm(x, y, { across: 6, up: 6, octaves: 3 });
  const [wx, wy] = [x.plus(noise.fbm(x, y, { across: 15, up: 15, octaves: 5 }).times(26)), y.plus(noise.fbm(x.plus(500), y, { across: 15, up: 15, octaves: 5 }).times(26))];
  const large = noise.cells(wx, wy, 7, 7);
  const small = noise.cells(wx.plus(200), wy.plus(70), 15, 15);
  // Each crack opened by another amount.
  const wide = noise.fbm(x, y.plus(300), { across: 9, up: 9, octaves: 3 }).soft(-0.35, 0.5).times(0.075).plus(0.018);
  const gap = num(1).minus(large.edge.soft(wide.times(0.35), wide.times(1.6)));
  // Second cracks run through some of the plates only, and are thin.
  const hair = num(1).minus(small.edge.soft(0.015, 0.075)).times(noise.fbm(x.plus(800), y, { across: 8, up: 8, octaves: 2 }).soft(-0.15, 0.3)).times(0.6);
  const open = gap.max(hair);
  const curl = large.edge.soft(0.34, 0.06).times(0.1);
  const light = large.id.minus(0.5).times(0.07).plus(1).plus(clouds.times(0.08)).plus(grain.times(0.06)).plus(curl.times(0.45));
  const deep = num(1).minus(open.times(0.3));
  return [r.times(light).times(deep), g.times(light).times(deep).times(num(1).minus(open.times(0.03))), b.times(light).times(deep).times(num(1).minus(open.times(0.06))), curl.plus(0.72).plus(large.id.minus(0.5).times(0.07)).plus(clouds.times(0.05)).plus(grain.times(0.035)).minus(open.times(0.55))];
});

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
