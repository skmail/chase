import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

/** One leaf. The stalk is at the corner of the tile and the tip points up, so it fills less than half of the tile. */
const pixel: Pixel = (x, y, noise, base, vars) => {
  const long = Number(vars.long);
  // The picture is painted from the top, and leaves count from the bottom.
  const [u, v] = [x < 512 ? x : x - 1024, y < 512 ? -y : 1024 - y];
  const across = Math.abs(u);
  const reach = Math.hypot(across, v);
  const bend = noise.fbm(x, y, { across: 6, up: 6, octaves: 3 });
  const fade = Math.max(1 - (reach / 490) ** 3, 0);
  // Broad leaves have main veins like a hand, long ones like a feather.
  const angle = Math.atan2(across, v) + bend * 0.07;
  const line = (at: number, width: number) => Math.exp(-((((angle - at) * reach) / width) ** 2));
  const hand = Math.max(line(0.72, 5), line(1.35, 4) * 0.8, line(2.1, 3) * 0.6) * (1 - long);
  const rib = Math.exp(-((across / (7 - (Math.max(v, 0) / 512) * 4)) ** 2));
  const place = (((v - across * 0.7 + bend * 16 + 2048) % 74) + 74) % 74;
  const feather = Math.exp(-((Math.min(place, 74 - place) / 4) ** 2)) * Math.max(1 - across / 230, 0) * (0.35 + 0.5 * long);
  const vein = Math.max(rib, hand, feather) * fade;
  const cloud = noise.fbm(x + 300, y, { across: 4, up: 4, octaves: 4 });
  const net = Math.min(noise.cells(x + bend * 12, y, 52, 52).edge * 2, 0.5);
  const grain = noise.fbm(x, y, { across: 110, up: 110, octaves: 3 });
  const spots = Math.min(Math.max((noise.fbm(x, y + 500, { across: 9, up: 9, octaves: 4 }) - 0.3 + Number(vars.season) * 0.22) * 3.5, 0), 1) * (0.25 + Number(vars.season) * 0.4);
  const light = 0.9 + cloud * 0.26 + net * 0.14 + grain * 0.24;
  // Everything is a part of the base colour, because a tint can turn it into any other colour.
  const tone = (from: number, brown: number) => {
    const living = from * light * (1 + vein * 0.42);
    return living + (from * brown * light - living) * spots;
  };
  const height = 0.42 + net * 0.16 + cloud * 0.14 - vein * 0.2 + grain * 0.15;
  return [tone(base[0], 1.1), tone(base[1], 0.72), tone(base[2], 0.6), Math.min(Math.max(height, 0), 1)];
};

export const round = (value: number) => Math.round(value * 4) / 4;

export function leafTexture(length: number, long: number, season: number): TextureSpec {
  const metres = length * 2.15;
  return { metres, reliefDepth: metres * 0.007, vars: { long: round(long), season: round(season) }, pixel, draw: () => {}, relief: () => {} };
}
