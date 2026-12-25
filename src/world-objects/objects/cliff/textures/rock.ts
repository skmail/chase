import type { Draw, Pixel } from "../../../kit/draw.ts";
import type { Noise } from "../../../kit/noise.ts";
import type { TextureSpec } from "../../../kit/texture.ts";
import type { Kind } from "../parts/rock.ts";
import { ice, lava, limestone, redSandstone } from "./more.ts";
import { sheets } from "./sheets.ts";

const nothing = () => {};
const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);

/** Faces with ridges between them, as a hammer leaves them, 0 to 1. */
const chiselled = (noise: Noise, x: number, y: number, across: number, up: number) => noise.ridged(x, y, { across, up, octaves: 3 });

/** Few long thin cracks. Stone breaks straight, so each keeps its direction and only jumps a little to the side. */
const cracks = (tone: string, wide: number): Draw => (ctx, rng, { along }) => {
  ctx.lineJoin = "round";
  for (let i = 0; i < 6; i++) {
    let [x, y] = [rng.range(0, 1024), rng.range(0, 1024)];
    // Most run across the layers, some along them.
    const way = (rng.chance(Number(along)) ? 0 : Math.PI / 2) + rng.range(-0.3, 0.3);
    const count = rng.int(7, 20);
    const points = Array.from({ length: count }, () => {
      const bend = way + (rng.chance(0.22) ? rng.range(-1, 1) : rng.range(-0.16, 0.16));
      const long = rng.range(5, 17);
      x += Math.cos(bend) * long;
      y += Math.sin(bend) * long;
      return [x, y] as const;
    });
    ctx.strokeStyle = tone;
    for (let k = 1; k < count; k++) {
      // Thin at both ends.
      ctx.lineWidth = wide * (0.35 + 1.3 * Math.sin((k / count) * Math.PI));
      ctx.beginPath();
      ctx.moveTo(...points[k - 1]!);
      ctx.lineTo(...points[k]!);
      ctx.stroke();
    }
  }
};

/** Grey rock of crystals that broke along joints: large plates, thin cracks, films of iron and black lichen. */
const granite: Pixel = (x, y, noise, [r, g, b], { stains }) => {
  const wide = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const mid = noise.fbm(x, y, { across: 17, up: 17, octaves: 3 });
  const [large, lip] = sheets(noise, x + 210, y + 60, [3, 2, 5]);
  const facet = chiselled(noise, x, y, 7, 6) - 0.5;
  const small = noise.fbm(x + facet * 40, y, { across: 26, up: 22, octaves: 3 });
  const grain = noise.cells(x, y, 260, 260);
  const fine = noise.fbm(x, y, { across: 210, up: 210, octaves: 2 });
  const film = clamp(noise.fbm(x + 90, y + 400, { across: 9, up: 2, octaves: 4 }) * 2 - 0.25) * Number(stains);
  const rust = clamp(noise.fbm(x + 500, y + 100, { across: 5, up: 4, octaves: 4 }) * 2 - 0.35);
  const mineral = grain.id < 0.16 ? -0.13 : grain.id > 0.75 ? 0.07 : 0;
  const light = 1 + large * 0.05 + facet * 0.07 + small * 0.05 + wide * 0.06 + mid * 0.07 + fine * 0.06 + mineral - lip * 0.06 - film * 0.2;
  const warm = rust * 0.09 + wide * 0.02;
  return [r * light * (1 + warm), g * light, b * light * (1 - warm * 1.1), 0.5 + large * 0.2 + facet * 0.15 + small * 0.075 + mid * 0.03 + fine * 0.012];
};

/** Sand in thin sheets: ridges of harder grains, slanting old dunes between them, and small holes that wind and salt made. */
const sandstone: Pixel = (x, y, noise, [r, g, b], { strong, stains }) => {
  const wide = noise.fbm(x, y, { across: 2, up: 3, octaves: 3 });
  const mid = noise.fbm(x, y, { across: 16, up: 20, octaves: 3 });
  const bend = wide * 12 + mid * 3;
  const sheet = noise.fbm(x, y + bend, { across: 2, up: 26, octaves: 3 });
  const thin = noise.fbm(x, y + bend, { across: 3, up: 92, octaves: 2 });
  // Slanting sheets show in some of the layers only.
  const dune = noise.fbm(x, y + x + bend * 2, { across: 2, up: 70, octaves: 2 }) * clamp(noise.fbm(x, y + bend, { across: 1, up: 5, octaves: 1 }) * 3);
  const [plate, lip] = sheets(noise, x + 70, y + bend, [3, 6, 5]);
  const hole = noise.fbm(x, y + bend, { across: 30, up: 60, octaves: 2 });
  const eaten = clamp(noise.fbm(x + 300, y + 200, { across: 4, up: 7, octaves: 2 }) * 3 - 0.6) * clamp(hole * 3.5 - 0.25);
  const fine = noise.fbm(x, y, { across: 230, up: 230, octaves: 2 });
  const film = clamp(noise.fbm(x + 90, y + 400, { across: 10, up: 2, octaves: 4 }) * 2 - 0.3) * Number(stains);
  const much = 0.4 + 0.6 * Number(strong);
  const light = 1 + (sheet * 0.05 + thin * 0.018 + dune * 0.02) * much + plate * 0.05 + mid * 0.06 + fine * 0.07 - eaten * 0.12 - lip * 0.06 - film * 0.2;
  const warm = sheet * 0.025 * much + wide * 0.03;
  return [r * light * (1 + warm), g * light, b * light * (1 - warm * 1.3), 0.54 + (sheet * 0.16 + thin * 0.03 + dune * 0.02) * much + plate * 0.2 + mid * 0.05 + fine * 0.012 - eaten * 0.16];
};

/** Lava that cooled: dense and dark, with the low steps in which each column cracked, and a rusty skin. */
const basalt: Pixel = (x, y, noise, [r, g, b], { stains }) => {
  const wide = noise.fbm(x, y, { across: 4, up: 3, octaves: 3 });
  const mid = noise.fbm(x, y, { across: 20, up: 20, octaves: 3 });
  const step = noise.fbm(x + 40, y + wide * 9 + mid * 4, { across: 5, up: 30, octaves: 2 });
  const [plate, lip] = sheets(noise, x + 70, y, [6, 7, 5]);
  const facet = chiselled(noise, x, y, 13, 16) - 0.5;
  const bubble = noise.cells(x, y, 230, 230);
  const pore = bubble.id > 0.88 ? clamp(bubble.edge * 2.6 - 0.2) : 0;
  const fine = noise.fbm(x, y, { across: 220, up: 220, octaves: 2 });
  const film = clamp(noise.fbm(x + 90, y + 400, { across: 9, up: 2, octaves: 4 }) * 2 - 0.3) * Number(stains);
  const rust = clamp(noise.fbm(x + 500, y + 100, { across: 6, up: 6, octaves: 4 }) * 2.2 - 0.25);
  const light = 1 + wide * 0.09 + mid * 0.09 + step * 0.06 + plate * 0.06 + facet * 0.08 + fine * 0.07 - pore * 0.1 - lip * 0.08 - film * 0.12;
  return [r * light * (1 + rust * 0.13), g * light * (1 + rust * 0.04), b * light * (1 - rust * 0.1), 0.52 + step * 0.075 + plate * 0.18 + facet * 0.12 + mid * 0.05 + fine * 0.014 - pore * 0.04];
};

/** Soft white rock that breaks like shells, with rows of dark flint and yellow runs. */
const chalk: Pixel = (x, y, noise, [r, g, b], { stains }) => {
  const wide = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const mid = noise.fbm(x, y, { across: 14, up: 14, octaves: 3 });
  const [large, lip] = sheets(noise, x + 70, y, [4, 4, 6]);
  const small = chiselled(noise, x + mid * 10, y, 10, 9) - 0.5;
  const fine = noise.fbm(x, y, { across: 210, up: 210, octaves: 2 });
  const sheet = noise.fbm(x, y + wide * 12, { across: 2, up: 14, octaves: 2 });
  // Flint lies in rows, one lump beside the other.
  const row = 1 - Math.abs((((y + wide * 26) / 1024) % 1 + 1) % 1 - 0.5) * 80;
  const lump = noise.cells(x + mid * 14, y + mid * 14, 38, 38);
  const flint = row > -0.6 && lump.id > 0.62 ? clamp((lump.edge * 3 + row * 0.5 - 0.75) * 5) : 0;
  const run = clamp(noise.fbm(x + 90, y + 400, { across: 9, up: 2, octaves: 4 }) * 2 - 0.25) * Number(stains);
  const light = (1 + wide * 0.035 + mid * 0.035 + large * 0.02 + small * 0.03 + sheet * 0.035 + fine * 0.025 - lip * 0.05 - run * 0.13) * (1 - flint * 0.45);
  return [r * light, g * light * (1 - run * 0.025), b * light * (1 - run * 0.15 + flint * 0.1), 0.5 + large * 0.13 + small * 0.12 + mid * 0.05 + sheet * 0.04 + fine * 0.01 + flint * 0.07];
};

/** Clay pressed to thin leaves: they break off in long flat flakes, each a little lower than the last. */
const slate: Pixel = (x, y, noise, [r, g, b], { strong, stains }) => {
  const wide = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
  const mid = noise.fbm(x, y, { across: 14, up: 30, octaves: 3 });
  const bend = wide * 10 + mid * 3;
  const [flake, edge] = sheets(noise, x, y + bend, [3, 12, 6]);
  const [thin, lip] = sheets(noise, x + 300, y + bend, [5, 44, 5]);
  const leaf = noise.fbm(x, y + bend, { across: 3, up: 170, octaves: 2 });
  const fine = noise.fbm(x, y, { across: 210, up: 210, octaves: 1 });
  const film = clamp(noise.fbm(x + 90, y + 400, { across: 6, up: 4, octaves: 4 }) * 2 - 0.3) * Number(stains);
  const rust = clamp(noise.fbm(x + 500, y + 100, { across: 4, up: 14, octaves: 4 }) * 2.2 - 0.5);
  const much = 0.5 + 0.5 * Number(strong);
  const light = 1 + flake * 0.09 + thin * 0.075 + leaf * 0.05 * much + wide * 0.07 + mid * 0.05 + fine * 0.03 - edge * 0.06 - lip * 0.05 - film * 0.12;
  return [r * light * (1 + rust * 0.24), g * light * (1 + rust * 0.07), b * light * (1 - rust * 0.12), 0.52 + flake * 0.2 + thin * 0.13 + leaf * 0.045 * much + mid * 0.03 + fine * 0.01 - edge * 0.05];
};

const PICTURES: Record<Kind, { pixel: Pixel; reliefDepth: number }> = {
  granite: { pixel: granite, reliefDepth: 0.075 },
  sandstone: { pixel: sandstone, reliefDepth: 0.065 },
  basalt: { pixel: basalt, reliefDepth: 0.05 },
  chalk: { pixel: chalk, reliefDepth: 0.075 },
  slate: { pixel: slate, reliefDepth: 0.06 },
  "red sandstone": { pixel: redSandstone, reliefDepth: 0.07 },
  limestone: { pixel: limestone, reliefDepth: 0.08 },
  lava: { pixel: lava, reliefDepth: 0.08 },
  ice: { pixel: ice, reliefDepth: 0.05 },
};
export const rockTexture = (kind: Kind, strong: number, stains: number): TextureSpec => ({
  metres: 3, ...PICTURES[kind], vars: { strong, stains, along: kind === "basalt" || kind === "slate" ? 0.8 : 0.3 }, draw: cracks("rgba(30,26,22,0.22)", 1.1), relief: cracks("rgba(0,0,0,0.4)", 1.9), even: 0.85, tuning: { wear: 0.35 },
});

/** The upper side of a layer: worn by rain and feet, with grit in its hollows and pale crusts of lichen. */
const top: Pixel = (x, y, noise, [r, g, b], { crust }) => {
  const wide = noise.fbm(x, y, { across: 4, up: 4, octaves: 4 });
  const mid = noise.fbm(x, y, { across: 18, up: 18, octaves: 3 });
  const [plate, lip] = sheets(noise, x + 70, y, [4, 4, 5]);
  const grit = noise.cells(x, y, 95, 95);
  const low = clamp(-wide * 2.4 - plate * 0.6);
  const stone = grit.id > 0.5 ? clamp(grit.edge * 2.6) * low : 0;
  const fine = noise.fbm(x, y, { across: 220, up: 220, octaves: 2 });
  const patch = noise.cells(x + mid * 22, y - mid * 22, 21, 21);
  const grown = patch.id > 1 - 0.3 * Number(crust) ? clamp((patch.edge - 0.16) * 6) * clamp(0.75 + fine) : 0;
  const light = 1 + wide * 0.07 + mid * 0.07 + plate * 0.05 + fine * 0.06 + (grit.id - 0.5) * 0.14 * low - lip * 0.05 + grown * 0.09;
  return [r * light, g * light * (1 + grown * 0.02), b * light * (1 - grown * 0.09), 0.5 + plate * 0.2 + mid * 0.07 + wide * 0.05 + fine * 0.016 + stone * 0.08];
};
export const topTexture = (crust: number): TextureSpec => ({ metres: 3, reliefDepth: 0.05, vars: { crust, along: 0.5 }, pixel: top, draw: cracks("rgba(30,26,22,0.2)", 1), relief: cracks("rgba(0,0,0,0.45)", 1.8), even: 0.85, tuning: { wear: 0.35 } });

/** Loose pieces of all sizes: large ones lie on top, small ones fill the gaps between them. */
const heap: Pixel = (x, y, noise, [r, g, b]) => {
  const mid = noise.fbm(x, y, { across: 30, up: 30, octaves: 2 });
  const fine = noise.fbm(x, y, { across: 220, up: 220, octaves: 2 });
  let [height, tone, gap] = [0, 0, 1];
  for (const [across, share, tall] of [[64, 1, 0.24], [27, 0.75, 0.46], [12, 0.42, 0.82]] as const) {
    const stone = noise.cells(x + mid * 5 + across * 7, y + mid * 5, across, across);
    if (stone.id > share) continue;
    const own = (stone.id / share) * 13.7;
    // Broken stones have flat sides, so each one leans its own way and falls off steeply at its edge.
    const lean = noise.fbm(x + own * 71, y + own * 37, { across: Math.round(across / 2), up: Math.round(across / 2), octaves: 1 });
    const body = clamp((stone.edge - 0.07) * 5.5);
    const level = tall * body * (0.8 + 0.4 * lean);
    if (level <= height) continue;
    [height, tone, gap] = [level, own - Math.floor(own) - 0.5, 1 - body];
  }
  const light = 1 + tone * 0.26 + mid * 0.05 + fine * 0.06 - gap * 0.08;
  return [r * light * (1 + tone * 0.04), g * light, b * light * (1 - tone * 0.05), 0.3 + height * 0.62 + fine * 0.014];
};
export const looseTexture: TextureSpec = { metres: 3, reliefDepth: 0.1, pixel: heap, draw: nothing, relief: nothing, even: 0.85, tuning: { wear: 0.35 } };
