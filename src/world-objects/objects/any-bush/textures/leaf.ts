import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

/** The midrib runs up the left edge of the tile, so u = 0 is the middle of every leaf. */
const pixel: Pixel = (x, y, noise, base, vars) => {
  const across = Math.min(x, 1024 - x);
  const bend = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const cloud = noise.fbm(x + 300, y, { across: 4, up: 4, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const net = Math.min(noise.cells(x + bend * 12, y, 70, 70).edge * 2.2, 0.5);
  // Side veins leave the midrib forwards and get thinner towards the edge.
  const place = (((y - across * 0.7 - bend * 26 + 2048) % 73.14) + 73.14) % 73.14;
  const side = Math.exp(-((Math.min(place, 73.14 - place) / 4.5) ** 2)) * Math.max(1 - across / 300, 0.1);
  const rib = Math.exp(-((across / 8) ** 2));
  const pale = Math.min(rib * 0.42 + side * 0.26, 0.5);
  const spots = Math.max(noise.fbm(x, y + 400, { across: 9, up: 9, octaves: 4 }) - 0.62 + Number(vars.old) * 0.3, 0) * 1.4;
  const light = 0.95 + cloud * 0.24 + net * 0.1 + grain * 0.22;
  const mix = (from: number, line: number, brown: number) => {
    const living = from * light + (line - from) * pale;
    return living + (brown - living) * Math.min(spots, 0.7);
  };
  const height = 0.45 + net * 0.18 - rib * 0.2 - side * 0.14 + cloud * 0.12 + grain * 0.16;
  return [mix(base[0], 168, 140), mix(base[1], 182, 118), mix(base[2], 120, 70), Math.min(Math.max(height, 0), 1)];
};

export function leafTexture(length: number, old: number): TextureSpec {
  // A few fixed sizes, so that many bushes share a picture.
  const metres = 2 ** (Math.round(Math.log2(length * 1.3) * 2) / 2);
  return { metres, reliefDepth: metres * 0.006, vars: { old: Math.round(old * 4) / 4 }, pixel, draw: () => {}, relief: () => {} };
}
