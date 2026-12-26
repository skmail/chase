/** The pictures on the cards: leaves one under the other, and heads one under the other. */
import type { Pixel, TextureVars } from "../../../kit/draw.ts";
import { createRng } from "../../../kit/rng.ts";
import { pressed, pressedPixel } from "../../../kit/spray.ts";
import { HAIR, type TextureSpec } from "../../../kit/texture.ts";
import { KIND_NAMES, KINDS } from "../parts/kinds.ts";
import { pressHead } from "../parts/press.ts";
import { drawing, noise, num, type Num, pick, when } from "../../../kit/drawing.ts";

/** Leaves have an eighth of the picture each, and the last ones are old. Heads have a quarter. */
export const OLD_ROW = 6;
const HEAD_ROWS = 4;
const ROW = 128;
const FILL = 0.84;
/** Around a leaf, so that no edge is cut. */
export const MARGIN = 0.12;
const smooth = (t: number) => {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * (3 - 2 * x);
};
const smoothDrawn = (t: Num) => {
  const x = t.clamp();
  return x.times(x).times(num(3).minus(x.times(2)));
};

/** Width of a leaf along its length: `foot` where it begins, and a long soft point. */
export const bladeAt = (t: number, foot: number) => (foot + (1 - foot) * smooth(t / 0.2)) * (t < 0.4 ? 1 : 1 - ((t - 0.4) / 0.6) ** 1.8);
const bladeAtDrawn = (t: Num, foot: Num) => foot.plus(num(1).minus(foot).times(smoothDrawn(t.over(0.2)))).times(when(t.below(0.4), 1, num(1).minus(t.minus(0.4).over(0.6).pow(1.8))));
/** Place in the picture, in metres, for a point of a leaf. */
export const leafPlace = (metres: number, row: number, foot: number) => (t: number, side: number) =>
  [t * metres, metres * (1 - (row + 0.5) / 8 + (side * FILL * (bladeAt(t, foot) + MARGIN)) / 16)] as const;
export const headPlace = (metres: number, row: number, widthAt: (t: number) => number) => (t: number, side: number) =>
  [t * metres, metres * (1 - ((row % HEAD_ROWS) + 0.5) / HEAD_ROWS + (side * widthAt(t)) / HEAD_ROWS / 2)] as const;

const picture = drawing(({ x, y, base, setting }) => {
  const [r, g, b] = base;
  const row = y.over(ROW).floor();
  const t = x.over(1024);
  const old = when(row.below(OLD_ROW).not(), 1, 0);
  // A leaf is never quite even: its edges wave a little, and an old one is torn.
  const wave = noise.fbm(x, row.times(200).plus(when(y.rest(ROW).above(64), 90, 30)), { across: 9, up: 9, octaves: 2 });
  const half = bladeAtDrawn(t, setting("foot")).times((ROW / 2) * FILL).times(wave.times(old.times(0.12).plus(0.05)).plus(1));
  const s = y.minus(row.plus(0.5).times(ROW)).over(half.max(0.5));
  // Its tip gets thin and then fades, so nothing of one point's width is left.
  const cover = num(1).minus(s.abs()).times(half).plus(0.5).clamp().times(smoothDrawn(num(1).minus(t).over(0.05)));
  const isEarly1 = cover.below(0.02);
const early1: readonly [Num, Num, Num, Num] = [r, g, b, num(0)];
  const lines = noise.fbm(x, y, { across: 3, up: 230, octaves: 2 });
  const cloud = noise.fbm(x, y, { across: 7, up: 26, octaves: 3 });
  const rib = smoothDrawn(num(1).minus(s.abs().times(half).over(num(1).minus(t).times(5).plus(3.2))));
  const veins = s.abs().times(Math.PI).times(9).cos().times(smoothDrawn(half.minus(14).over(26)));
  const light = cloud.times(0.09).plus(1).plus(lines.times(0.1)).plus(veins.times(0.028)).plus(rib.times(0.13)).minus(smoothDrawn(s.abs().minus(0.7).over(0.3)).times(0.07));
  // Dry from the tip, and in long stripes from there.
  const tips = setting("tips").times(old.times(0.6).plus(0.55).plus(row.times(3).rest(5).times(0.08)));
  const dry = smoothDrawn(t.minus(1).plus(tips.times(0.55)).plus(lines.times(0.1)).plus(cloud.times(0.12)).over(0.16)).times(0.85);
  const straw = [172, 153, 110];
  const part = (value: Num, i: number) => value.plus(num(straw[i]!).minus(value).times(dry)).plus(rib.times((i === 2 ? 2 : 12))).times(light);
  const height = rib.times(0.3).plus(0.52).plus(veins.times(0.1)).plus(lines.times(0.1)).minus(s.abs().times(0.12));
  return pick(isEarly1, early1, [part(r, 0), part(g, 1), part(b, 2), when(cover.above(0.999), height.clamp(0.3, 1), cover.times(HAIR).over(255))]);
});
const nothing = () => {};
export const leafTexture = (metres: number, vars: TextureVars): TextureSpec => ({
  metres, reliefDepth: metres * 0.0035, strands: "leaves", vars, pixel: picture, draw: nothing, relief: nothing, tuning: { wear: 0.12, gaps: 0.3 },
});

const heads: Pixel = (x, y, noise, base, vars) => {
  const { head, headWide } = KINDS[KIND_NAMES[vars.kind as number]!];
  return pressedPixel(
    pressed("reed heads", vars, 1, HEAD_ROWS, (row) => pressHead(head, 0.97, Math.min(headWide, 0.24 / 0.97), [vars.red as number, vars.green as number, vars.blue as number], createRng(11 + row))),
    x, y, noise, base
  );
};
export const headTexture = (metres: number, vars: TextureVars): TextureSpec => ({
  metres, reliefDepth: metres * 0.004, strands: "leaves", vars, pixel: heads, draw: nothing, relief: nothing, tuning: { wear: 0.12, gaps: 0.3 },
});

/** Leaf skin for styles without cut-out pictures, along the leaf. */
const plain = drawing(({ x, y, base: [r, g, b] }) => {
  const lines = noise.fbm(x, y, { across: 4, up: 110, octaves: 2 });
  const light = lines.times(0.13).plus(1).plus(noise.fbm(x, y, { across: 8, up: 8, octaves: 3 }).times(0.08));
  return [r.times(light), g.times(light), b.times(light), lines.times(0.3).plus(0.5)];
});
export const plainTexture: TextureSpec = { metres: 0.3, reliefDepth: 0.0008, pixel: plain, draw: nothing, relief: nothing };
