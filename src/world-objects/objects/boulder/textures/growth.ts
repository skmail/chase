import type { TextureSpec } from "../../../kit/texture.ts";

/** Crust lichen: small cracked plates with darker cups. */
export const lichenCrust: TextureSpec = {
  metres: 0.32,
  reliefDepth: 0.0035,
  pixel(x, y, noise, base) {
    const bend = noise.fbm(x, y, { across: 14, up: 14, octaves: 3 }) * 34;
    const plate = noise.cells(x + bend, y - bend, 40, 40);
    const lobe = noise.cells(x - bend, y + bend, 13, 13);
    const patch = noise.fbm(x, y, { across: 4, up: 4, octaves: 4 });
    const fine = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
    const gap = Math.min(plate.edge * 5, 1);
    const light = 0.84 + patch * 0.3 + (plate.id - 0.5) * 0.2 + fine * 0.22 + Math.min(lobe.edge, 0.4) * 0.3 - (1 - gap) * 0.2;
    return [base[0] * light, base[1] * light * (1 + patch * 0.05), base[2] * light * (1 - patch * 0.16), 0.28 + gap * 0.34 + lobe.edge * 0.22 + fine * 0.2 + patch * 0.12];
  },
  draw(ctx, rng) {
    for (let i = 0; i < 90; i++) {
      const [x, y, r] = [rng.range(0, 1024), rng.range(0, 1024), rng.range(5, 13)];
      ctx.fillStyle = "rgba(52,44,34,0.5)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 6.3);
      ctx.fill();
    }
  },
  relief(ctx, rng) {
    for (let i = 0; i < 90; i++) {
      const [x, y, r] = [rng.range(0, 1024), rng.range(0, 1024), rng.range(5, 13)];
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = r * 0.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 6.3);
      ctx.stroke();
    }
  },
};

/** Moss: soft cushions made of thousands of small green stars. */
export const mossCushion: TextureSpec = {
  metres: 0.5,
  reliefDepth: 0.012,
  pixel(x, y, noise, base) {
    const bend = noise.fbm(x, y, { across: 9, up: 9, octaves: 3 }) * 40;
    const cushion = noise.cells(x + bend, y + bend, 9, 9);
    const star = noise.cells(x + bend * 0.3, y - bend * 0.3, 78, 78);
    const patch = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
    const fine = noise.fbm(x, y, { across: 170, up: 170, octaves: 2 });
    const dome = Math.min(cushion.edge * 1.5, 1);
    const tip = Math.min(star.edge * 2.2, 1);
    const light = 0.6 + dome * 0.24 + tip * 0.34 + patch * 0.34 + fine * 0.3 + (star.id - 0.5) * 0.22;
    const dry = Math.max(patch + (cushion.id - 0.5) * 0.5, 0);
    return [base[0] * light * (1 + dry * 0.55), base[1] * light * (1 + dry * 0.12), base[2] * light * (1 - dry * 0.2), 0.12 + dome * 0.4 + tip * 0.3 + fine * 0.2];
  },
  draw(ctx, rng) {
    for (let i = 0; i < 260; i++) {
      const [x, y, turn] = [rng.range(0, 1024), rng.range(0, 1024), rng.range(0, 6.3)];
      ctx.strokeStyle = rng.chance(0.3) ? "rgba(150,112,58,0.5)" : "rgba(190,205,110,0.3)";
      ctx.lineWidth = rng.range(1.5, 3);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(turn) * 15, y + Math.sin(turn) * 15);
      ctx.stroke();
    }
  },
  relief() {},
};


/** Old snow: soft hollows and fine grains. */
export const snowCrust: TextureSpec = {
  metres: 1.2,
  reliefDepth: 0.004,
  draw() {},
  relief() {},
  pixel(x, y, noise, base) {
    const wide = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
    const fine = noise.fbm(x + 90, y, { across: 210, up: 210, octaves: 2 });
    const light = 1 + wide * 0.035 + fine * 0.05;
    return [base[0] * light, base[1] * light, base[2] * (1 + (light - 1) * 0.6), 0.5 + wide * 0.4 + fine * 0.12];
  },
};
