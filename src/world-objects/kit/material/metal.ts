/** Metals by how they were made: dipped in zinc, rolled, cast, brushed. Matte, as everything here. */
import { UNITS, type Pixel } from "../draw.ts";
import { clamp, count, MOST_CELLS, setting, step } from "./shapes.ts";
import { drawing, noise, num, type Num, when } from "../drawing.ts";

/** Rust begins at points, has a hard edge, lifts the metal, and runs down with the rain. */
function rustAt(x: number, y: number, noise: Parameters<Pixel>[2], amount: number): { rust: number; run: number; shade: number } {
  if (amount === 0) return { rust: 0, run: 0, shade: 0 };
  const field = noise.fbm(x, y, { across: 5, up: 5, octaves: 5 });
  const edge = 0.62 - amount * 0.62;
  const below = noise.fbm(x, y + 60, { across: 5, up: 5, octaves: 2 });
  return {
    rust: step(edge, edge + 0.05, field),
    run: step(edge - 0.12, edge + 0.2, below) * step(0.1, 0.5, noise.fbm(x, y, { across: 46, up: 2, octaves: 2 })) * amount,
    shade: noise.fbm(x, y, { across: 40, up: 40, octaves: 3 }),
  };
}
const RUST = [98, 60, 40] as const;

function withRust(x: number, y: number, noise: Parameters<Pixel>[2], [r, g, b, h]: readonly [number, number, number, number], amount: number): [number, number, number, number] {
  const { rust, run, shade } = rustAt(x, y, noise, amount);
  const part = Math.max(rust, run * 0.55);
  const tone = 1 + shade * 0.45;
  return [r + (RUST[0] * tone - r) * part, g + (RUST[1] * tone - g) * part, b + (RUST[2] * tone - b) * part, clamp(h + rust * (0.14 + shade * 0.25))];
}

/** Steel dipped in zinc: flat crystals, each with its own grey and its own fine lines. `rust` 0 to 1. */
export const zincMetal: Pixel = (x, y, noise, base, vars) => {
  const bent = noise.fbm(x, y, { across: 14, up: 14, octaves: 2 }) * 16;
  const size = count(52, vars.metres, MOST_CELLS);
  const { edge, id } = noise.cells(x + bent, y - bent, size, size);
  const turn = id * Math.PI;
  const lines = Math.sin(((x * Math.cos(turn) + y * Math.sin(turn)) / UNITS) * 520 + id * 40);
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 2 });
  const tone = 0.99 + (id - 0.5) * 0.12 + lines * 0.018 + cloud * 0.05 - step(0.07, 0, edge) * 0.05;
  return withRust(x, y, noise, [base[0] * tone, base[1] * tone, base[2] * (tone + (id - 0.5) * 0.02), 0.6 + (id - 0.5) * 0.05 - step(0.06, 0, edge) * 0.05], setting(vars.rust, 0));
};

/** Drawn or ground metal: long fine lines in one direction, with a few deeper ones. `lines` 0 to 1, `rust` 0 to 1. */
export const brushedMetal: Pixel = (x, y, noise, base, vars) => {
  const strength = setting(vars.lines, 0.6);
  const fine = noise.fbm(x, y, { across: 3, up: count(1400, vars.metres), octaves: 2 });
  const band = noise.fbm(x, y, { across: 1, up: 46, octaves: 2 });
  const deep = step(0.5, 0.8, noise.fbm(x, y, { across: 2, up: count(1100, vars.metres), octaves: 1 }));
  const touched = step(0.1, 0.5, noise.fbm(x, y, { across: 4, up: 4, octaves: 2 }));
  const tone = 1 + (fine * 0.13 + band * 0.06 - deep * 0.06) * strength - touched * 0.05;
  return withRust(x, y, noise, [base[0] * tone, base[1] * tone, base[2] * tone, 0.6 + (fine * 0.12 - deep * 0.08) * strength], setting(vars.rust, 0));
};

/** Iron from a sand mould: small round grains, some holes, and dark skin that is worn to grey on the high places. `rust` 0 to 1. */
export const castIron: Pixel = (x, y, noise, base, vars) => {
  const size = count(260, vars.metres, MOST_CELLS);
  const { edge, id } = noise.cells(x, y, size, size);
  const grain = step(0, 0.5, edge) * (0.4 + id * 0.6);
  const hole = id > 0.988 ? step(0.1, 0.4, edge) : 0;
  const wave = noise.fbm(x, y, { across: 7, up: 7, octaves: 3 });
  const worn = step(0.1, 0.5, wave) * grain;
  const tone = 0.88 + grain * 0.13 + wave * 0.09 + worn * 0.16 - hole * 0.25;
  return withRust(x, y, noise, [base[0] * tone, base[1] * tone, base[2] * tone, 0.42 + grain * 0.2 + wave * 0.12 - hole * 0.25], setting(vars.rust, 0));
};

/** Paint on metal: a soft skin like that of an orange, and chips with hard edges through the primer to the metal. `chips` 0 to 1, `rust` 0 to 1 in them. */
export const paintedMetal: Pixel = (x, y, noise, base, vars) => {
  const chips = setting(vars.chips, 0.25);
  const size = count(190, vars.metres);
  const skin = noise.fbm(x, y, { across: size, up: size, octaves: 1 });
  const fade = noise.fbm(x, y, { across: 2, up: 3, octaves: 2 });
  const run = noise.fbm(x, y, { across: 38, up: 2, octaves: 2 }) * 0.02;
  const field = noise.fbm(x, y, { across: 9, up: 9, octaves: 4 }) + noise.fbm(x, y, { across: 3, up: 3, octaves: 1 }) * 0.35;
  const edge = 0.8 - chips * 0.62;
  const [primer, bare] = [step(edge, edge + 0.018, field), step(edge + 0.07, edge + 0.085, field)];
  const tone = 1 + skin * 0.012 + fade * 0.05 + run;
  const steel = 92 + skin * 14;
  const rusty = clamp(setting(vars.rust, 0.6) + noise.fbm(x, y, { across: 30, up: 30, octaves: 2 }) * 0.6) * bare;
  const lit = [base[0] * tone, base[1] * tone, base[2] * tone] as const;
  const under = [150, 142, 130] as const;
  const [r, g, b] = [0, 1, 2].map((c) => {
    const first = lit[c]! + (under[c]! - lit[c]!) * primer;
    const second = first + (steel - first) * bare;
    return second + (RUST[c]! * 1.05 - second) * rusty;
  }) as [number, number, number];
  return [r, g, b, 0.7 + skin * 0.05 - primer * 0.16 - bare * 0.16 + rusty * 0.06];
};

/**
 * Plate that a smith raised with the hammer and then polished: soft waves from the hammer, fine scratches, small dark pits. Old rust grows from
 * brown dots to a dark skin with orange dust. `hammer`, `pits` and `rust` 0 to 1.
 */
export const hammeredSteel: Pixel = (x, y, noise, base, vars) => {
  const [hammer, pits, rust] = [setting(vars.hammer, 0.5), setting(vars.pits, 0.3), setting(vars.rust, 0)];
  const marks = count(34, vars.metres);
  const wave = noise.fbm(x, y, { across: marks, up: marks, octaves: 1 });
  const fine = count(1100, vars.metres);
  const polish = noise.fbm(x, y, { across: 5, up: fine, octaves: 1 }) + noise.fbm(x + y, y, { across: fine, up: 6, octaves: 1 }) * 0.5;
  const cloud = noise.fbm(x, y, { across: 3, up: 3, octaves: 4 });
  const grain = noise.fbm(x, y, { across: count(420, vars.metres), up: count(420, vars.metres), octaves: 2 });
  const pit = step(0.52 - pits * 0.16, 0.72 - pits * 0.16, grain + cloud * 0.18);
  const dark = step(-0.1, 0.6, cloud) * (0.05 + pits * 0.14);
  const field = noise.fbm(x, y, { across: 6, up: 6, octaves: 5 }) + grain * 0.32;
  const edge = 0.95 - rust * 1.25;
  const skin = rust === 0 ? 0 : step(edge - 0.16, edge + 0.22, field);
  const dust = step(-0.15, 0.6, noise.fbm(x, y, { across: 22, up: 22, octaves: 4 }) + grain * 0.3) * skin;
  const tone = 1 + polish * 0.03 * (1 - skin) + wave * 0.02 * hammer + grain * 0.02 - dark - pit * 0.2;
  const brown = dark * 0.35 + pit * 0.2;
  const crust = 1 + grain * 0.22 + cloud * 0.18;
  const mixed = (steel: number, old: number, orange: number) => steel + ((old + (orange - old) * dust) * crust - steel) * skin * 0.92;
  const height = 0.55 + wave * 0.24 * hammer + polish * 0.012 - pit * 0.1 + skin * (0.05 + grain * 0.16);
  return [mixed(base[0] * (tone + brown * 0.1), 66, 112), mixed(base[1] * tone, 50, 74), mixed(base[2] * (tone - brown * 0.18), 41, 50), clamp(height)];
};

/** Steel from a grinding wheel: hair-thin lines around it, faint clouds of oil, and rust that starts in spots and joins. */
export const groundSteel = drawing(({ x, y, base, setting }) => {
  const [rust, worn] = [setting("rust", 0), setting("worn", 0.2)];
  const lines = noise.fbm(x, y, { across: 4, up: 250, octaves: 2 });
  const fine = noise.fbm(x, y, { across: 230, up: 230, octaves: 2 });
  const cloud = noise.fbm(x, y, { across: 4, up: 3, octaves: 4 });
  const edge = num(1.02).minus(rust.times(1.2));
  const skin = when(rust.is(0), 0, noise.fbm(x, y, { across: 9, up: 7, octaves: 5 }).plus(cloud.times(0.25)).plus(fine.times(0.2)).soft(edge.minus(0.12), edge.plus(0.2)));
  const dust = noise.fbm(x, y, { across: 26, up: 26, octaves: 4 }).soft(-0.2, 0.5);
  const tone = lines.times(0.013).plus(1).plus(fine.times(0.012)).plus(cloud.times(0.03)).minus(worn.times(cloud.max(0)).times(0.22));
  const crust = fine.times(0.18).plus(1).plus(cloud.times(0.12));
  const mixed = (steel: Num, old: number, orange: number) => steel.times(tone).times(num(1).minus(skin)).plus(dust.times((orange - old)).plus(old).times(crust).times(skin));
  return [mixed(base[0], 70, 118), mixed(base[1], 52, 76), mixed(base[2], 42, 50), lines.times(0.014).plus(0.55).plus(skin.times(fine.times(0.2).plus(0.1)))];
});
