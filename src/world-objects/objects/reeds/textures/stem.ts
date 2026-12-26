import type { TextureSpec } from "../../../kit/texture.ts";
import { drawing, noise, num, when } from "../../../kit/drawing.ts";

const nothing = () => {};
/** A smooth stem with fine grooves. With `nodes`, a ring and the edge of a leaf sheath stand at a quarter and at three quarters of the picture. */
const stem = drawing(({ x, y, base: [r, g, b], setting }) => {
  const groove = noise.fbm(x, y, { across: 120, up: 3, octaves: 2 });
  const cloud = noise.fbm(x, y, { across: 9, up: 5, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 140, up: 40, octaves: 2 });
  let light = groove.times(0.09).plus(1).plus(cloud.times(0.1)).plus(fine.times(0.05));
  let high = groove.times(0.16).plus(0.45).plus(fine.times(0.08));
  let pale = num(0);
  const isSo1 = setting("nodes").above(0);
  {
    // Height over the next node below, 0 to 1. The picture has its first row at the top.
    const over = num(1024).minus(y).plus(256).rest(512);
    const near = over.min(num(512).minus(over));
    const ring = num(1).minus(near.over(9)).max(0);
    const swell = num(1).minus(near.over(34)).max(0).pow(2);
    pale = when(isSo1, num(1).minus(over.over(190)).max(0).times(0.5), pale);
    light = when(isSo1, light.times(num(1).minus(ring.times(0.32)).plus(swell.times(0.1))), light);
    high = when(isSo1, high.plus(swell.times(0.3).minus(ring.times(0.25))), high);
  }
  return [r.times(light).times(pale.times(0.16).plus(1)), g.times(light).times(pale.times(0.1).plus(1)), b.times(light).times(pale.times(0.12).plus(1)), high];
});
export const stemTexture = (metres: number, nodes: number): TextureSpec => ({
  metres, reliefDepth: 0.0009, vars: { nodes: nodes > 0 ? 1 : 0 }, pixel: stem, draw: nothing, relief: nothing, tuning: { wear: 0.3 },
});

/** The brown cob of a cattail: thousands of tiny threads that stand on end, like velvet. */
const velvet = drawing(({ x, y, base: [r, g, b] }) => {
  const dot = noise.fbm(x, y, { across: 190, up: 190, octaves: 2 });
  const patch = noise.fbm(x, y, { across: 7, up: 9, octaves: 3 });
  const light = dot.times(0.1).plus(1).plus(patch.times(0.09));
  return [r.times(light), g.times(light).times(patch.times(0.02).plus(1)), b.times(light), dot.times(0.28).plus(0.5).plus(patch.times(0.12))];
});
export const velvetTexture: TextureSpec = { metres: 0.12, reliefDepth: 0.0012, pixel: velvet, draw: nothing, relief: nothing, tuning: { wear: 0.3 } };
