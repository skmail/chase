import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const nothing = () => {};

/** Bark of a dead tree: plates that come off and show grey wood with drying cracks, and coal where fire was. */
const deadPixel: Pixel = (x, y, noise, base, vars) => {
  const bend = noise.fbm(x, y, { across: 4, up: 3, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 140, up: 60, octaves: 3 });
  const patch = noise.fbm(x + 300, y, { across: 3, up: 3, octaves: 4 });
  const furrow = noise.ridged(x + bend * 60, y, { across: 14, up: 3, octaves: 3 });
  const barkLight = 0.72 + furrow * 0.4 + grain * 0.3 + patch * 0.3;
  let out: [number, number, number, number] = [base[0] * barkLight, base[1] * barkLight, base[2] * barkLight, 0.5 + furrow * 0.4 + grain * 0.1];
  const place = noise.fbm(x + bend * 30 + 620, y + 140, { across: 4, up: 2, octaves: 4 }) * 0.8 + furrow * 0.12;
  const bare = Math.min(Math.max((Number(vars.bared) * 1.7 - 0.85 - place) / 0.035 + 0.5, 0), 1);
  if (bare > 0) {
    const fibre = noise.fbm(x + bend * 34, y, { across: 52, up: 3, octaves: 3 });
    const crack = Math.max(noise.ridged(x + bend * 34 + 90, y, { across: 9, up: 1, octaves: 2 }) - 0.86, 0) / 0.14;
    const light = 1 + fibre * 0.13 + patch * 0.12 + grain * 0.05 - crack * 0.42;
    const wood = [(base[0] * 0.35 + 122) * light, (base[1] * 0.35 + 112) * light, (base[2] * 0.35 + 97) * light] as const;
    out = [out[0] + (wood[0] - out[0]) * bare, out[1] + (wood[1] - out[1]) * bare, out[2] + (wood[2] - out[2]) * bare, out[3] + (0.24 + fibre * 0.07 - crack * 0.2 - out[3]) * bare];
  }
  const burnt = Number(vars.burnt);
  const coal = Math.min(Math.max((burnt * 1.9 - 0.95 + noise.fbm(x + 80, y + 510, { across: 3, up: 2, octaves: 4 }) * 0.7) / 0.22 + 0.5, 0), 1) * Math.min(burnt * 8, 1);
  if (coal > 0) {
    // Burnt wood shrinks into square blocks with deep cracks between them, grey with ash on their tops.
    const rough = noise.fbm(x + 40, y + 260, { across: 22, up: 16, octaves: 3 });
    const { edge, id } = noise.cells(x + bend * 40 + rough * 20, y + bend * 24 + rough * 16, 24, 13);
    // Some cracks are wide open and others only begin.
    const block = Math.min(Math.max(edge / Math.max(0.12 + patch * 0.12, 0.03), 0.25 + rough * 0.3), 1);
    const ash = Math.max(patch + 0.1, 0) * block;
    const tone = 27 + block * 14 + id * 6 + grain * 7 + ash * 46;
    out = [out[0] + (tone * 1.03 - out[0]) * coal, out[1] + (tone - out[1]) * coal, out[2] + (tone * 0.97 - out[2]) * coal, out[3] + (0.12 + block * 0.6 + grain * 0.05 - out[3]) * coal];
  }
  return out;
};

/** Heartwood that broke in the wind: long fibres, pale in the middle of each. */
const splinterPixel: Pixel = (x, y, noise, base, vars) => {
  const bend = noise.fbm(x, y, { across: 3, up: 2, octaves: 3 });
  const strand = noise.fbm(x + bend * 36, y, { across: 40, up: 2, octaves: 3 });
  const fine = noise.fbm(x + bend * 36, y, { across: 130, up: 8, octaves: 3 });
  const rot = noise.fbm(x + 210, y + 700, { across: 4, up: 3, octaves: 4 });
  const light = (1 + strand * 0.15 + fine * 0.07 + rot * 0.18) * (1 - Number(vars.burnt) * 0.78);
  return [base[0] * light, base[1] * light * (1 - rot * 0.03), base[2] * light * (1 - rot * 0.07), 0.5 + strand * 0.4 + fine * 0.16];
};

export const deadTexture = (metres: number, bared: number, burnt: number): TextureSpec => ({ metres, reliefDepth: metres * 0.018, pixel: deadPixel, draw: nothing, relief: nothing, vars: { bared, burnt } });
export const splinterTexture = (burnt: number): TextureSpec => ({ metres: 0.6, reliefDepth: 0.006, pixel: splinterPixel, draw: nothing, relief: nothing, tuning: { wear: 0.5 }, vars: { burnt } });
