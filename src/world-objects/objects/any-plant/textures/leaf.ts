import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

/** The midrib runs up the left edge of the tile, so u = 0 is the middle of every leaf. */
const pixel: Pixel = (x, y, noise, base, vars) => {
  const [long, bands, spots] = [Number(vars.long), Number(vars.bands), Number(vars.spots)];
  const vein = 1 - Number(vars.smooth) * 0.85;
  const across = Math.min(x, 1024 - x);
  const bend = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const cloud = noise.fbm(x + 200, y, { across: 3, up: 3, octaves: 4 });
  // Side veins leave the midrib forwards and get thinner towards the edge.
  const place = (((y - across * 0.62 - (across / 60) * bend * 9 + 2048) % 114) + 114) % 114;
  const side = Math.exp(-((Math.min(place, 114 - place) / 5.5) ** 2)) * Math.max(1 - across / 460, 0.15) * (1 - long) * vein;
  const rib = Math.exp(-((across / 9) ** 2)) * vein;
  const fibre = noise.fbm(x, y, { across: 90, up: 3, octaves: 3 }) * long;
  const net = Math.min(noise.cells(x + bend * 14, y, 64, 64).edge * 2.4, 0.5) * (1 - long * 0.8) * vein;
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const band = Math.max(Math.min(noise.fbm(x + bend * 60, y + bend * 40, { across: 4, up: 22, octaves: 3 }) * 2.6 + 0.35, 1), 0) * bands;
  const pale = Math.min(rib * 0.5 + side * 0.34, 0.6);
  const light = 0.95 + cloud * 0.24 + net * 0.1 + grain * 0.2 + fibre * 0.3 + band * 0.55;
  const old = Math.min(Math.max((noise.fbm(x, y + 400, { across: 6, up: 6, octaves: 4 }) - 0.42 + spots * 0.45) * 3, 0), 1) * Math.min(spots * 1.6, 0.8);
  const mix = (from: number, line: number, yellow: number) => {
    const living = from * light + (line - from) * pale;
    return living + (yellow * (0.85 + grain * 0.3) - living) * old;
  };
  const height = 0.42 + net * 0.18 + rib * 0.25 + side * 0.18 + cloud * 0.12 + fibre * 0.25 + grain * 0.16;
  return [mix(base[0], 176, 178), mix(base[1], 192, 156), mix(base[2], 122, 74), Math.min(Math.max(height, 0), 1)];
};

const round = (value: number) => Math.round(value * 4) / 4;

export function leafTexture(length: number, look: { long: number; bands: number; spots: number; smooth: number }): TextureSpec {
  // A few fixed sizes and looks, so that many plants share a picture.
  const metres = 2 ** (Math.round(Math.log2(length) * 2) / 2);
  return { metres, reliefDepth: metres * 0.008, vars: { long: round(look.long), bands: round(look.bands), spots: round(look.spots), smooth: round(look.smooth) }, pixel, draw: () => {}, relief: () => {} };
}
