import type { Pixel, TextureVars } from "../../../kit/draw.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { TextureSpec } from "../../../kit/texture.ts";

/** How the rock is made: contrast of the crystals, fine beds, and holes of gas. */
export const ROCKS = {
  granite: { speck: 1, lines: 0, pores: 0 },
  sandstone: { speck: 0.22, lines: 0.6, pores: 0.12 },
  slate: { speck: 0.08, lines: 1, pores: 0 },
  lava: { speck: 0.16, lines: 0, pores: 1 },
  marble: { speck: 0.05, lines: 0.12, pores: 0 },
};
export interface RockLook {
  crystal: number;
  rust: number;
  kind: keyof typeof ROCKS;
  veins: number;
  /** 0 to 255. */
  vein: readonly [number, number, number];
}

/** Interlocked crystals of feldspar, quartz and black mica under a dull weathered skin with rust stains, and other rocks with less of them. */
export function granite({ crystal, rust, kind, veins, vein: [red, green, blue] }: RockLook): TextureSpec {
  return {
    metres: 1.5,
    reliefDepth: 0.009,
    vars: { crystal, rust, veins, red, green, blue, ...ROCKS[kind] },
    pixel(x, y, noise, base, vars) {
      const across = Math.round(1500 / Number(vars.crystal));
      const bend = noise.fbm(x, y, { across: 60, up: 60, octaves: 2 }) * 5;
      const grain = noise.cells(x + bend, y - bend, across, across);
      const fleck = noise.cells(x - bend, y + bend, Math.round(across * 1.9), Math.round(across * 1.9));
      const wide = noise.fbm(x, y, { across: 3, up: 3, octaves: 3 });
      const cloud = noise.fbm(x + 300, y + 90, { across: 7, up: 7, octaves: 3 });
      const mid = noise.fbm(x, y, { across: 22, up: 22, octaves: 3 });
      const fine = noise.fbm(x, y, { across: 190, up: 190, octaves: 2 });

      // Skin: how much the crystals are hidden by weather.
      const skin = Math.min(Math.max(0.5 + cloud * 0.8, 0.15), 0.88);
      let light = 1;
      let warm = 0;
      let height = 0.5 + mid * 0.16 + wide * 0.12 + fine * 0.1;
      if (grain.id < 0.1) {
        light = 0.46;
        height -= 0.1;
      } else if (grain.id < 0.42) {
        light = 0.8 + grain.id * 0.25;
        warm = -0.05;
        height += 0.07;
      } else if (grain.id < 0.72) {
        light = 1.2 + (grain.id - 0.42) * 0.5;
        warm = 0.02;
        height += 0.03;
      } else {
        light = 1.02;
        warm = 0.1;
      }
      if (fleck.id > 0.92) {
        light *= 0.5;
        height -= 0.07;
      }
      height -= Math.max(0.12 - grain.edge, 0) * 0.7;
      const speck = Number(vars.speck);
      if (speck < 1) [light, warm, height] = otherRock(x, y, noise, vars, [light, warm, height, 0.5 + mid * 0.16 + wide * 0.12 + fine * 0.1]);
      light = 1 + (light - 1) * (1 - skin * 0.72) + wide * 0.16 + mid * 0.16 + fine * 0.14;
      warm *= 1 - skin * 0.5;

      const stain = Math.max(noise.fbm(x + 700, y + 400, { across: 4, up: 5, octaves: 4 }) - 0.12, 0) * 1.6 * Number(vars.rust);
      const film = Math.max(noise.fbm(x + 120, y + 640, { across: 6, up: 6, octaves: 4 }) - 0.12, 0) * 1.1;
      light *= 1 - Math.min(film, 0.32) - Math.min(stain, 0.6) * 0.25;
      warm += Math.min(stain, 0.6) * 0.34;
      return [base[0] * light * (1 + warm), base[1] * light * (1 + warm * 0.18), base[2] * light * (1 - warm * 0.75), height];
    },
    draw: (ctx, rng, vars) => hairlines(ctx, rng, vars, [`rgba(${vars.red},${vars.green},${vars.blue},0.45)`, "rgba(40,35,31,0.26)", 1]),
    relief: (ctx, rng, vars) => hairlines(ctx, rng, vars, ["rgba(255,255,255,0.16)", "rgba(0,0,0,0.3)", 1.6]),
  };
}

/** Fewer crystals, and beds or holes instead. Gets and gives light, warmth and height, and the height without crystals. */
function otherRock(x: number, y: number, noise: Parameters<Pixel>[2], vars: TextureVars, [light, warm, height, plain]: [number, number, number, number]): [number, number, number] {
  const [speck, lines, pores] = [Number(vars.speck), Number(vars.lines), Number(vars.pores)];
  const bed = lines > 0 ? noise.fbm(x, y, { across: 3, up: 46, octaves: 4 }) * lines : 0;
  const hole = pores > 0 ? noise.cells(x, y, 74, 74) : { id: 0, edge: 0 };
  const deep = hole.id > 0.5 ? Math.min(Math.max(hole.edge - 0.3, 0) * 3, 1) * pores : 0;
  return [1 + (light - 1) * speck + bed * 0.16 - deep * 0.16, warm * speck + bed * 0.03, plain + (height - plain) * speck + bed * 0.35 - deep * 0.4];
}

/** Hair cracks and veins of pale quartz. The relief has them at the same places as the colour. */
function hairlines(ctx: OffscreenCanvasRenderingContext2D, rng: Rng, vars: TextureVars, [pale, dark, wide]: readonly [string, string, number]): void {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const veins = Math.round(Number(vars.veins) * 8);
  for (let i = 0; i < 5 + veins; i++) {
    const vein = i < veins;
    let [x, y] = [rng.range(0, 1024), rng.range(0, 1024)];
    const turn = rng.range(0, 6.28);
    ctx.strokeStyle = vein ? pale : dark;
    ctx.lineWidth = vein ? 7 : rng.range(0.9, 1.7) * wide;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < (vein ? 24 : 18); k++) {
      // A crack goes around crystals, so it is ragged but keeps its direction.
      const bend = turn + rng.range(-0.75, 0.75);
      x += Math.cos(bend) * 13;
      y += Math.sin(bend) * 13;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
