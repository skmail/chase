import type { Pixel } from "../../../kit/draw.ts";
import { createRng } from "../../../kit/rng.ts";
import { pressed, pressedPixel, type Pressed } from "../../../kit/spray.ts";
import type { TextureSpec } from "../../../kit/texture.ts";
import { cutLeaf, type Cut } from "../parts/blade.ts";
import { drawing, hypot, noise, num } from "../../../kit/drawing.ts";

const nothing = () => {};

export const rowsOf = (wide: number) => (wide > 0.48 ? 1 : 2);

/** Two leaves of the fern, one under the other. */
const frond: Pixel = (x, y, noise, base, vars) =>
  pressedPixel(
    pressed("fern", vars, vars.metres as number, rowsOf(vars.wide as number), (row): Pressed[] => {
      const { wide, widest, pairs, feathered, swept, metres } = vars as Record<keyof Cut | "metres", number>;
      const { green, ribs } = cutLeaf({ wide, widest, pairs, feathered, swept }, metres, 1, createRng(31 + row * 7));
      const { red, dim, blue } = vars as Record<string, number>;
      return [green, { position: ribs.position, color: ribs.color.map((value, i) => value * [red!, dim!, blue!][i % 3]!), own: true }];
    }),
    x, y, noise, base
  );
export const frondTexture = (cut: Cut, metres: number, [red, dim, blue]: readonly [number, number, number]): TextureSpec => ({
  metres, reliefDepth: 0.004, strands: "leaves", vars: { ...cut, metres, red, dim, blue }, pixel: frond, draw: nothing, relief: nothing, tuning: { wear: 0.15, gaps: 0.35 },
});

/** Thin green skin with fine veins, for styles without pictures of leaves. */
const plain = drawing(({ x, y, base: [r, g, b] }) => {
  const cloud = noise.fbm(x, y, { across: 8, up: 8, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 90, up: 60, octaves: 3 });
  const light = cloud.times(0.12).plus(1).plus(fine.times(0.08));
  return [r.times(light), g.times(light), b.times(light), cloud.times(0.15).plus(0.5).plus(fine.times(0.2))];
});
export const plainTexture: TextureSpec = { metres: 0.3, reliefDepth: 0.0008, pixel: plain, draw: nothing, relief: nothing };

/** Stalk with fine grooves and brown scales near its foot. */
const stalk = drawing(({ x, y, base: [r, g, b] }) => {
  const groove = noise.fbm(x, y, { across: 60, up: 4, octaves: 3 });
  const spot = noise.fbm(x, y, { across: 110, up: 60, octaves: 2 });
  const light = groove.times(0.16).plus(1).plus(spot.times(0.1));
  return [r.times(light), g.times(light), b.times(light), groove.times(0.3).plus(0.5).plus(spot.times(0.12))];
});
export const stalkTexture: TextureSpec = { metres: 0.2, reliefDepth: 0.0012, pixel: stalk, draw: nothing, relief: nothing };

/** Trunk of a tree fern: a felt of dark roots that run down, with the scars of old stalks in it. */
const felt = drawing(({ x, y, base: [r, g, b] }) => {
  const sway = noise.fbm(x, y, { across: 7, up: 4, octaves: 2 }).times(30);
  const roots = noise.ridged(x.plus(sway), y, { across: 34, up: 5, octaves: 3 });
  const hair = noise.fbm(x.plus(sway), y, { across: 130, up: 22, octaves: 2 });
  const row = y.over(1024).times(9).floor();
  const [u, v] = [x.over(1024).times(8).plus(row.rest(2).times(0.5)).rest(1), y.over(1024).times(9).rest(1)];
  const scar = num(0.3).minus(hypot(u.minus(0.5).times(0.8), v.minus(0.5).times(1.1))).plus(hair.times(0.09)).times(9).clamp();
  const light = roots.times(0.42).plus(0.72).plus(hair.times(0.16)).plus(scar.times(0.12));
  return [r.times(light), g.times(light).times(num(1).minus(scar.times(0.03))), b.times(light).times(num(1).minus(scar.times(0.06))), roots.times(0.4).plus(0.25).plus(hair.times(0.12)).plus(scar.times(0.25))];
});
export const trunkTexture: TextureSpec = { metres: 0.6, reliefDepth: 0.012, pixel: felt, draw: nothing, relief: nothing };
