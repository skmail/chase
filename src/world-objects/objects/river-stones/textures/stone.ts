import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num, when } from "../../../kit/drawing.ts";

const nothing = () => {};

/** Dense stone that sand and water have rubbed dull: soft clouds, faint layers, and here and there a vein of quartz. */
const worn = drawing(({ x, y, base: [r, g, b], setting }) => {
  const [veins, layers] = [setting("veins"), setting("layers")];
  const wide = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const mid = noise.fbm(x.plus(210), y.plus(90), { across: 26, up: 26, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 150, up: 150, octaves: 3 });
  const bend = wide.times(26).plus(mid.times(7));
  const bed = noise.fbm(x.plus(bend), y.plus(bend.times(1.6)), { across: 3, up: 60, octaves: 2 }).times(layers);
  // Two families of cracks that filled with quartz. They run straight on through the rock, and get thin and thick.
  let vein = num(0);
  for (const [a, c, start, thick] of [[2, 3, 0.2, 7], [-3, 1, 0.7, 3.5]] as const) {
    const at = x.plus(bend.times(0.5)).times(a).plus(y.minus(bend.times(0.4)).times(c)).over(1024).plus(start);
    const off = at.minus(at.round()).abs().times(1024).over(Math.hypot(a, c));
    const size = noise.fbm(x.plus(600), y.plus(40), { across: 6, up: 6, octaves: 2 }).times(1.5).plus(0.7).times(thick);
    vein = when(size.above(0.5), vein.max(size.minus(off).over(2.5).plus(0.5).clamp()), vein);
  }
  // Most of the rock has none.
  vein = vein.times(veins.times(noise.fbm(x.plus(330), y.plus(710), { across: 2, up: 2, octaves: 1 }).times(5).plus(0.2).clamp()));
  const light = wide.times(0.12).plus(1).plus(mid.times(0.045)).plus(bed.times(0.2)).plus(fine.times(0.035)).times(vein.times(0.5).plus(1));
  const warm = wide.times(0.035);
  return [r.times(light).times(warm.plus(1)), g.times(light), b.times(light).times(num(1).minus(warm).plus(vein.times(0.04))), mid.times(0.14).plus(0.5).plus(bed.times(0.12)).plus(fine.times(0.1)).plus(vein.times(0.12))];
});
export const stoneTexture = (veins: number, layers: number): TextureSpec => ({
  metres: 0.9, reliefDepth: 0.0035, vars: { veins, layers }, pixel: worn, draw: nothing, relief: nothing, tuning: { wear: 0.12, gaps: 0.25 },
});

/** Twisted straw. */
const twist = drawing(({ x, y, base: [r, g, b] }) => {
  const fibre = noise.fbm(x.plus(y.times(2)), y, { across: 90, up: 12, octaves: 3 });
  const strand = x.times(6).plus(y.times(24)).over(1024).rest(1).plus(1).rest(1).minus(0.5).abs().times(2);
  const light = strand.times(0.12).plus(0.92).plus(fibre.times(0.14)).plus(noise.fbm(x, y, { across: 200, up: 200, octaves: 1 }).times(0.04));
  return [r.times(light), g.times(light), b.times(light), strand.times(0.45).plus(0.25).plus(fibre.times(0.18))];
});
export const ropeTexture: TextureSpec = { metres: 0.4, reliefDepth: 0.005, pixel: twist, draw: nothing, relief: nothing };

/** Galvanised steel that has gone dull. */
const dull = drawing(({ x, y, base: [r, g, b] }) => {
  const cloud = noise.fbm(x, y, { across: 7, up: 7, octaves: 4 });
  const fine = noise.fbm(x, y, { across: 110, up: 110, octaves: 2 });
  const light = cloud.times(0.1).plus(1).plus(fine.times(0.05));
  return [r.times(light).times(cloud.times(0.03).plus(1)), g.times(light), b.times(light), cloud.times(0.12).plus(0.5).plus(fine.times(0.12))];
});
export const steelTexture: TextureSpec = { metres: 0.7, reliefDepth: 0.0012, pixel: dull, draw: nothing, relief: nothing };

/** Wood without bark, silver from sun and water, with long open grain. */
const drift = drawing(({ x, y, base: [r, g, b] }) => {
  const sway = noise.fbm(x, y, { across: 5, up: 3, octaves: 2 }).times(14);
  const grain = noise.fbm(x.plus(sway), y, { across: 70, up: 5, octaves: 3 });
  const crack = noise.ridged(x.plus(sway), y, { across: 18, up: 2, octaves: 2 }).minus(0.86).times(7).clamp();
  const light = grain.times(0.18).plus(1).minus(crack.times(0.35));
  return [r.times(light), g.times(light), b.times(light), grain.times(0.2).plus(0.6).minus(crack.times(0.45))];
});
export const driftTexture: TextureSpec = { metres: 0.6, reliefDepth: 0.003, pixel: drift, draw: nothing, relief: nothing };
