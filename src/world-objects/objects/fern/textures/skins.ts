import type { Pixel } from "../../../kit/draw.ts";
import { createRng } from "../../../kit/rng.ts";
import { pressed, pressedPixel, type Pressed } from "../../../kit/spray.ts";
import type { TextureSpec } from "../../../kit/texture.ts";
import { cutLeaf, type Cut } from "../parts/blade.ts";

const nothing = () => {};
/** Wide leaves need the whole picture. */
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
const plain: Pixel = (x, y, noise, [r, g, b]) => {
  const cloud = noise.fbm(x, y, { across: 8, up: 8, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 90, up: 60, octaves: 3 });
  const light = 1 + cloud * 0.12 + fine * 0.08;
  return [r * light, g * light, b * light, 0.5 + cloud * 0.15 + fine * 0.2];
};
export const plainTexture: TextureSpec = { metres: 0.3, reliefDepth: 0.0008, pixel: plain, draw: nothing, relief: nothing };

/** Stalk with fine grooves and brown scales near its foot. */
const stalk: Pixel = (x, y, noise, [r, g, b]) => {
  const groove = noise.fbm(x, y, { across: 60, up: 4, octaves: 3 });
  const spot = noise.fbm(x, y, { across: 110, up: 60, octaves: 2 });
  const light = 1 + groove * 0.16 + spot * 0.1;
  return [r * light, g * light, b * light, 0.5 + groove * 0.3 + spot * 0.12];
};
export const stalkTexture: TextureSpec = { metres: 0.2, reliefDepth: 0.0012, pixel: stalk, draw: nothing, relief: nothing };

/** Trunk of a tree fern: a felt of dark roots that run down, with the scars of old stalks in it. */
const felt: Pixel = (x, y, noise, [r, g, b]) => {
  const sway = noise.fbm(x, y, { across: 7, up: 4, octaves: 2 }) * 30;
  const roots = noise.ridged(x + sway, y, { across: 34, up: 5, octaves: 3 });
  const hair = noise.fbm(x + sway, y, { across: 130, up: 22, octaves: 2 });
  const row = Math.floor((y / 1024) * 9);
  const [u, v] = [((x / 1024) * 8 + (row % 2) * 0.5) % 1, ((y / 1024) * 9) % 1];
  const scar = Math.min(Math.max((0.3 - Math.hypot((u - 0.5) * 0.8, (v - 0.5) * 1.1) + hair * 0.09) * 9, 0), 1);
  const light = 0.72 + roots * 0.42 + hair * 0.16 + scar * 0.12;
  return [r * light, g * light * (1 - scar * 0.03), b * light * (1 - scar * 0.06), 0.25 + roots * 0.4 + hair * 0.12 + scar * 0.25];
};
export const trunkTexture: TextureSpec = { metres: 0.6, reliefDepth: 0.012, pixel: felt, draw: nothing, relief: nothing };
