import type { Draw } from "../../../kit/draw.ts";
import { drawing, noise, num } from "../../../kit/drawing.ts";

/** One tile shows this many blades side by side, each with its own middle vein. */
export const LANES = 6;
export const LANE_METRES = 0.016;
export const LEAF_METRES = LANES * LANE_METRES;

/** Parallel veins, a pale middle vein and slow changes of tone along the leaf. `dry` turns it into bleached straw. */
export const leafPixel = drawing(({ x, y, base, setting }) => {
  const dry = setting("dry");
  const lane = x.over(1024).times(6);
  const t = lane.minus(lane.floor()).minus(0.5);
  const drift = noise.fbm(x, y, { across: 6, up: 5, octaves: 2 }).times(0.012).times(dry.times(2).plus(1));
  const rib = t.plus(drift.times(0.4)).over(0.035).pow(2).times(-1).exp();
  const shoulder = t.plus(drift.times(0.4)).abs().minus(0.06).over(0.03).pow(2).times(-1).exp();
  const phase = t.plus(drift).times(Math.PI).times(2);
  const vein = phase.times(20).cos().times(0.5).plus(0.5);
  const strong = phase.times(5).cos().times(0.5).plus(0.5).pow(6);
  const cloud = noise.fbm(x, y, { across: 12, up: 4, octaves: 3 });
  const fibre = noise.fbm(x, y, { across: 160, up: 10, octaves: 2 });
  const grain = noise.fbm(x, y, { across: 150, up: 90, octaves: 2 });
  // Cells between the veins let light through in short dashes.
  const dash = noise.fbm(x, y, { across: 120, up: 34, octaves: 1 }).times(num(1).minus(vein));
  const stain = noise.fbm(x, y, { across: 14, up: 9, octaves: 4 }).minus(num(0.34).minus(dry.times(0.2))).max(0).times(dry.times(1.6).plus(1.5));
  const light = vein.minus(0.5).times(0.24).plus(1).plus(strong.times(0.16)).plus(rib.times(0.42)).minus(shoulder.times(0.12)).plus(cloud.times(0.3)).plus(fibre.times(0.2).times(dry.plus(1))).plus(grain.times(0.12)).plus(dash.times(0.16));
  const yellow = cloud.max(0).times(0.3).times(num(1).minus(dry)).plus(rib.times(0.2));
  const brown = stain.min(0.7);
  const height = vein.times(0.16).plus(0.42).plus(strong.times(0.12)).minus(rib.times(0.3)).plus(shoulder.times(0.16)).plus(fibre.times(0.14).times(dry.plus(1))).plus(grain.times(0.05)).plus(cloud.times(0.05));
  return [base[0].times(light).times(yellow.plus(1)).times(num(1).minus(brown.times(0.25))).plus(brown.times(26)), base[1].times(light).times(yellow.times(0.3).plus(1)).times(num(1).minus(brown.times(0.5))), base[2].times(light).times(num(1).minus(yellow.times(0.3))).times(num(1).minus(brown.times(0.6))), height.clamp()];
});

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
