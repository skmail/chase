import type { Draw, Pixel } from "../../../kit/draw.ts";

/** Dull metal that lies in wet grass: brushed, with stains that start in pits. */
export const metalPixel: Pixel = (x, y, noise, base) => {
  const cloud = noise.fbm(x, y, { across: 4, up: 4, octaves: 4 });
  const brush = noise.fbm(x, y, { across: 8, up: 170, octaves: 2 });
  const grain = noise.fbm(x, y, { across: 120, up: 120, octaves: 2 });
  const rust = Math.min(Math.max(0, noise.fbm(x, y, { across: 9, up: 9, octaves: 5 }) - 0.2) * 2.6, 0.75);
  const light = 1 + cloud * 0.25 + brush * 0.2 + grain * 0.1;
  const mixed = (own: number, stain: number) => own * light * (1 - rust) + stain * (0.8 + grain * 0.5) * rust;
  return [mixed(base[0], 116), mixed(base[1], 74), mixed(base[2], 44), Math.min(Math.max(0.55 + brush * 0.12 - rust * 0.25 + grain * rust * 0.5, 0), 1)];
};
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
