/** Tusks, nails and lashes: pale horn with long fine lines, and scratches along it. */
import { drawing, noise, num } from "../../../kit/drawing.ts";

export const ivoryPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const tone = noise.fbm(x, y, { across: 4, up: 3, octaves: 3 });
  const line = noise.fbm(x, y, { across: 46, up: 3, octaves: 3 });
  const crack = noise.ridged(x.plus(tone.times(16)), y, { across: 14, up: 2, octaves: 2 }).soft(0.86, 0.99);
  const grain = noise.fbm(x, y, { across: 110, up: 110, octaves: 2 });
  const light = tone.times(0.05).plus(1).plus(line.times(0.035)).minus(crack.times(0.05)).plus(grain.times(0.02));
  return [r.times(light), g.times(light).times(num(1).minus(crack.times(0.03))), b.times(light).times(num(1).minus(crack.times(0.04))), line.times(0.08).plus(0.6).minus(crack.times(0.12)).plus(grain.times(0.04))];
});
