import type { Draw } from "../../../kit/draw.ts";
import { drawing, noise, num, type Num } from "../../../kit/drawing.ts";

/** Dull metal that lies in wet grass: brushed, with stains that start in pits. */
export const metalPixel = drawing(({ x, y, base }) => {
  const cloud = noise.fbm(x, y, { across: 4, up: 4, octaves: 4 });
  const brush = noise.fbm(x, y, { across: 8, up: 170, octaves: 2 });
  const grain = noise.fbm(x, y, { across: 120, up: 120, octaves: 2 });
  const rust = noise.fbm(x, y, { across: 9, up: 9, octaves: 5 }).minus(0.2).max(0).times(2.6).min(0.75);
  const light = cloud.times(0.25).plus(1).plus(brush.times(0.2)).plus(grain.times(0.1));
  const mixed = (own: Num, stain: number) => own.times(light).times(num(1).minus(rust)).plus(grain.times(0.5).plus(0.8).times(stain).times(rust));
  return [mixed(base[0], 116), mixed(base[1], 74), mixed(base[2], 44), brush.times(0.12).plus(0.55).minus(rust.times(0.25)).plus(grain.times(rust).times(0.5)).clamp()];
});
export const metalDraw: Draw = (ctx, rng) => {
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = `rgba(235,235,225,${rng.range(0.1, 0.35)})`;
    ctx.lineWidth = rng.range(1.5, 4);
    const [x, y] = [rng.range(0, 1024), rng.range(0, 1024)];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(-90, 90), y + rng.range(-30, 30));
    ctx.stroke();
  }
};
export const metalRelief: Draw = (ctx, rng) => {
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(20,20,20,${rng.range(0.2, 0.5)})`;
    ctx.beginPath();
    ctx.arc(rng.range(0, 1024), rng.range(0, 1024), rng.range(3, 9), 0, Math.PI * 2);
    ctx.fill();
  }
};
