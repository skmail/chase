/** The skin of an elephant: soft cushions between creases, long ones across the drawing and a fine net in between. */
import { drawing, noise, num } from "../../../kit/drawing.ts";

export const hidePixel = drawing(({ x, y, base: [r, g, b], setting }) => {
  const deep = setting("wrinkles");
  const tone = noise.fbm(x, y, { across: 4, up: 4, octaves: 3 });
  const lie = noise.fbm(x.plus(311), y.plus(97), { across: 7, up: 7, octaves: 3 });
  const [px, py] = [x.plus(lie.times(40)), y.plus(tone.times(36)).plus(lie.times(18))];
  // Skin that folds again and again in the same way: long lines that wander, soft cushions between them, and a fine net on each.
  const fold = noise.ridged(px, py, { across: 3, up: 17, octaves: 2 }).soft(0.52, 0.97);
  const cushion = noise.cells(px, py, 13, 37);
  const fine = noise.cells(px.plus(lie.times(14)), py.plus(tone.times(12)), 38, 90);
  const [c, d] = [num(1).minus(cushion.edge.soft(0, 0.62)), num(1).minus(fine.edge.soft(0, 0.55))];
  // Here the folds are strong, and there the skin is nearly smooth.
  const strong = num(0.4).mix(1.15, deep).times(lie.plus(tone.times(0.5)).soft(-0.3, 0.35).times(0.45).plus(0.55));
  const grain = noise.fbm(x, y, { across: 90, up: 90, octaves: 3 });
  const crease = fold.times(0.5).plus(c.times(c).times(0.42)).plus(d.times(0.16)).times(strong);
  const light = num(1.03).minus(crease.times(0.13)).plus(tone.times(0.045)).plus(grain.times(0.03)).plus(cushion.id.minus(0.5).times(0.025));
  return [r.times(light), g.times(light).times(num(1).minus(crease.times(0.01))), b.times(light).times(num(1).minus(crease.times(0.03))), num(0.92).minus(crease.times(0.66)).plus(grain.times(0.035)).plus(cushion.id.minus(0.5).times(0.05))];
});
