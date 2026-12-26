import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num } from "../../../kit/drawing.ts";


/** Birch bark: chalky white skin with short dark pores across the trunk, and a few black places where it split. */
const pixel = drawing(({ x, y, base }) => {
  const drift = noise.fbm(x, y, { across: 4, up: 5, octaves: 3 });
  const pore = noise.fbm(x.plus(drift.times(20)), y, { across: 11, up: 72, octaves: 2 });
  const band = noise.fbm(x.plus(300), y.plus(drift.times(30)), { across: 3, up: 26, octaves: 3 });
  const split = noise.fbm(x.plus(90), y.plus(510), { across: 5, up: 9, octaves: 4 });
  const patch = noise.fbm(x.plus(700), y.plus(20), { across: 3, up: 3, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const [line, scar] = [pore.soft(0.24, 0.42).times(0.55), split.soft(0.33, 0.47).times(0.8)];
  const dark = line.max(scar);
  const light = patch.times(0.1).plus(1).plus(band.times(0.08)).plus(grain.times(0.05)).times(num(1).minus(dark.times(0.72)));
  return [base[0].times(light), base[1].times(light).times(num(1).minus(patch.times(0.02))), base[2].times(light).times(num(1).minus(patch.times(0.05))), band.times(0.16).plus(0.55).plus(patch.times(0.1)).plus(grain.times(0.12)).plus(scar.times(0.25)).minus(line.times(0.22))];
});
export const birchTexture = (metres: number): TextureSpec => ({ metres, reliefDepth: 0.004, pixel, draw: () => {}, relief: () => {}, tuning: { wear: 0.3 } });
