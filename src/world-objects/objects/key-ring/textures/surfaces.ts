import type { Draw } from "../../../kit/draw.ts";
import { drawing, noise, num, type Num, pick, when } from "../../../kit/drawing.ts";

export const nothing: Draw = () => {};

/** Dull forged metal: soft tones where hands touched it, very fine grain. With age, rust spreads in soft fields. */
export const metalPixel = drawing(({ x, y, base: [r, g, b], setting }) => {
  const rust = setting("rust");
  const wide = noise.fbm(x, y, { across: 2, up: 3, octaves: 3 });
  const mid = noise.fbm(x, y, { across: 14, up: 18, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 120, up: 120, octaves: 2 });
  const light = wide.times(0.12).plus(1).plus(mid.times(0.035)).plus(grain.times(0.02));
  let color: [Num, Num, Num] = [r.times(light), g.times(light), b.times(light)];
  let height = wide.times(0.05).plus(0.6).plus(mid.times(0.05)).plus(grain.times(0.02));
  const isSo1 = rust.above(0.08);
  {
    const spread = noise.fbm(x, y, { across: 5, up: 6, octaves: 5 });
    const crust = noise.fbm(x, y, { across: 30, up: 30, octaves: 3 });
    const off = spread.plus(crust.times(0.12)).soft(num(0.62).minus(rust.times(1.05)), num(0.95).minus(rust.times(0.95))).times(rust.times(0.6).plus(0.35).min(0.92));
    const tone = wide.times(0.16).plus(1).plus(crust.times(0.12)).plus(grain.times(0.04));
    const to: [Num, Num, Num] = ([tone.times(126), tone.times(76), tone.times(48)] as [Num, Num, Num]);
    color = pick(isSo1, [color[0].plus(to[0].minus(color[0]).times(off)), color[1].plus(to[1].minus(color[1]).times(off)), color[2].plus(to[2].minus(color[2]).times(off))], color);
    height = when(isSo1, height.plus(off.times(crust.times(0.22).plus(0.05))), height);
  }
  return [...color, height];
});

/** Moulded plastic, even and matt. */
export const plasticPixel = drawing(({ x, y, base: [r, g, b], setting }) => {
  const wide = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const skin = noise.fbm(x, y, { across: 100, up: 100, octaves: 2 });
  const light = wide.times(setting("rust").times(0.1).plus(0.04)).plus(1).plus(skin.times(0.022));
  return [r.times(light), g.times(light), b.times(light), wide.times(0.03).plus(0.55).plus(skin.times(0.03))];
});

/** Leather: a soft net of folds between small smooth fields. */
export const leatherPixel = drawing(({ x, y, base: [r, g, b] }) => {
  const wide = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const fold = noise.ridged(x, y, { across: 60, up: 60, octaves: 2 });
  const grain = noise.fbm(x, y, { across: 110, up: 110, octaves: 2 });
  const light = wide.times(0.12).plus(1).minus(fold.times(0.025)).plus(grain.times(0.02));
  return [r.times(light), g.times(light), b.times(light), wide.times(0.06).plus(0.62).minus(fold.times(0.07)).plus(grain.times(0.02))];
});
