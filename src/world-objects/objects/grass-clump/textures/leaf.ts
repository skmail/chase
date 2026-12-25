import type { Draw, Pixel } from "../../../kit/draw.ts";

/** One tile shows this many blades side by side, each with its own middle vein. */
export const LANES = 6;
export const LANE_METRES = 0.016;
export const LEAF_METRES = LANES * LANE_METRES;

/** Parallel veins, a pale middle vein and slow changes of tone along the leaf. `dry` turns it into bleached straw. */
export const leafPixel: Pixel = (x, y, noise, base, vars) => {
  const dry = Number(vars["dry"]);
  const lane = (x / 1024) * 6;
  const t = lane - Math.floor(lane) - 0.5;
  const drift = noise.fbm(x, y, { across: 6, up: 5, octaves: 2 }) * 0.012 * (1 + dry * 2);
  const rib = Math.exp(-(((t + drift * 0.4) / 0.035) ** 2));
  const shoulder = Math.exp(-(((Math.abs(t + drift * 0.4) - 0.06) / 0.03) ** 2));
  const phase = (t + drift) * Math.PI * 2;
  const vein = 0.5 + 0.5 * Math.cos(phase * 20);
  const strong = Math.pow(0.5 + 0.5 * Math.cos(phase * 5), 6);
  const cloud = noise.fbm(x, y, { across: 12, up: 4, octaves: 3 });
  const fibre = noise.fbm(x, y, { across: 160, up: 10, octaves: 2 });
  const grain = noise.fbm(x, y, { across: 150, up: 90, octaves: 2 });
  // Cells between the veins let light through in short dashes.
  const dash = noise.fbm(x, y, { across: 120, up: 34, octaves: 1 }) * (1 - vein);
  const stain = Math.max(0, noise.fbm(x, y, { across: 14, up: 9, octaves: 4 }) - (0.34 - dry * 0.2)) * (1.5 + dry * 1.6);
  const light = 1 + (vein - 0.5) * 0.24 + strong * 0.16 + rib * 0.42 - shoulder * 0.12 + cloud * 0.3 + fibre * 0.2 * (1 + dry) + grain * 0.12 + dash * 0.16;
  const yellow = Math.max(0, cloud) * 0.3 * (1 - dry) + rib * 0.2;
  const brown = Math.min(stain, 0.7);
  const height = 0.42 + vein * 0.16 + strong * 0.12 - rib * 0.3 + shoulder * 0.16 + fibre * 0.14 * (1 + dry) + grain * 0.05 + cloud * 0.05;
  return [
    base[0] * light * (1 + yellow) * (1 - brown * 0.25) + brown * 26,
    base[1] * light * (1 + yellow * 0.3) * (1 - brown * 0.5),
    base[2] * light * (1 - yellow * 0.3) * (1 - brown * 0.6),
    Math.min(Math.max(height, 0), 1),
  ];
};

/** Rust and bites: small long spots that follow the veins. */
export const leafDraw: Draw = (ctx, rng, vars) => {
  const dry = Number(vars["dry"]);
  for (let i = 0; i < 90 + dry * 160; i++) {
    const [x, y] = [rng.range(0, 1024), rng.range(0, 1024)];
    const [w, h] = [rng.range(1.2, 3), rng.range(4, 16)];
    ctx.fillStyle = rng.chance(0.65) ? `rgba(112,62,22,${rng.range(0.25, 0.6)})` : `rgba(236,222,160,${rng.range(0.15, 0.4)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }
};
export const leafRelief: Draw = (ctx, rng, vars) => {
  const dry = Number(vars["dry"]);
  for (let i = 0; i < 40 + dry * 120; i++) {
    const [x, y] = [rng.range(0, 1024), rng.range(0, 1024)];
    ctx.strokeStyle = `rgba(20,20,20,${rng.range(0.15, 0.45)})`;
    ctx.lineWidth = rng.range(1.5, 3);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(-2, 2), y + rng.range(20, 110));
    ctx.stroke();
  }
};
