import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num, type Num } from "../../../kit/drawing.ts";

/** The midrib runs up the left edge of the tile, so u = 0 is the middle of every leaf. */
const pixel = drawing(({ x, y, base, setting }) => {
  const across = x.min(num(1024).minus(x));
  const bend = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const cloud = noise.fbm(x.plus(300), y, { across: 4, up: 4, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const net = noise.cells(x.plus(bend.times(12)), y, 70, 70).edge.times(2.2).min(0.5);
  // Side veins leave the midrib forwards and get thinner towards the edge.
  const place = y.minus(across.times(0.7)).minus(bend.times(26)).plus(2048).rest(73.14).plus(73.14).rest(73.14);
  const side = place.min(num(73.14).minus(place)).over(4.5).pow(2).times(-1).exp().times(num(1).minus(across.over(300)).max(0.1));
  const rib = across.over(8).pow(2).times(-1).exp();
  const pale = rib.times(0.42).plus(side.times(0.26)).min(0.5);
  const spots = noise.fbm(x, y.plus(400), { across: 9, up: 9, octaves: 4 }).minus(0.62).plus(setting("old").times(0.3)).max(0).times(1.4);
  const light = cloud.times(0.24).plus(0.95).plus(net.times(0.1)).plus(grain.times(0.22));
  const mix = (from: Num, line: number, brown: number) => {
    const living = from.times(light).plus(num(line).minus(from).times(pale));
    return living.plus(num(brown).minus(living).times(spots.min(0.7)));
  };
  const height = net.times(0.18).plus(0.45).minus(rib.times(0.2)).minus(side.times(0.14)).plus(cloud.times(0.12)).plus(grain.times(0.16));
  return [mix(base[0], 168, 140), mix(base[1], 182, 118), mix(base[2], 120, 70), height.clamp()];
});

export function leafTexture(length: number, old: number): TextureSpec {
  // A few fixed sizes, so that many bushes share a picture.
  const metres = 2 ** (Math.round(Math.log2(length * 1.3) * 2) / 2);
  return { metres, reliefDepth: metres * 0.006, vars: { old: Math.round(old * 4) / 4 }, pixel, draw: () => {}, relief: () => {} };
}
