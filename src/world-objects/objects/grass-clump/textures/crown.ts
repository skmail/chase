import type { Draw } from "../../../kit/draw.ts";
import { drawing, noise } from "../../../kit/drawing.ts";

/** Rotted sheaths and soil that the roots hold together. */
export const crownPixel = drawing(({ x, y, base }) => {
  const bend = noise.fbm(x, y, { across: 4, up: 4, octaves: 2 }).times(70);
  const fibres = noise.ridged(x.plus(bend), y, { across: 26, up: 5, octaves: 3 });
  const crossing = noise.ridged(x, y.plus(bend), { across: 7, up: 22, octaves: 2 });
  const crumbs = noise.cells(x.plus(bend.times(0.4)), y, 34, 34);
  const cloud = noise.fbm(x, y, { across: 5, up: 5, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 2 });
  const straw = fibres.max(crossing.times(0.95)).minus(0.62).max(0).times(2.2);
  const light = cloud.times(0.4).plus(0.72).plus(crumbs.id.minus(0.5).times(0.24)).plus(grain.times(0.2)).plus(straw.times(0.8));
  return [base[0].times(light).plus(straw.times(22)), base[1].times(light).plus(straw.times(15)), base[2].times(light).plus(straw.times(4)), straw.times(0.5).plus(0.25).plus(crumbs.edge.min(0.4).times(0.45)).plus(cloud.times(0.12)).plus(grain.times(0.06)).clamp()];
});
const strands = (light: boolean): Draw => (ctx, rng) => {
  for (let i = 0; i < 120; i++) {
    const [x, y, turn, reach] = [rng.range(0, 1024), rng.range(0, 1024), rng.range(-0.7, 0.7), rng.range(40, 170)];
    const shade = rng.range(0.25, 0.7);
    ctx.strokeStyle = light ? `rgba(196,164,104,${shade})` : `rgba(240,240,240,${shade})`;
    ctx.lineWidth = rng.range(3, 8);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.sin(turn) * reach * 0.5 + rng.range(-14, 14), y + reach * 0.5, x + Math.sin(turn) * reach, y + Math.cos(turn) * reach);
    ctx.stroke();
  }
};
export const crownDraw = strands(true);
export const crownRelief = strands(false);
