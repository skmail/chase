import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num, type Num } from "../../../kit/drawing.ts";

/** The midrib runs up the left edge of the tile, so u = 0 is the middle of every leaf. */
const pixel = drawing(({ x, y, base, setting }) => {
  const [long, bands, spots] = [setting("long"), setting("bands"), setting("spots")];
  const vein = num(1).minus(setting("smooth").times(0.85));
  const across = x.min(num(1024).minus(x));
  const bend = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const cloud = noise.fbm(x.plus(200), y, { across: 3, up: 3, octaves: 4 });
  // Side veins leave the midrib forwards and get thinner towards the edge.
  const place = y.minus(across.times(0.62)).minus(across.over(60).times(bend).times(9)).plus(2048).rest(114).plus(114).rest(114);
  const side = place.min(num(114).minus(place)).over(5.5).pow(2).times(-1).exp().times(num(1).minus(across.over(460)).max(0.15)).times(num(1).minus(long)).times(vein);
  const rib = across.over(9).pow(2).times(-1).exp().times(vein);
  const fibre = noise.fbm(x, y, { across: 90, up: 3, octaves: 3 }).times(long);
  const net = noise.cells(x.plus(bend.times(14)), y, 64, 64).edge.times(2.4).min(0.5).times(num(1).minus(long.times(0.8))).times(vein);
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const band = noise.fbm(x.plus(bend.times(60)), y.plus(bend.times(40)), { across: 4, up: 22, octaves: 3 }).times(2.6).plus(0.35).min(1).max(0).times(bands);
  const pale = rib.times(0.5).plus(side.times(0.34)).min(0.6);
  const light = cloud.times(0.24).plus(0.95).plus(net.times(0.1)).plus(grain.times(0.2)).plus(fibre.times(0.3)).plus(band.times(0.55));
  const old = noise.fbm(x, y.plus(400), { across: 6, up: 6, octaves: 4 }).minus(0.42).plus(spots.times(0.45)).times(3).clamp().times(spots.times(1.6).min(0.8));
  const mix = (from: Num, line: number, yellow: number) => {
    const living = from.times(light).plus(num(line).minus(from).times(pale));
    return living.plus(grain.times(0.3).plus(0.85).times(yellow).minus(living).times(old));
  };
  const height = net.times(0.18).plus(0.42).plus(rib.times(0.25)).plus(side.times(0.18)).plus(cloud.times(0.12)).plus(fibre.times(0.25)).plus(grain.times(0.16));
  return [mix(base[0], 176, 178), mix(base[1], 192, 156), mix(base[2], 122, 74), height.clamp()];
});

const round = (value: number) => Math.round(value * 4) / 4;

export function leafTexture(length: number, look: { long: number; bands: number; spots: number; smooth: number }): TextureSpec {
  // A few fixed sizes and looks, so that many plants share a picture.
  const metres = 2 ** (Math.round(Math.log2(length) * 2) / 2);
  return { metres, reliefDepth: metres * 0.008, vars: { long: round(look.long), bands: round(look.bands), spots: round(look.spots), smooth: round(look.smooth) }, pixel, draw: () => {}, relief: () => {} };
}
