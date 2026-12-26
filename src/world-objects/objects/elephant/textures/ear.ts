/** One ear on one tile: x runs from the head to the free edge and y from the lobe up. Veins grow out of the root and fork on their way to the edge. */
import type { Draw } from "../../../kit/draw.ts";
import type { Rng } from "../../../kit/rng.ts";
import { drawing, noise, num } from "../../../kit/drawing.ts";

export const earPixel = drawing(({ x, y, base: [r, g, b], setting }) => {
  const deep = setting("wrinkles");
  const tone = noise.fbm(x, y, { across: 4, up: 4, octaves: 3 });
  const lie = noise.fbm(x.plus(71), y.plus(503), { across: 9, up: 9, octaves: 2 });
  // Folds that run out to the edge, and a fine net all over.
  const fold = noise.ridged(x.plus(lie.times(20)), y.plus(tone.times(34)), { across: 3, up: 13, octaves: 3 }).soft(0.62, 0.98);
  const net = num(1).minus(noise.cells(x.plus(lie.times(18)), y.plus(tone.times(14)), 66, 88).edge.soft(0, 0.4));
  const grain = noise.fbm(x, y, { across: 100, up: 100, octaves: 2 });
  const light = num(1.02).minus(fold.times(0.07).times(deep.plus(0.5))).minus(net.times(0.045)).plus(tone.times(0.06)).plus(grain.times(0.03));
  return [r.times(light), g.times(light), b.times(light), num(0.55).minus(fold.times(0.16).times(deep.plus(0.5))).minus(net.times(0.09)).plus(grain.times(0.03))];
});

interface Vein {
  points: readonly (readonly [number, number])[];
  wide: number;
}
/** The first ones leave the root in all directions between lobe and top. Each forks into thinner ones, that go on in nearly the same way. */
function veinsOf(rng: Rng): Vein[] {
  const veins: Vein[] = [];
  const grow = ([fromX, fromY]: readonly [number, number], way: number, wide: number, long: number, depth: number): void => {
    const points: [number, number][] = [[fromX, fromY]];
    let [x, y, own] = [fromX, fromY, way];
    const steps = Math.max(Math.round(long / 22), 3);
    for (let i = 0; i < steps; i++) {
      own += rng.range(-0.17, 0.17);
      x += (Math.cos(own) * long) / steps;
      y += (Math.sin(own) * long) / steps;
      points.push([x, y]);
    }
    veins.push({ points, wide });
    if (depth === 0) return;
    const spread = rng.range(0.26, 0.5);
    grow([x, y], own + spread, wide * 0.7, long * rng.range(0.62, 0.85), depth - 1);
    grow([x, y], own - spread * rng.range(0.6, 1), wide * 0.74, long * rng.range(0.66, 0.9), depth - 1);
    if (depth > 1) grow(points[Math.floor(steps / 2)]!, own + (rng.chance(0.5) ? 0.7 : -0.7), wide * 0.5, long * 0.6, depth - 2);
  };
  for (let i = 0; i < 6; i++) grow([66, 420 + i * 34], -1.12 + (i / 5) * 2.2 + rng.range(-0.08, 0.08), rng.range(6.5, 9), rng.range(140, 185), 3);
  return veins;
}
function strokes(ctx: OffscreenCanvasRenderingContext2D, veins: readonly Vein[], wider: number, alpha: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineCap = ctx.lineJoin = "round";
  for (const { points, wide } of veins) {
    ctx.lineWidth = wide * wider;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
/** Soft: three strokes over each other, each narrower. */
export const drawVeins: Draw = (ctx, rng, vars) => {
  const veins = veinsOf(rng);
  for (const wider of [2, 1.35, 0.75]) strokes(ctx, veins, wider, 0.075 * Number(vars.veins), "#3a2c2a");
};
export const raiseVeins: Draw = (ctx, rng, vars) => {
  const veins = veinsOf(rng);
  for (const wider of [2.3, 1.6, 1, 0.5]) strokes(ctx, veins, wider, 0.16 * Number(vars.veins), "#ffffff");
};
