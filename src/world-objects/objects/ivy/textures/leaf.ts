import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, hypot, noise, num, type Num, when } from "../../../kit/drawing.ts";

/** One leaf. The stalk is at the corner of the tile and the tip points up, so it fills less than half of the tile. */
const pixel = drawing(({ x, y, base, setting }) => {
  const long = setting("long");
  // The picture is painted from the top, and leaves count from the bottom.
  const [u, v] = [when(x.below(512), x, x.minus(1024)), when(y.below(512), y.times(-1), num(1024).minus(y))];
  const across = u.abs();
  const reach = hypot(across, v);
  const bend = noise.fbm(x, y, { across: 6, up: 6, octaves: 3 });
  const fade = num(1).minus(reach.over(490).pow(3)).max(0);
  // Broad leaves have main veins like a hand, long ones like a feather.
  const angle = across.atan2(v).plus(bend.times(0.07));
  const line = (at: number, width: number) => angle.minus(at).times(reach).over(width).pow(2).times(-1).exp();
  const hand = line(0.72, 5).max(line(1.35, 4).times(0.8)).max(line(2.1, 3).times(0.6)).times(num(1).minus(long));
  const rib = across.over(num(7).minus(v.max(0).over(512).times(4))).pow(2).times(-1).exp();
  const place = v.minus(across.times(0.7)).plus(bend.times(16)).plus(2048).rest(74).plus(74).rest(74);
  const feather = place.min(num(74).minus(place)).over(4).pow(2).times(-1).exp().times(num(1).minus(across.over(230)).max(0)).times(long.times(0.5).plus(0.35));
  const vein = rib.max(hand).max(feather).times(fade);
  const cloud = noise.fbm(x.plus(300), y, { across: 4, up: 4, octaves: 4 });
  const net = noise.cells(x.plus(bend.times(12)), y, 52, 52).edge.times(2).min(0.5);
  const grain = noise.fbm(x, y, { across: 110, up: 110, octaves: 3 });
  const spots = noise.fbm(x, y.plus(500), { across: 9, up: 9, octaves: 4 }).minus(0.3).plus(setting("season").times(0.22)).times(3.5).clamp().times(setting("season").times(0.4).plus(0.25));
  const light = cloud.times(0.26).plus(0.9).plus(net.times(0.14)).plus(grain.times(0.24));
  // Everything is a part of the base colour, because a tint can turn it into any other colour.
  const tone = (from: Num, brown: number) => {
    const living = from.times(light).times(vein.times(0.42).plus(1));
    return living.plus(from.times(brown).times(light).minus(living).times(spots));
  };
  const height = net.times(0.16).plus(0.42).plus(cloud.times(0.14)).minus(vein.times(0.2)).plus(grain.times(0.15));
  return [tone(base[0], 1.1), tone(base[1], 0.72), tone(base[2], 0.6), height.clamp()];
});

export const round = (value: number) => Math.round(value * 4) / 4;

export function leafTexture(length: number, long: number, season: number): TextureSpec {
  const metres = length * 2.15;
  return { metres, reliefDepth: metres * 0.007, vars: { long: round(long), season: round(season) }, pixel, draw: () => {}, relief: () => {} };
}
