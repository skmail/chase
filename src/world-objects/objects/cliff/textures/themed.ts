import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num } from "../../../kit/drawing.ts";

const nothing = () => {};

/** Iron that has hung outside for years. */
const rusty = drawing(({ x, y, base: [r, g, b] }) => {
  const wide = noise.fbm(x, y, { across: 6, up: 6, octaves: 4 });
  const fine = noise.fbm(x, y, { across: 120, up: 120, octaves: 2 });
  const rust = wide.max(0).times(0.5);
  const light = wide.times(0.1).plus(1).plus(fine.times(0.08));
  return [r.times(light).times(rust.times(0.7).plus(1)), g.times(light).times(rust.times(0.1).plus(1)), b.times(light).times(num(1).minus(rust.times(0.4))), wide.times(0.16).plus(0.5).plus(fine.times(0.16))];
});
export const ironTexture: TextureSpec = { metres: 0.6, reliefDepth: 0.0015, pixel: rusty, draw: nothing, relief: nothing };

/** Wood without bark, split along its grain. */
const grey = drawing(({ x, y, base: [r, g, b] }) => {
  const sway = noise.fbm(x, y, { across: 4, up: 3, octaves: 2 }).times(16);
  const grain = noise.fbm(x.plus(sway), y, { across: 64, up: 5, octaves: 3 });
  const split = noise.ridged(x.plus(sway), y, { across: 16, up: 2, octaves: 2 }).minus(0.85).max(0).times(5);
  const light = grain.times(0.18).plus(1).minus(split.times(0.35));
  return [r.times(light), g.times(light), b.times(light), grain.times(0.2).plus(0.6).minus(split.times(0.4))];
});
export const rootTexture: TextureSpec = { metres: 0.6, reliefDepth: 0.004, pixel: grey, draw: nothing, relief: nothing };
