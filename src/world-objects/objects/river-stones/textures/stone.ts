import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

const nothing = () => {};
const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

/** Dense stone that sand and water have rubbed dull: soft clouds, faint layers, and here and there a vein of quartz. */
const worn: Pixel = (x, y, noise, [r, g, b], { veins, layers }) => {
  const wide = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const mid = noise.fbm(x + 210, y + 90, { across: 26, up: 26, octaves: 3 });
  const fine = noise.fbm(x, y, { across: 150, up: 150, octaves: 3 });
  const bend = wide * 26 + mid * 7;
  const bed = noise.fbm(x + bend, y + bend * 1.6, { across: 3, up: 60, octaves: 2 }) * Number(layers);
  // Two families of cracks that filled with quartz. They run straight on through the rock, and get thin and thick.
  let vein = 0;
  for (const [a, c, start, thick] of [[2, 3, 0.2, 7], [-3, 1, 0.7, 3.5]] as const) {
    const at = (a * (x + bend * 0.5) + c * (y - bend * 0.4)) / 1024 + start;
    const off = (Math.abs(at - Math.round(at)) * 1024) / Math.hypot(a, c);
    const size = thick * (0.7 + 1.5 * noise.fbm(x + 600, y + 40, { across: 6, up: 6, octaves: 2 }));
    if (size > 0.5) vein = Math.max(vein, clamp((size - off) / 2.5 + 0.5));
  }
  // Most of the rock has none.
  vein *= Number(veins) * clamp(noise.fbm(x + 330, y + 710, { across: 2, up: 2, octaves: 1 }) * 5 + 0.2);
  const light = (1 + wide * 0.12 + mid * 0.045 + bed * 0.2 + fine * 0.035) * (1 + vein * 0.5);
  const warm = wide * 0.035;
  return [r * light * (1 + warm), g * light, b * light * (1 - warm + vein * 0.04), 0.5 + mid * 0.14 + bed * 0.12 + fine * 0.1 + vein * 0.12];
};
export const stoneTexture = (veins: number, layers: number): TextureSpec => ({
  metres: 0.9, reliefDepth: 0.0035, vars: { veins, layers }, pixel: worn, draw: nothing, relief: nothing, tuning: { wear: 0.12, gaps: 0.25 },
});

/** Twisted straw. */
const twist: Pixel = (x, y, noise, [r, g, b]) => {
  const fibre = noise.fbm(x + y * 2, y, { across: 90, up: 12, octaves: 3 });
  const strand = Math.abs(((((x * 6 + y * 24) / 1024) % 1) + 1) % 1 - 0.5) * 2;
  const light = 0.92 + 0.12 * strand + fibre * 0.14 + noise.fbm(x, y, { across: 200, up: 200, octaves: 1 }) * 0.04;
  return [r * light, g * light, b * light, 0.25 + strand * 0.45 + fibre * 0.18];
};
export const ropeTexture: TextureSpec = { metres: 0.4, reliefDepth: 0.005, pixel: twist, draw: nothing, relief: nothing };

/** Galvanised steel that has gone dull. */
const dull: Pixel = (x, y, noise, [r, g, b]) => {
  const cloud = noise.fbm(x, y, { across: 7, up: 7, octaves: 4 });
  const fine = noise.fbm(x, y, { across: 110, up: 110, octaves: 2 });
  const light = 1 + cloud * 0.1 + fine * 0.05;
  return [r * light * (1 + cloud * 0.03), g * light, b * light, 0.5 + cloud * 0.12 + fine * 0.12];
};
export const steelTexture: TextureSpec = { metres: 0.7, reliefDepth: 0.0012, pixel: dull, draw: nothing, relief: nothing };

/** Wood without bark, silver from sun and water, with long open grain. */
const drift: Pixel = (x, y, noise, [r, g, b]) => {
  const sway = noise.fbm(x, y, { across: 5, up: 3, octaves: 2 }) * 14;
  const grain = noise.fbm(x + sway, y, { across: 70, up: 5, octaves: 3 });
  const crack = clamp((noise.ridged(x + sway, y, { across: 18, up: 2, octaves: 2 }) - 0.86) * 7);
  const light = 1 + grain * 0.18 - crack * 0.35;
  return [r * light, g * light, b * light, 0.6 + grain * 0.2 - crack * 0.45];
};
export const driftTexture: TextureSpec = { metres: 0.6, reliefDepth: 0.003, pixel: drift, draw: nothing, relief: nothing };
