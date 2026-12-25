import type { Pixel } from "../../../kit/draw.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

/** Year rings around the middle of the tile. Wide rings are pale spring wood, and each ends in a thin darker line. */
const ringPixel: Pixel = (x, y, noise, base, vars) => {
  const [dx, dy] = [x - 512, y - 512];
  const away = Math.hypot(dx, dy);
  const bend = noise.fbm(x, y, { across: 5, up: 5, octaves: 3 });
  const drift = noise.fbm(x + 400, y + 90, { across: 3, up: 3, octaves: 2 });
  const line = ((away + bend * 13) / 512) * Number(vars.rings) + drift * 1.4;
  const ring = line - Math.floor(line);
  const late = Math.max(0, (ring - 0.5) / 0.5) ** 2 * (ring > 0.94 ? (1 - ring) / 0.06 : 1);
  const good = 0.5 + 0.5 * Math.sin(Math.floor(line) * 2.4);
  const grain = noise.fbm(x, y, { across: 130, up: 130, octaves: 3 });
  const patch = noise.fbm(x + 700, y + 300, { across: 4, up: 4, octaves: 4 });
  const saw = noise.fbm(x + y * 0.35, y, { across: 5, up: 110, octaves: 2 });
  const heart = 1 - Math.min(Math.max((away + bend * 50 - 210) / 110, 0), 1);
  const light = 1.03 - late * (0.17 + good * 0.13) - good * 0.05 + grain * 0.06 + patch * 0.12 + saw * 0.018 - heart * 0.1;
  return [base[0] * light * (1 + heart * 0.02), base[1] * light * (1 - heart * 0.03), base[2] * light * (1 - heart * 0.1), 0.45 + late * 0.3 + grain * 0.14 + saw * 0.04 + patch * 0.12];
};

/** Wood that split along the grain: long soft fibres. */
const fibrePixel: Pixel = (x, y, noise, base) => {
  const bend = noise.fbm(x, y, { across: 4, up: 2, octaves: 3 });
  const strand = noise.fbm(x + bend * 40, y, { across: 46, up: 3, octaves: 3 });
  const fine = noise.fbm(x + bend * 40, y, { across: 128, up: 10, octaves: 3 });
  const patch = noise.fbm(x + 510, y + 200, { across: 4, up: 3, octaves: 4 });
  const grain = noise.fbm(x, y, { across: 140, up: 90, octaves: 3 });
  const light = 1 + strand * 0.14 + fine * 0.08 + patch * 0.16 + grain * 0.05;
  return [base[0] * light, base[1] * light * (1 - patch * 0.02), base[2] * light * (1 - patch * 0.05), 0.5 + strand * 0.42 + fine * 0.18 + patch * 0.1 + grain * 0.05];
};

/** Rings about a centimetre wide, whatever the size of the tile. */
export const cutTexture = (metres: number): TextureSpec => ({
  metres, reliefDepth: 0.0022, pixel: ringPixel, draw: () => {}, relief: () => {}, tuning: { wear: 0.4 }, vars: { rings: Math.min(15 + Math.round(metres * 17), 42) },
});
export const fibreTexture: TextureSpec = { metres: 0.5, reliefDepth: 0.005, pixel: fibrePixel, draw: () => {}, relief: () => {}, tuning: { wear: 0.5 } };
