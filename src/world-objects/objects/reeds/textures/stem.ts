import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const nothing = () => {};
/** A smooth stem with fine grooves. With `nodes`, a ring and the edge of a leaf sheath stand at a quarter and at three quarters of the picture. */
const stem: Pixel = (x, y, noise, [r, g, b], vars) => {
  const groove = noise.fbm(x, y, { across: 120, up: 3, octaves: 2 });
  const cloud = noise.fbm(x, y, { across: 9, up: 5, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 140, up: 40, octaves: 2 });
  let light = 1 + groove * 0.09 + cloud * 0.1 + fine * 0.05;
  let high = 0.45 + groove * 0.16 + fine * 0.08;
  let pale = 0;
  if ((vars.nodes as number) > 0) {
    // Height over the next node below, 0 to 1. The picture has its first row at the top.
    const over = (1024 - y + 256) % 512;
    const near = Math.min(over, 512 - over);
    const ring = Math.max(1 - near / 9, 0);
    const swell = Math.max(1 - near / 34, 0) ** 2;
    pale = Math.max(1 - over / 190, 0) * 0.5;
    light *= 1 - ring * 0.32 + swell * 0.1;
    high += swell * 0.3 - ring * 0.25;
  }
  return [r * light * (1 + pale * 0.16), g * light * (1 + pale * 0.1), b * light * (1 + pale * 0.12), high];
};
export const stemTexture = (metres: number, nodes: number): TextureSpec => ({
  metres, reliefDepth: 0.0009, vars: { nodes: nodes > 0 ? 1 : 0 }, pixel: stem, draw: nothing, relief: nothing, tuning: { wear: 0.3 },
});

/** The brown cob of a cattail: thousands of tiny threads that stand on end, like velvet. */
const velvet: Pixel = (x, y, noise, [r, g, b]) => {
  const dot = noise.fbm(x, y, { across: 190, up: 190, octaves: 2 });
  const patch = noise.fbm(x, y, { across: 7, up: 9, octaves: 3 });
  const light = 1 + dot * 0.1 + patch * 0.09;
  return [r * light, g * light * (1 + patch * 0.02), b * light, 0.5 + dot * 0.28 + patch * 0.12];
};
export const velvetTexture: TextureSpec = { metres: 0.12, reliefDepth: 0.0012, pixel: velvet, draw: nothing, relief: nothing, tuning: { wear: 0.3 } };
