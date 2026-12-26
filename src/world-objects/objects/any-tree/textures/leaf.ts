import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise } from "../../../kit/drawing.ts";

const pixel = drawing(({ x, y, base }) => {
  const cloud = noise.fbm(x, y, { across: 4, up: 4, octaves: 4 });
  const net = noise.cells(x, y, 30, 30);
  const grain = noise.fbm(x, y, { across: 150, up: 150, octaves: 2 });
  const light = cloud.times(0.35).plus(0.85).plus(net.edge.times(2).min(0.2)).plus(grain.times(0.25));
  return [base[0].times(light), base[1].times(light), base[2].times(light), net.edge.plus(0.35).plus(cloud.times(0.2)).clamp()];
});

export const leafTexture = (metres: number): TextureSpec => ({ metres, reliefDepth: metres * 0.01, pixel, draw: () => {}, relief: () => {} });
