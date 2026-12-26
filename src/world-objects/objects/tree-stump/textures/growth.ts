import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num } from "../../../kit/drawing.ts";

/** Moss: small soft cushions close together, without single hard points. */
const mossPixel = drawing(({ x, y, base }) => {
  const drift = noise.fbm(x, y, { across: 9, up: 9, octaves: 4 });
  const cushion = noise.fbm(x.plus(drift.times(30)), y.plus(drift.times(24)), { across: 20, up: 20, octaves: 2 });
  const tuft = noise.fbm(x, y, { across: 58, up: 58, octaves: 3 });
  const grain = noise.fbm(x.plus(90), y, { across: 150, up: 150, octaves: 2 });
  const patch = noise.fbm(x.plus(300), y.plus(650), { across: 3, up: 3, octaves: 4 });
  const dome = cushion.times(0.8).plus(0.5).clamp();
  const light = dome.times(0.1).plus(0.93).plus(tuft.times(0.09)).plus(grain.times(0.05)).plus(patch.times(0.18));
  return [base[0].times(light).times(patch.times(0.14).plus(1)), base[1].times(light), base[2].times(light).times(num(1).minus(patch.times(0.1))), dome.times(0.4).plus(0.25).plus(tuft.times(0.22)).plus(grain.times(0.1))];
});
/** Bracket fungus and iron: broad soft tones with a little fine structure. */
const softPixel = drawing(({ x, y, base }) => {
  const patch = noise.fbm(x, y, { across: 4, up: 4, octaves: 4 });
  const mid = noise.fbm(x.plus(320), y.plus(80), { across: 26, up: 26, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const light = patch.times(0.15).plus(1).plus(mid.times(0.1)).plus(grain.times(0.07));
  return [base[0].times(light), base[1].times(light), base[2].times(light), patch.times(0.22).plus(0.5).plus(mid.times(0.22)).plus(grain.times(0.14))];
});

export const mossTexture: TextureSpec = { metres: 0.34, reliefDepth: 0.006, pixel: mossPixel, draw: () => {}, relief: () => {}, tuning: { wear: 0.3 } };
export const softTexture: TextureSpec = { metres: 0.3, reliefDepth: 0.0015, pixel: softPixel, draw: () => {}, relief: () => {}, tuning: { wear: 0.4 } };
