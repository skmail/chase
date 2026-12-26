import { drawing, noise, num } from "../../../kit/drawing.ts";

/** Yarns that lie side by side at a slant in a strand, each spun from long pale fibres. `y` runs along the strand. */
export const hempPixel = drawing(({ x, y, base, setting }) => {
  const [yarns, dirt] = [setting("yarns"), setting("dirt")];
  const slant = x.plus(y);
  const bend = noise.fbm(x, y, { across: 5, up: 5, octaves: 2 }).times(9);
  const at = slant.plus(bend).over(1024).times(yarns);
  const number = at.floor().rest(yarns).plus(yarns).rest(yarns);
  const off = at.minus(at.floor()).minus(0.5);
  const round = num(1).minus(off.times(1.9).pow(2)).max(0).sqrt();
  const own = number.times(12.9898).sin().times(0.5);
  // Fibres run with the yarn: the noise is long along the slant.
  const fibre = noise.fbm(slant, y, { across: 220, up: 14, octaves: 1 });
  const thin = noise.fbm(slant, y, { across: 120, up: 9, octaves: 2 });
  const patch = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const soil = patch.times(0.9).plus(0.35).clamp().times(dirt);
  const tone = round.times(0.12).plus(0.9).plus(own.times(0.05)).plus(fibre.times(0.07)).plus(thin.times(0.08)).plus(patch.times(0.05)).times(num(1).minus(soil.times(0.34)));
  return [base[0].times(tone), base[1].times(tone).times(num(1).minus(soil.times(0.04))), base[2].times(tone).times(num(1).minus(soil.times(0.1))), round.times(0.44).plus(0.28).plus(fibre.times(0.12)).plus(thin.times(0.1))];
});
