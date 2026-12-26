import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num, type Num, pick } from "../../../kit/drawing.ts";

const nothing = () => {};

/** Bark of a dead tree: plates that come off and show grey wood with drying cracks, and coal where fire was. */
const deadPixel = drawing(({ x, y, base, setting }) => {
  const bend = noise.fbm(x, y, { across: 4, up: 3, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 140, up: 60, octaves: 3 });
  const patch = noise.fbm(x.plus(300), y, { across: 3, up: 3, octaves: 4 });
  const furrow = noise.ridged(x.plus(bend.times(60)), y, { across: 14, up: 3, octaves: 3 });
  const barkLight = furrow.times(0.4).plus(0.72).plus(grain.times(0.3)).plus(patch.times(0.3));
  let out: [Num, Num, Num, Num] = [base[0].times(barkLight), base[1].times(barkLight), base[2].times(barkLight), furrow.times(0.4).plus(0.5).plus(grain.times(0.1))];
  const place = noise.fbm(x.plus(bend.times(30)).plus(620), y.plus(140), { across: 4, up: 2, octaves: 4 }).times(0.8).plus(furrow.times(0.12));
  const bare = setting("bared").times(1.7).minus(0.85).minus(place).over(0.035).plus(0.5).clamp();
  const isSo1 = bare.above(0);
  {
    const fibre = noise.fbm(x.plus(bend.times(34)), y, { across: 52, up: 3, octaves: 3 });
    const crack = noise.ridged(x.plus(bend.times(34)).plus(90), y, { across: 9, up: 1, octaves: 2 }).minus(0.86).max(0).over(0.14);
    const light = fibre.times(0.13).plus(1).plus(patch.times(0.12)).plus(grain.times(0.05)).minus(crack.times(0.42));
    const wood: [Num, Num, Num] = ([base[0].times(0.35).plus(122).times(light), base[1].times(0.35).plus(112).times(light), base[2].times(0.35).plus(97).times(light)] as [Num, Num, Num]);
    out = pick(isSo1, [out[0].plus(wood[0].minus(out[0]).times(bare)), out[1].plus(wood[1].minus(out[1]).times(bare)), out[2].plus(wood[2].minus(out[2]).times(bare)), out[3].plus(fibre.times(0.07).plus(0.24).minus(crack.times(0.2)).minus(out[3]).times(bare))], out);
  }
  const burnt = setting("burnt");
  const coal = burnt.times(1.9).minus(0.95).plus(noise.fbm(x.plus(80), y.plus(510), { across: 3, up: 2, octaves: 4 }).times(0.7)).over(0.22).plus(0.5).clamp().times(burnt.times(8).min(1));
  const isSo2 = coal.above(0);
  {
    // Burnt wood shrinks into square blocks with deep cracks between them, grey with ash on their tops.
    const rough = noise.fbm(x.plus(40), y.plus(260), { across: 22, up: 16, octaves: 3 });
    const { edge, id } = noise.cells(x.plus(bend.times(40)).plus(rough.times(20)), y.plus(bend.times(24)).plus(rough.times(16)), 24, 13);
    // Some cracks are wide open and others only begin.
    const block = edge.over(patch.times(0.12).plus(0.12).max(0.03)).max(rough.times(0.3).plus(0.25)).min(1);
    const ash = patch.plus(0.1).max(0).times(block);
    const tone = block.times(14).plus(27).plus(id.times(6)).plus(grain.times(7)).plus(ash.times(46));
    out = pick(isSo2, [out[0].plus(tone.times(1.03).minus(out[0]).times(coal)), out[1].plus(tone.minus(out[1]).times(coal)), out[2].plus(tone.times(0.97).minus(out[2]).times(coal)), out[3].plus(block.times(0.6).plus(0.12).plus(grain.times(0.05)).minus(out[3]).times(coal))], out);
  }
  return out;
});

/** Heartwood that broke in the wind: long fibres, pale in the middle of each. */
const splinterPixel = drawing(({ x, y, base, setting }) => {
  const bend = noise.fbm(x, y, { across: 3, up: 2, octaves: 3 });
  const strand = noise.fbm(x.plus(bend.times(36)), y, { across: 40, up: 2, octaves: 3 });
  const fine = noise.fbm(x.plus(bend.times(36)), y, { across: 130, up: 8, octaves: 3 });
  const rot = noise.fbm(x.plus(210), y.plus(700), { across: 4, up: 3, octaves: 4 });
  const light = strand.times(0.15).plus(1).plus(fine.times(0.07)).plus(rot.times(0.18)).times(num(1).minus(setting("burnt").times(0.78)));
  return [base[0].times(light), base[1].times(light).times(num(1).minus(rot.times(0.03))), base[2].times(light).times(num(1).minus(rot.times(0.07))), strand.times(0.4).plus(0.5).plus(fine.times(0.16))];
});

export const deadTexture = (metres: number, bared: number, burnt: number): TextureSpec => ({ metres, reliefDepth: metres * 0.018, pixel: deadPixel, draw: nothing, relief: nothing, vars: { bared, burnt } });
export const splinterTexture = (burnt: number): TextureSpec => ({ metres: 0.6, reliefDepth: 0.006, pixel: splinterPixel, draw: nothing, relief: nothing, tuning: { wear: 0.5 }, vars: { burnt } });
