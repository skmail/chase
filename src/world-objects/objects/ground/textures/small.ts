/** The two small materials: fallen leaves and twigs, and old metal. */
import { drawing, noise, num } from "../../../kit/drawing.ts";

/** Dry plant fibre, along y. */
export const litter = drawing(({ x, y, base: [r, g, b] }) => {
  const fibre = noise.fbm(x, y, { across: 60, up: 12, octaves: 4 });
  const patch = noise.fbm(x, y, { across: 6, up: 5, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 90, up: 90, octaves: 3 });
  const light = fibre.times(0.13).plus(1).plus(patch.times(0.15)).plus(grain.times(0.08));
  return [r.times(light).times(patch.times(0.04).plus(1)), g.times(light), b.times(light).times(num(1).minus(patch.times(0.04))), fibre.times(0.3).plus(0.5).plus(patch.times(0.18)).plus(grain.times(0.1))];
});

/** Painted metal that lay outside for years: dull, with rust in soft patches. */
export const metal = drawing(({ x, y, base: [r, g, b] }) => {
  const patch = noise.fbm(x, y, { across: 6, up: 6, octaves: 5 });
  const grain = noise.fbm(x, y, { across: 70, up: 70, octaves: 4 });
  const rust = patch.minus(0.08).times(5).clamp();
  const light = patch.times(0.1).plus(1).plus(grain.times(0.07));
  return [r.times(light).times(rust.times(0.42).plus(1)), g.times(light).times(rust.times(0.04).plus(1)), b.times(light).times(num(1).minus(rust.times(0.22))), patch.times(0.22).plus(0.55).plus(grain.times(rust.times(0.15).plus(0.1)))];
});
