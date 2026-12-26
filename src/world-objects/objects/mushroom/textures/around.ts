/** Moss and earth at the foot, and the worked parts that some worlds add. */
import type { Draw } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise } from "../../../kit/drawing.ts";

const nothing: Draw = () => undefined;

const moss = drawing(({ x, y, base: [r, g, b] }) => {
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const tuft = noise.fbm(x, y, { across: 26, up: 26, octaves: 3 });
  const leaf = noise.fbm(x, y, { across: 90, up: 90, octaves: 3 });
  const tone = cloud.times(0.1).plus(0.9).plus(tuft.times(0.09)).plus(leaf.times(0.06));
  return [r.times(tone.plus(cloud.times(0.05))), g.times(tone), b.times(tone.minus(cloud.times(0.05))), tuft.times(0.3).plus(0.5).plus(leaf.times(0.22))];
});

const trim = drawing(({ x, y, base: [r, g, b] }) => {
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const worn = noise.fbm(x, y, { across: 20, up: 20, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 70, up: 70, octaves: 3 });
  const tone = cloud.times(0.07).plus(0.93).plus(worn.times(0.035)).plus(grain.times(0.022));
  return [r.times(tone), g.times(tone.minus(worn.times(0.02))), b.times(tone.minus(worn.times(0.03))), worn.times(0.12).plus(0.6).plus(grain.times(0.1))];
});

export const mossTexture = (metres: number): TextureSpec => ({ metres, pixel: moss, draw: nothing, relief: nothing, reliefDepth: metres * 0.012 });
export const trimTexture = (metres: number): TextureSpec => ({ metres, pixel: trim, draw: nothing, relief: nothing, reliefDepth: metres * 0.003 });
