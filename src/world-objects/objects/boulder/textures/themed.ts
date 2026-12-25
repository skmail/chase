import type { TextureSpec } from "../../../kit/texture.ts";

/** Grey weathered root wood without bark: long fibres and drying cracks. */
export const deadWood: TextureSpec = {
  metres: 0.6,
  reliefDepth: 0.007,
  pixel(x, y, noise, base) {
    const bend = noise.fbm(x, y, { across: 4, up: 3, octaves: 3 }) * 46;
    const fibre = noise.ridged(x + bend, y, { across: 26, up: 3, octaves: 4 });
    const hair = noise.fbm(x + bend, y, { across: 150, up: 12, octaves: 2 });
    const patch = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
    const split = Math.max(fibre - 0.78, 0) * 4;
    const light = 0.94 + patch * 0.4 + hair * 0.34 - split * 0.7 + (fibre - 0.5) * 0.1;
    return [base[0] * light, base[1] * light * (1 - patch * 0.06), base[2] * light * (1 - patch * 0.14), 0.62 - split * 0.55 + hair * 0.24 + patch * 0.16];
  },
  draw(ctx, rng) {
    for (let i = 0; i < 12; i++) {
      const [x, y, r] = [rng.range(0, 1024), rng.range(0, 1024), rng.range(9, 24)];
      ctx.strokeStyle = "rgba(48,36,26,0.6)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.6, r, 0, 0, 6.3);
      ctx.stroke();
    }
  },
  relief(ctx, rng) {
    for (let i = 0; i < 12; i++) {
      const [x, y, r] = [rng.range(0, 1024), rng.range(0, 1024), rng.range(9, 24)];
      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.6, r, 0, 0, 6.3);
      ctx.stroke();
    }
  },
};

/** Forged steel that stood outside: dark scale, rust in the low places, scratches. */
export const oldSteel: TextureSpec = {
  metres: 0.5,
  reliefDepth: 0.003,
  pixel(x, y, noise, base) {
    const patch = noise.fbm(x, y, { across: 4, up: 4, octaves: 5 });
    const dent = noise.cells(x + patch * 60, y, 18, 18);
    const fine = noise.fbm(x, y, { across: 160, up: 160, octaves: 3 });
    const mid = noise.fbm(x + 90, y, { across: 26, up: 26, octaves: 3 });
    const rust = Math.min(Math.max(patch * 1.8 + mid * 0.7 + 0.1, 0), 1);
    const light = 0.95 + mid * 0.24 + fine * 0.26 + (dent.id - 0.5) * 0.1;
    return [
      (base[0] * (1 - rust) + 122 * rust) * light,
      (base[1] * (1 - rust) + 70 * rust) * light,
      (base[2] * (1 - rust) + 42 * rust) * light,
      0.5 + Math.min(dent.edge, 0.5) * 0.25 + fine * (0.14 + rust * 0.3) + mid * 0.16 - patch * 0.14,
    ];
  },
  draw(ctx, rng) {
    for (let i = 0; i < 70; i++) {
      const [x, y, turn, long] = [rng.range(0, 1024), rng.range(0, 1024), rng.range(0, 6.3), rng.range(20, 90)];
      ctx.strokeStyle = `rgba(214,214,208,${rng.range(0.12, 0.4)})`;
      ctx.lineWidth = rng.range(1, 2.4);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long);
      ctx.stroke();
    }
  },
  relief() {},
};
