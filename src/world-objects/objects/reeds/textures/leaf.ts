/** The pictures on the cards: leaves one under the other, and heads one under the other. */
import type { Pixel, TextureVars } from "../../../kit/draw.ts";
import { createRng } from "../../../kit/rng.ts";
import { pressed, pressedPixel } from "../../../kit/spray.ts";
import { HAIR, type TextureSpec } from "../../../kit/texture.ts";
import { KIND_NAMES, KINDS } from "../parts/kinds.ts";
import { pressHead } from "../parts/press.ts";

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

/** Width of a leaf along its length: `foot` where it begins, and a long soft point. */
export const bladeAt = (t: number, foot: number) => (foot + (1 - foot) * smooth(t / 0.2)) * (t < 0.4 ? 1 : 1 - ((t - 0.4) / 0.6) ** 1.8);
/** Place in the picture, in metres, for a point of a leaf. */
export const leafPlace = (metres: number, row: number, foot: number) => (t: number, side: number) =>
  [t * metres, metres * (1 - (row + 0.5) / 8 + (side * FILL * (bladeAt(t, foot) + MARGIN)) / 16)] as const;
export const headPlace = (metres: number, row: number, widthAt: (t: number) => number) => (t: number, side: number) =>
  [t * metres, metres * (1 - ((row % HEAD_ROWS) + 0.5) / HEAD_ROWS + (side * widthAt(t)) / HEAD_ROWS / 2)] as const;

const picture: Pixel = (x, y, noise, base, vars) => {
  const [r, g, b] = base;
  const row = Math.floor(y / ROW);
  const t = x / 1024;
  const old = row >= OLD_ROW ? 1 : 0;
  // A leaf is never quite even: its edges wave a little, and an old one is torn.
  const wave = noise.fbm(x, row * 200 + (y % ROW > 64 ? 90 : 30), { across: 9, up: 9, octaves: 2 });
  const half = (ROW / 2) * FILL * bladeAt(t, vars.foot as number) * (1 + wave * (0.05 + old * 0.12));
  const s = (y - (row + 0.5) * ROW) / Math.max(half, 0.5);
  // Its tip gets thin and then fades, so nothing of one point's width is left.
  const cover = Math.min(Math.max((1 - Math.abs(s)) * half + 0.5, 0), 1) * smooth((1 - t) / 0.05);
  if (cover < 0.02) return [r, g, b, 0];
  const lines = noise.fbm(x, y, { across: 3, up: 230, octaves: 2 });
  const cloud = noise.fbm(x, y, { across: 7, up: 26, octaves: 3 });
  const rib = smooth(1 - (Math.abs(s) * half) / (3.2 + 5 * (1 - t)));
  const veins = Math.cos(Math.abs(s) * Math.PI * 9) * smooth((half - 14) / 26);
  const light = 1 + cloud * 0.09 + lines * 0.1 + veins * 0.028 + rib * 0.13 - 0.07 * smooth((Math.abs(s) - 0.7) / 0.3);
  // Dry from the tip, and in long stripes from there.
  const tips = (vars.tips as number) * (0.55 + old * 0.6 + (((row * 3) % 5) * 0.08));
  const dry = smooth((t - 1 + tips * 0.55 + lines * 0.1 + cloud * 0.12) / 0.16) * 0.85;
  const straw = [172, 153, 110];
  const part = (value: number, i: number) => (value + (straw[i]! - value) * dry + rib * (i === 2 ? 2 : 12)) * light;
  const height = 0.52 + rib * 0.3 + veins * 0.1 + lines * 0.1 - 0.12 * Math.abs(s);
  return [part(r, 0), part(g, 1), part(b, 2), cover > 0.999 ? Math.min(Math.max(height, 0.3), 1) : (cover * HAIR) / 255];
};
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
const plain: Pixel = (x, y, noise, [r, g, b]) => {
  const lines = noise.fbm(x, y, { across: 4, up: 110, octaves: 2 });
  const light = 1 + lines * 0.13 + noise.fbm(x, y, { across: 8, up: 8, octaves: 3 }) * 0.08;
  return [r * light, g * light, b * light, 0.5 + lines * 0.3];
};
export const plainTexture: TextureSpec = { metres: 0.3, reliefDepth: 0.0008, pixel: plain, draw: nothing, relief: nothing };
