
import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num, when } from "../../../kit/drawing.ts";

const woodPixel = drawing(({ x, y, base: [r, g, b], setting }) => {
  const rot = setting("rot");
  const pull = noise.fbm(x, y, { across: 5, up: 3, octaves: 3 }).times(14);
  const wide = noise.fbm(x, y, { across: 5, up: 2, octaves: 4 });
  const fibre = noise.fbm(x.plus(pull), y, { across: 90, up: 3, octaves: 3 });
  const fine = noise.fbm(x.plus(pull), y, { across: 150, up: 26, octaves: 2 });
  const split = noise.ridged(x.plus(pull), y, { across: 34, up: 2, octaves: 2 }).soft(0.84, 0.99);
  let light = wide.times(0.1).plus(1).plus(fibre.times(0.1)).plus(fine.times(0.035)).minus(split.times(0.07));
  let height = fibre.times(0.22).plus(0.62).plus(fine.times(0.07)).minus(split.times(0.11)).plus(wide.times(0.06));
  const isSo1 = rot.above(0.05);
  {
    // Brown rot breaks wood into small blocks, along and across the fibres.
    const bent = noise.fbm(x.plus(31), y.plus(5), { across: 22, up: 22, octaves: 2 }).times(9);
    const along = noise.ridged(x.plus(pull).plus(bent), y, { across: 11, up: 4, octaves: 1 }).soft(0.8, 0.97);
    const across = noise.ridged(x.plus(200), y.plus(bent.times(1.5)), { across: 6, up: 13, octaves: 1 }).soft(0.82, 0.97);
    const soft = noise.fbm(x.plus(77), y.plus(400), { across: 5, up: 4, octaves: 4 }).times(0.5).plus(0.5).soft(num(0.5).minus(rot.times(0.6)), num(0.85).minus(rot.times(0.5)));
    const gap = along.max(across.times(0.85)).times(soft);
    light = when(isSo1, light.times(num(1).minus(gap.times(0.2)).minus(soft.times(0.14))), light);
    height = when(isSo1, height.minus(gap.times(0.2)), height);
  }
  return [r.times(light), g.times(light).times(num(1).minus(wide.times(0.012))), b.times(light).times(num(1).minus(wide.times(0.04))), height];
});
const none = () => {};
export const woodTexture = (rot: number, size: number): TextureSpec => ({
  metres: 0.16 * size, reliefDepth: 0.0022 * size, pixel: woodPixel, draw: none, relief: none, tuning: { wear: 0.4 }, vars: { rot: Math.round(rot * 10) / 10 },
});
