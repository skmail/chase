/** Skin, gills and stem of a mushroom. The colours come from the mesh, so these drawings hold only tone, grain and relief. */
import type { Draw, Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const nothing: Draw = () => undefined;

const skin: Pixel = (x, y, noise, [r, g, b], vars) => {
  const cracked = Number(vars["cracks"]);
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const soft = noise.fbm(x, y, { across: 18, up: 18, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 70, up: 70, octaves: 3 });
  let tone = 0.955 + cloud * 0.05 + soft * 0.014 + grain * 0.016;
  let height = 0.62 + soft * 0.035 + grain * 0.035 + cloud * 0.03;
  if (cracked > 0) {
    // An old skin dries, shrinks and opens in plates, first where it is driest.
    const bend = 60;
    const { edge } = noise.cells(x + soft * bend, y + cloud * bend, 17, 17);
    const dry = Math.min(Math.max((noise.fbm(x, y, { across: 2, up: 2, octaves: 2 }) + cracked * 1.3 - 0.75) * 2.4, 0), 1);
    const open = dry * (1 - Math.min(edge / 0.2, 1)) ** 1.5;
    tone -= open * 0.026;
    height -= open * 0.07;
  }
  return [r * tone, g * (tone - cloud * 0.012), b * (tone - cloud * 0.02), height];
};

const under: Pixel = (x, y, noise, [r, g, b], vars) => {
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const vein = noise.fbm(x, y, { across: 42, up: 9, octaves: 3 });
  const grain = noise.fbm(x, y, { across: 72, up: 72, octaves: 3 });
  let tone = 0.955 + cloud * 0.03 + vein * 0.014 + grain * 0.016;
  let height = 0.6 + vein * 0.03 + grain * 0.035 + cloud * 0.03;
  if (Number(vars["pores"]) > 0) {
    const { edge, id } = noise.cells(x + cloud * 6, y + vein * 3, 110, 110);
    const hole = Math.min(edge / (0.34 + id * 0.12), 1) ** 1.6;
    tone -= hole * 0.08;
    height = 0.72 - hole * 0.2 + grain * 0.05;
  }
  return [r * tone, g * (tone - cloud * 0.01), b * (tone - cloud * 0.02), height];
};

const fibres: Pixel = (x, y, noise, [r, g, b], vars) => {
  const age = Number(vars["age"]);
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const sway = noise.fbm(x, y, { across: 4, up: 6, octaves: 2 }) * 14;
  const strand = noise.fbm(x + sway, y, { across: 46, up: 4, octaves: 3 });
  const thread = noise.fbm(x + sway, y, { across: 150, up: 14, octaves: 2 });
  const grain = noise.fbm(x, y, { across: 72, up: 72, octaves: 3 });
  const tone = 0.95 + cloud * 0.05 + strand * (0.022 + age * 0.03) + thread * 0.014 + grain * 0.014;
  const height = 0.58 + strand * 0.055 + thread * 0.035 + grain * 0.03;
  return [r * tone, g * (tone - cloud * 0.012 - strand * 0.008), b * (tone - cloud * 0.022 - strand * 0.016), height];
};

const sheet = (metres: number, pixel: Pixel, vars: Record<string, number>, relief: number): TextureSpec => ({ metres, pixel, draw: nothing, relief: nothing, reliefDepth: metres * relief, vars, tuning: { wear: 0.1 } });

export const skinTexture = (metres: number, cracks: number) => sheet(metres, skin, { cracks }, 0.0035);
export const underTexture = (metres: number, pores: boolean) => sheet(metres, under, { pores: pores ? 1 : 0 }, 0.004);
export const stemTexture = (metres: number, age: number) => sheet(metres, fibres, { age }, 0.0035);
