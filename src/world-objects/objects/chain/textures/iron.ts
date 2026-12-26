import { drawing, noise, num, type Num, when } from "../../../kit/drawing.ts";


/** Forged iron with a dark skin. Rust spreads over it in soft patches, and lies a little higher and rougher. */
export const ironPixel = drawing(({ x, y, base, setting }) => {
  const rust = setting("rust");
  const patch = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const mid = noise.fbm(x, y, { across: 24, up: 24, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 110, up: 110, octaves: 2 });
  const spread = noise.fbm(x, y, { across: 5, up: 5, octaves: 5 }).times(0.8).plus(0.5);
  const lies = when(rust.above(0).not(), 0, spread.soft(num(1.02).minus(rust.times(1.15)), num(1.5).minus(rust.times(1.05))).times(rust.times(1.6).min(1)));
  const tone = patch.times(0.09).plus(1).plus(mid.times(0.05)).plus(fine.times(0.045));
  const warm = patch.times(0.16).plus(1).plus(mid.times(0.1)).plus(fine.times(0.05));
  const put = (own: Num, red: number) => own.times(tone).times(num(1).minus(lies)).plus(warm.times(red).times(lies));
  return [put(base[0], 112), put(base[1], 76), put(base[2], 56), mid.times(0.1).plus(0.5).plus(fine.times(0.1)).plus(lies.times(mid.times(0.12).plus(0.08)))];
});
