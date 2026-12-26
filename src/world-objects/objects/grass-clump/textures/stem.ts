import type { Draw } from "../../../kit/draw.ts";
import { drawing, noise, num } from "../../../kit/drawing.ts";

/** Fine ribs along a round stem or a papery husk. `ribs` is how many fit across the tile. */
export const stemPixel = drawing(({ x, y, base, setting }) => {
  const ribs = setting("ribs");
  const drift = noise.fbm(x, y, { across: 4, up: 3, octaves: 2 }).times(9);
  const rib = x.plus(drift).over(1024).times(Math.PI).times(2).times(ribs).cos().times(0.5).plus(0.5);
  const cloud = noise.fbm(x, y, { across: 5, up: 4, octaves: 4 });
  const fibre = noise.fbm(x, y, { across: 110, up: 8, octaves: 2 });
  const grain = noise.fbm(x, y, { across: 130, up: 110, octaves: 2 });
  const light = rib.minus(0.5).times(0.24).plus(0.98).plus(cloud.times(0.36)).plus(fibre.times(0.26)).plus(grain.times(0.14));
  const warm = cloud.max(0).times(0.35);
  return [base[0].times(light).times(warm.times(0.5).plus(1)), base[1].times(light).times(num(1).minus(warm.times(0.1))), base[2].times(light).times(num(1).minus(warm.times(0.5))), rib.minus(0.5).times(0.4).plus(0.45).plus(fibre.times(0.22)).plus(grain.times(0.1)).clamp()];
});
export const stemDraw: Draw = (ctx, rng) => {
  for (let i = 0; i < 110; i++) {
    ctx.strokeStyle = rng.chance(0.5) ? `rgba(74,44,24,${rng.range(0.12, 0.4)})` : `rgba(245,232,190,${rng.range(0.1, 0.3)})`;
    ctx.lineWidth = rng.range(2, 5);
    const [x, y] = [rng.range(0, 1024), rng.range(0, 1024)];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(-4, 4), y + rng.range(20, 130));
    ctx.stroke();
  }
};
export const stemRelief: Draw = (ctx, rng) => {
  for (let i = 0; i < 60; i++) {
    ctx.strokeStyle = `rgba(30,30,30,${rng.range(0.15, 0.4)})`;
    ctx.lineWidth = rng.range(2, 4);
    const [x, y] = [rng.range(0, 1024), rng.range(0, 1024)];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(-4, 4), y + rng.range(20, 90));
    ctx.stroke();
  }
};
