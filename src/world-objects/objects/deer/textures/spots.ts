import type { Pixel } from "../../../kit/draw.ts";
import { chance, Known } from "../../../kit/known.ts";
import { deerPixel } from "./coat.ts";

const UNITS = 1024;
const [ACROSS, ALONG] = [9, 8] as const;
const wrap = (value: number, period: number) => ((value % period) + period) % period;
/** How far each spot is from the middle of its field, and its size. */
const SPOTS = new Known(ACROSS, ALONG, 3, (c, r) => [(chance(c, r, 0) - 0.5) * 0.6, (chance(r + 9, c, 0) - 0.5) * 0.7, 0.17 + 0.09 * chance(c + 4, r + 7, 0)]);
/** So many of its sizes away from its middle, no hair of a spot is left. */
const FAR = 2;

/** The coat with white spots in loose rows, each with a soft edge of hairs. `spots` is how strong they are. */
export const spottedPixel: Pixel = (x, y, noise, base, vars) => {
  const pixel = deerPixel(x, y, noise, base, vars);
  const fray = noise.fbm(x, y, { across: 90, up: 30, octaves: 2 });
  const [gx, gy] = [(x / UNITS) * ACROSS, (y / UNITS) * ALONG];
  let inside = 0;
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const [column, row] = [Math.floor(gx) + i, Math.floor(gy) + j];
      const at = SPOTS.at(wrap(column, ACROSS), wrap(row, ALONG));
      const [dx, dy, size] = [gx - column - 0.5 - SPOTS.values[at]!, gy - row - 0.5 - SPOTS.values[at + 1]!, SPOTS.values[at + 2]!];
      if (Math.abs(dx) > size * FAR || Math.abs(dy * 0.8) > size * FAR) continue;
      inside = Math.max(inside, 1 - Math.hypot(dx, dy * 0.8) / size + fray * 0.35);
    }
  }
  const t = Math.min(Math.max(inside / 0.28, 0), 1) * Number(vars.spots);
  const light = (pixel[0] + pixel[1] + pixel[2]) / Math.max(base[0] + base[1] + base[2], 1);
  const white = [240, 226, 202] as const;
  return [pixel[0] + (white[0] * light - pixel[0]) * t, pixel[1] + (white[1] * light - pixel[1]) * t, pixel[2] + (white[2] * light - pixel[2]) * t, pixel[3]!];
};
