import type { Draw, Pixel } from "../../../kit/draw.ts";

/** Rotted sheaths and soil that the roots hold together. */
export const crownPixel: Pixel = (x, y, noise, base) => {
  const bend = noise.fbm(x, y, { across: 4, up: 4, octaves: 2 }) * 70;
  const fibres = noise.ridged(x + bend, y, { across: 26, up: 5, octaves: 3 });
  const crossing = noise.ridged(x, y + bend, { across: 7, up: 22, octaves: 2 });
  const crumbs = noise.cells(x + bend * 0.4, y, 34, 34);
  const cloud = noise.fbm(x, y, { across: 5, up: 5, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 140, up: 140, octaves: 2 });
  const straw = Math.max(0, Math.max(fibres, crossing * 0.95) - 0.62) * 2.2;
  const light = 0.72 + cloud * 0.4 + (crumbs.id - 0.5) * 0.24 + grain * 0.2 + straw * 0.8;
  return [
    base[0] * light + straw * 22,
    base[1] * light + straw * 15,
    base[2] * light + straw * 4,
    Math.min(Math.max(0.25 + straw * 0.5 + Math.min(crumbs.edge, 0.4) * 0.45 + cloud * 0.12 + grain * 0.06, 0), 1),
  ];
};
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
