import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const pixel: Pixel = (x, y, noise, base) => {
  const cloud = noise.fbm(x, y, { across: 4, up: 4, octaves: 4 });
  const net = noise.cells(x, y, 30, 30);
  const grain = noise.fbm(x, y, { across: 150, up: 150, octaves: 2 });
  const light = 0.85 + cloud * 0.35 + Math.min(net.edge * 2, 0.2) + grain * 0.25;
  return [base[0] * light, base[1] * light, base[2] * light, Math.min(Math.max(0.35 + net.edge + cloud * 0.2, 0), 1)];
};

export const leafTexture = (metres: number): TextureSpec => ({ metres, reliefDepth: metres * 0.01, pixel, draw: () => {}, relief: () => {} });
