/** Sawn wood. A board is a cut through growth rings: arches in its middle, straight lines beside them, and rings that flow around knots. */
import { UNITS, type Pixel } from "../draw.ts";
import { across, chance, clamp, count, setting, step } from "./shapes.ts";

const KNOTS = [[230, 310, 13], [730, 830, 17], [560, 120, 9], [90, 700, 11], [880, 420, 8]] as const;

/**
 * `rings`: lines in a metre, 60 for pine and 120 for oak. `knots`: 0 to 5. `pores`: 0 for pine, 1 for oak and ash. `age`: 0 new, 1 grey and
 * washed out by rain, with the hard lines standing up. `cracks`: 0 to 1, along the grain. `grime`: 0 to 1.
 */
export const sawnWood: Pixel = (x, y, noise, base, vars) => {
  const [rings, pores, age, cracks, grime] = [count(setting(vars.rings, 80), vars.metres, 160), setting(vars.pores, 0.5), setting(vars.age, 0), setting(vars.cracks, 0), setting(vars.grime, 0.25)];
  // Where the bend of the rings is as strong as their row, they close to arches.
  const bend = noise.fbm(x, y, { across: 2, up: 1, octaves: 1 }) * rings * 0.3 + noise.fbm(x, y, { across: 5, up: 2, octaves: 2 }) * 1.6;
  let phase = (x / UNITS) * rings + bend;
  let knot = 0;
  for (const [kx, ky, size] of KNOTS.slice(0, setting(vars.knots, 1))) {
    const [dx, dy] = [across(x, kx), across(y, ky) * 0.42];
    const reach = (dx * dx + dy * dy) / (size * size);
    if (reach > 70) continue;
    phase += 5 * Math.exp(-reach / 9);
    knot = Math.max(knot, step(1.5, 0.5, reach));
  }
  const year = Math.floor(phase);
  const ring = phase - year;
  const own = chance(((year % rings) + rings) % rings);
  // Growth is light and soft in spring, ends dark and hard in autumn, and stops at once.
  const late = (ring < 0.86 ? (ring / 0.86) ** 3 : (1 - ring) / 0.14) * (0.55 + own * 0.75);
  const fibre = noise.fbm(x, y, { across: count(380, vars.metres), up: count(8, vars.metres), octaves: 2 });
  const pore = step(0.24, 0.5, noise.fbm(x, y, { across: count(460, vars.metres), up: count(46, vars.metres), octaves: 1 })) * step(0.75, 0.1, ring) * pores;
  const line = Math.abs(noise.fbm(x + bend * 9, y, { across: 11, up: 1, octaves: 2 }));
  const crack = cracks === 0 ? 0 : step(0.016, 0.003, line) * step(0.2, 0.42, noise.fbm(x, y, { across: 4, up: 3, octaves: 2 }) + cracks * 0.3);
  const heart = noise.fbm(x, y, { across: 2, up: 1, octaves: 2 });
  const dirt = step(0.05, 0.6, noise.fbm(x, y, { across: 4, up: 3, octaves: 3 })) * grime;
  const tone = 1.07 - late * (0.27 - age * 0.05) + fibre * 0.09 + heart * 0.13 + (own - 0.5) * 0.09 - pore * (0.3 - age * 0.12) - knot * 0.36 - crack * 0.6 - dirt * 0.3;
  const warm = (late * 0.06 + knot * 0.08 + heart * 0.03) * (1 - age);
  const grey = (base[0] + base[1] + base[2]) / 3 * (1 + age * 0.12);
  const [r, g, b] = base.map((value) => value + (grey - value) * age * 0.72) as [number, number, number];
  const height = 0.6 + late * (0.07 + age * 0.13) + fibre * 0.05 - pore * (0.16 - age * 0.08) - crack * 0.42 + knot * 0.08;
  return [r * tone * (1 + warm), g * tone, b * tone * (1 - warm * 1.6), clamp(height)];
};
