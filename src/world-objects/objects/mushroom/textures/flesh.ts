/** Skin, gills and stem of a mushroom. The colours come from the mesh, so these drawings hold only tone, grain and relief. */
import type { Draw, Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num, when } from "../../../kit/drawing.ts";

const nothing: Draw = () => undefined;

const skin = drawing(({ x, y, base: [r, g, b], setting }) => {
  const cracked = setting("cracks");
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const soft = noise.fbm(x, y, { across: 18, up: 18, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 70, up: 70, octaves: 3 });
  let tone = cloud.times(0.05).plus(0.955).plus(soft.times(0.014)).plus(grain.times(0.016));
  let height = soft.times(0.035).plus(0.62).plus(grain.times(0.035)).plus(cloud.times(0.03));
  const isSo1 = cracked.above(0);
  {
    // An old skin dries, shrinks and opens in plates, first where it is driest.
    const bend = 60;
    const { edge } = noise.cells(x.plus(soft.times(bend)), y.plus(cloud.times(bend)), 17, 17);
    const dry = noise.fbm(x, y, { across: 2, up: 2, octaves: 2 }).plus(cracked.times(1.3)).minus(0.75).times(2.4).clamp();
    const open = dry.times(num(1).minus(edge.over(0.2).min(1)).pow(1.5));
    tone = when(isSo1, tone.minus(open.times(0.026)), tone);
    height = when(isSo1, height.minus(open.times(0.07)), height);
  }
  return [r.times(tone), g.times(tone.minus(cloud.times(0.012))), b.times(tone.minus(cloud.times(0.02))), height];
});

const under = drawing(({ x, y, base: [r, g, b], setting }) => {
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const vein = noise.fbm(x, y, { across: 42, up: 9, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 72, up: 72, octaves: 3 });
  let tone = cloud.times(0.03).plus(0.955).plus(vein.times(0.014)).plus(grain.times(0.016));
  let height = vein.times(0.03).plus(0.6).plus(grain.times(0.035)).plus(cloud.times(0.03));
  const isSo2 = setting("pores").above(0);
  {
    const { edge, id } = noise.cells(x.plus(cloud.times(6)), y.plus(vein.times(3)), 110, 110);
    const hole = edge.over(id.times(0.12).plus(0.34)).min(1).pow(1.6);
    tone = when(isSo2, tone.minus(hole.times(0.08)), tone);
    height = when(isSo2, num(0.72).minus(hole.times(0.2)).plus(grain.times(0.05)), height);
  }
  return [r.times(tone), g.times(tone.minus(cloud.times(0.01))), b.times(tone.minus(cloud.times(0.02))), height];
});

const fibres = drawing(({ x, y, base: [r, g, b], setting }) => {
  const age = setting("age");
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const sway = noise.fbm(x, y, { across: 4, up: 6, octaves: 2 }).times(14);
  const strand = noise.fbm(x.plus(sway), y, { across: 46, up: 4, octaves: 3 });
  const thread = noise.fbm(x.plus(sway), y, { across: 150, up: 14, octaves: 2 });
  const grain = noise.fbm(x, y, { across: 72, up: 72, octaves: 3 });
  const tone = cloud.times(0.05).plus(0.95).plus(strand.times(age.times(0.03).plus(0.022))).plus(thread.times(0.014)).plus(grain.times(0.014));
  const height = strand.times(0.055).plus(0.58).plus(thread.times(0.035)).plus(grain.times(0.03));
  return [r.times(tone), g.times(tone.minus(cloud.times(0.012)).minus(strand.times(0.008))), b.times(tone.minus(cloud.times(0.022)).minus(strand.times(0.016))), height];
});

const sheet = (metres: number, pixel: Pixel, vars: Record<string, number>, relief: number): TextureSpec => ({ metres, pixel, draw: nothing, relief: nothing, reliefDepth: metres * relief, vars, tuning: { wear: 0.1 } });

export const skinTexture = (metres: number, cracks: number) => sheet(metres, skin, { cracks }, 0.0035);
export const underTexture = (metres: number, pores: boolean) => sheet(metres, under, { pores: pores ? 1 : 0 }, 0.004);
export const stemTexture = (metres: number, age: number) => sheet(metres, fibres, { age }, 0.0035);
