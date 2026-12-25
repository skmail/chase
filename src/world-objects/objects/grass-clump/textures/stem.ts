import type { Draw, Pixel } from "../../../kit/draw.ts";

/** Fine ribs along a round stem or a papery husk. `ribs` is how many fit across the tile. */
export const stemPixel: Pixel = (x, y, noise, base, vars) => {
  const ribs = Number(vars["ribs"]);
  const drift = noise.fbm(x, y, { across: 4, up: 3, octaves: 2 }) * 9;
  const rib = 0.5 + 0.5 * Math.cos(((x + drift) / 1024) * Math.PI * 2 * ribs);
  const cloud = noise.fbm(x, y, { across: 5, up: 4, octaves: 4 });
  const fibre = noise.fbm(x, y, { across: 110, up: 8, octaves: 2 });
  const grain = noise.fbm(x, y, { across: 130, up: 110, octaves: 2 });
  const light = 0.98 + (rib - 0.5) * 0.24 + cloud * 0.36 + fibre * 0.26 + grain * 0.14;
  const warm = Math.max(0, cloud) * 0.35;
  return [
    base[0] * light * (1 + warm * 0.5),
    base[1] * light * (1 - warm * 0.1),
    base[2] * light * (1 - warm * 0.5),
    Math.min(Math.max(0.45 + (rib - 0.5) * 0.4 + fibre * 0.22 + grain * 0.1, 0), 1),
  ];
};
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
