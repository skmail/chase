import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise } from "../../../kit/drawing.ts";

const pixel = drawing(({ x, y, base }) => {
  const bend = noise.fbm(x, y, { across: 4, up: 3, octaves: 4 });
  const furrow = noise.ridged(x.plus(bend.times(60)), y, { across: 14, up: 3, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 140, up: 60, octaves: 3 });
  const patch = noise.fbm(x.plus(300), y, { across: 3, up: 3, octaves: 4 });
  const light = furrow.times(0.4).plus(0.72).plus(grain.times(0.3)).plus(patch.times(0.3));
  return [base[0].times(light), base[1].times(light), base[2].times(light), furrow.times(0.5).plus(0.25).plus(grain.times(0.15)).clamp()];
});

export const barkTexture = (metres: number): TextureSpec => ({ metres, reliefDepth: metres * 0.02, pixel, draw: () => {}, relief: () => {} });
