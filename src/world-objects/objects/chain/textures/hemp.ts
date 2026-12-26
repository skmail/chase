import type { Pixel } from "../../../kit/draw.ts";

/** Yarns that lie side by side at a slant in a strand, each spun from long pale fibres. `y` runs along the strand. */
export const hempPixel: Pixel = (x, y, noise, base, vars) => {
  const [yarns, dirt] = [Number(vars.yarns), Number(vars.dirt)];
  const slant = x + y;
  const bend = noise.fbm(x, y, { across: 5, up: 5, octaves: 2 }) * 9;
  const at = ((slant + bend) / 1024) * yarns;
  const number = ((Math.floor(at) % yarns) + yarns) % yarns;
  const off = at - Math.floor(at) - 0.5;
  const round = Math.sqrt(Math.max(1 - (off * 1.9) ** 2, 0));
  const own = Math.sin(number * 12.9898) * 0.5;
  // Fibres run with the yarn: the noise is long along the slant.
  const fibre = noise.fbm(slant, y, { across: 220, up: 14, octaves: 1 });
  const thin = noise.fbm(slant, y, { across: 120, up: 9, octaves: 2 });
  const patch = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const soil = Math.min(Math.max(patch * 0.9 + 0.35, 0), 1) * dirt;
  const tone = (0.9 + round * 0.12 + own * 0.05 + fibre * 0.07 + thin * 0.08 + patch * 0.05) * (1 - soil * 0.34);
  return [base[0] * tone, base[1] * tone * (1 - soil * 0.04), base[2] * tone * (1 - soil * 0.1), 0.28 + round * 0.44 + fibre * 0.12 + thin * 0.1];
};
