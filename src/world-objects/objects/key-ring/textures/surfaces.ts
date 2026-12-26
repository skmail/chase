import type { Draw, Pixel } from "../../../kit/draw.ts";

const rise = (value: number, low: number, high: number) => {
  const t = Math.min(Math.max((value - low) / (high - low), 0), 1);
  return t * t * (3 - 2 * t);
};
export const nothing: Draw = () => {};

/** Dull forged metal: soft tones where hands touched it, very fine grain. With age, rust spreads in soft fields. */
export const metalPixel: Pixel = (x, y, noise, [r, g, b], vars) => {
  const rust = Number(vars.rust);
  const wide = noise.fbm(x, y, { across: 2, up: 3, octaves: 3 });
  const mid = noise.fbm(x, y, { across: 14, up: 18, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 120, up: 120, octaves: 2 });
  const light = 1 + wide * 0.12 + mid * 0.035 + grain * 0.02;
  let color: [number, number, number] = [r * light, g * light, b * light];
  let height = 0.6 + wide * 0.05 + mid * 0.05 + grain * 0.02;
  if (rust > 0.08) {
    const spread = noise.fbm(x, y, { across: 5, up: 6, octaves: 5 });
    const crust = noise.fbm(x, y, { across: 30, up: 30, octaves: 3 });
    const off = rise(spread + crust * 0.12, 0.62 - rust * 1.05, 0.95 - rust * 0.95) * Math.min(0.35 + rust * 0.6, 0.92);
    const tone = 1 + wide * 0.16 + crust * 0.12 + grain * 0.04;
    const to = [126 * tone, 76 * tone, 48 * tone] as const;
    color = [color[0] + (to[0] - color[0]) * off, color[1] + (to[1] - color[1]) * off, color[2] + (to[2] - color[2]) * off];
    height += off * (0.05 + crust * 0.22);
  }
  return [...color, height];
};

/** Moulded plastic, even and matt. */
export const plasticPixel: Pixel = (x, y, noise, [r, g, b], vars) => {
  const wide = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const skin = noise.fbm(x, y, { across: 100, up: 100, octaves: 2 });
  const light = 1 + wide * (0.04 + Number(vars.rust) * 0.1) + skin * 0.022;
  return [r * light, g * light, b * light, 0.55 + wide * 0.03 + skin * 0.03];
};

/** Leather: a soft net of folds between small smooth fields. */
export const leatherPixel: Pixel = (x, y, noise, [r, g, b]) => {
  const wide = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const fold = noise.ridged(x, y, { across: 60, up: 60, octaves: 2 });
  const grain = noise.fbm(x, y, { across: 110, up: 110, octaves: 2 });
  const light = 1 + wide * 0.12 - fold * 0.025 + grain * 0.02;
  return [r * light, g * light, b * light, 0.62 + wide * 0.06 - fold * 0.07 + grain * 0.02];
};
