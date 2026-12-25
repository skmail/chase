/** The kinds of ground. Another kind is one more entry here and one more drawing. */
import type { SurfaceSpec } from "../../../kit/describe.ts";
import type { Pixel, TextureVars } from "../../../kit/draw.ts";
import { ashFringe, crackedFringe, earthFringe, grassFringe, gravelFringe, leafFringe, mudFringe, pebbleFringe, rockFringe, sandFringe, snowFringe } from "../textures/fringe.ts";
import { forestFloor, grass, rock } from "../textures/grown.ts";
import { gravel, pebbles, sand, snow } from "../textures/loose.ts";
import { clay, dryGrass, field, ice, lava, meadow, meltingSnow, moss, needles, RIDGES, shellBeach, troddenSnow } from "../textures/more.ts";
import { asphalt, bricks, cobbles, concrete, planks, slabs } from "../textures/paved.ts";
import { ash, cracked, earth, mud, nothing } from "../textures/soil.ts";

export const KINDS = [
  "earth", "grass", "mud", "sand", "gravel", "pebbles", "forest floor", "cracked earth", "rock", "snow", "ash",
  "meadow", "dry grass", "moss", "needles", "clay", "field", "shell beach", "trodden snow", "melting snow", "ice", "lava",
  "cobbles", "slabs", "bricks", "planks", "asphalt", "concrete",
] as const;
export type Kind = (typeof KINDS)[number];

/** Side of one tile of every ground texture, in metres. */
export const TILE = 2;

interface Ground {
  color: string;
  pixel: Pixel;
  /** Its loose edge, see `fringe.ts`. */
  fringe: Pixel;
  /** Height of the relief in the texture, in metres. */
  deep: number;
  /** How dark the gaps get. Soft ground has soft shadows. */
  gaps: number;
  /** How far tones that are wider than a hand are taken away, see `even` in the kit. */
  even: number;
  /** Height and roughness of the swells: 1 is trodden earth. */
  swell: number;
  rough: number;
  /** How much higher it lies than bare soil, in metres. */
  lift: number;
  /** Where two kinds meet, the one with the higher number lies over the other: snow over grass, grass over earth, earth over stone. */
  over: number;
  /** How deep feet and wheels go into it: 0 is stone, 1 is snow. */
  soft: number;
  /** Something grows in it, so clumps of grass stand along its border. */
  grows?: true;
}

export const GROUNDS: Record<Kind, Ground> = {
  earth: { color: "#7a6c5c", pixel: earth, fringe: earthFringe, deep: 0.022, gaps: 0.55, even: 0.85, swell: 1, rough: 0.5, lift: 0, over: 12, soft: 0.4 },
  grass: { color: "#727d52", pixel: grass, fringe: grassFringe, deep: 0.016, gaps: 0.22, even: 0.85, swell: 1, rough: 0.35, lift: 0.012, over: 22, soft: 0.12, grows: true },
  mud: { color: "#5f554a", pixel: mud, fringe: mudFringe, deep: 0.026, gaps: 0.45, even: 0.8, swell: 1.05, rough: 0.6, lift: 0, over: 14, soft: 0.95 },
  sand: { color: "#c4b89f", pixel: sand, fringe: sandFringe, deep: 0.012, gaps: 0.12, even: 0.85, swell: 0.95, rough: 0.12, lift: 0.004, over: 17, soft: 0.75 },
  gravel: { color: "#96918a", pixel: gravel, fringe: gravelFringe, deep: 0.018, gaps: 0.26, even: 0.85, swell: 0.7, rough: 0.35, lift: 0.006, over: 9, soft: 0.15 },
  pebbles: { color: "#98938b", pixel: pebbles, fringe: pebbleFringe, deep: 0.032, gaps: 0.32, even: 0.85, swell: 0.75, rough: 0.35, lift: 0.008, over: 8, soft: 0.05 },
  "forest floor": { color: "#706559", pixel: forestFloor, fringe: leafFringe, deep: 0.018, gaps: 0.3, even: 0.85, swell: 1.1, rough: 0.6, lift: 0.006, over: 19, soft: 0.15 },
  "cracked earth": { color: "#a59583", pixel: cracked, fringe: crackedFringe, deep: 0.018, gaps: 0.16, even: 0.85, swell: 0.5, rough: 0.2, lift: 0, over: 10, soft: 0.05 },
  rock: { color: "#8c8982", pixel: rock, fringe: rockFringe, deep: 0.07, gaps: 0.3, even: 0.8, swell: 1.25, rough: 1, lift: 0.004, over: 6, soft: 0 },
  snow: { color: "#e6eaee", pixel: snow, fringe: snowFringe, deep: 0.03, gaps: 0.25, even: 0.8, swell: 1.1, rough: 0.08, lift: 0.018, over: 27, soft: 1 },
  ash: { color: "#84847f", pixel: ash, fringe: ashFringe, deep: 0.02, gaps: 0.25, even: 0.85, swell: 0.9, rough: 0.4, lift: 0.005, over: 15, soft: 0.8 },
  meadow: { color: "#6f7a4c", pixel: meadow, fringe: grassFringe, deep: 0.03, gaps: 0.26, even: 0.85, swell: 1.05, rough: 0.5, lift: 0.02, over: 23, soft: 0.1, grows: true },
  "dry grass": { color: "#a3976f", pixel: dryGrass, fringe: grassFringe, deep: 0.024, gaps: 0.24, even: 0.85, swell: 1, rough: 0.45, lift: 0.014, over: 21, soft: 0.12, grows: true },
  moss: { color: "#6c7847", pixel: moss, fringe: grassFringe, deep: 0.03, gaps: 0.24, even: 0.85, swell: 0.95, rough: 0.55, lift: 0.01, over: 20, soft: 0.2 },
  needles: { color: "#84694f", pixel: needles, fringe: leafFringe, deep: 0.02, gaps: 0.3, even: 0.85, swell: 1.15, rough: 0.7, lift: 0.007, over: 18, soft: 0.15 },
  clay: { color: "#a07c60", pixel: clay, fringe: mudFringe, deep: 0.024, gaps: 0.26, even: 0.85, swell: 0.9, rough: 0.55, lift: 0, over: 11, soft: 0.7 },
  field: { color: "#6d5b4b", pixel: field, fringe: earthFringe, deep: 0.045, gaps: 0.5, even: 0.4, swell: 0.6, rough: 0.25, lift: 0.045, over: 13, soft: 0.7 },
  "shell beach": { color: "#b9ab92", pixel: shellBeach, fringe: sandFringe, deep: 0.022, gaps: 0.24, even: 0.85, swell: 0.85, rough: 0.16, lift: 0.003, over: 16, soft: 0.7 },
  "trodden snow": { color: "#dfe4e9", pixel: troddenSnow, fringe: snowFringe, deep: 0.035, gaps: 0.26, even: 0.8, swell: 0.8, rough: 0.3, lift: 0.012, over: 26, soft: 0.4 },
  "melting snow": { color: "#dde2e6", pixel: meltingSnow, fringe: snowFringe, deep: 0.035, gaps: 0.25, even: 0.5, swell: 1, rough: 0.25, lift: 0.01, over: 25, soft: 0.6 },
  ice: { color: "#8fa3ad", pixel: ice, fringe: snowFringe, deep: 0.01, gaps: 0.12, even: 0.7, swell: 0.12, rough: 0.05, lift: 0.002, over: 24, soft: 0 },
  lava: { color: "#4a4644", pixel: lava, fringe: rockFringe, deep: 0.06, gaps: 0.35, even: 0.8, swell: 1.3, rough: 1, lift: 0.01, over: 7, soft: 0 },
  cobbles: { color: "#8b8780", pixel: cobbles, fringe: pebbleFringe, deep: 0.03, gaps: 0.36, even: 0.85, swell: 0.4, rough: 0.12, lift: 0.004, over: 4, soft: 0 },
  slabs: { color: "#a39b8c", pixel: slabs, fringe: pebbleFringe, deep: 0.024, gaps: 0.34, even: 0.7, swell: 0.3, rough: 0.08, lift: 0.006, over: 2, soft: 0 },
  bricks: { color: "#9a6650", pixel: bricks, fringe: gravelFringe, deep: 0.014, gaps: 0.32, even: 0.85, swell: 0.35, rough: 0.12, lift: 0.004, over: 3, soft: 0 },
  planks: { color: "#97816a", pixel: planks, fringe: leafFringe, deep: 0.02, gaps: 0.5, even: 0.5, swell: 0.15, rough: 0.03, lift: 0.02, over: 5, soft: 0 },
  asphalt: { color: "#6c6b6a", pixel: asphalt, fringe: gravelFringe, deep: 0.022, gaps: 0.32, even: 0.85, swell: 0.4, rough: 0.12, lift: 0.01, over: 1, soft: 0 },
  concrete: { color: "#a5a199", pixel: concrete, fringe: gravelFringe, deep: 0.012, gaps: 0.3, even: 0.8, swell: 0.25, rough: 0.06, lift: 0.01, over: 0, soft: 0 },
};

/** Forms of a kind that are too large for a picture: the ridges of a ploughed field. `x` is a place on the material in metres. */
export const waveOf = (kind: Kind, x: number): number => (kind === "field" ? 0.034 * Math.cos((x / TILE) * RIDGES * Math.PI * 2) : 0);

const varsOf = (kind: Kind, glow: number): TextureVars | undefined => (kind === "lava" ? { glow } : undefined);

/** The same for every object, so all ground of one kind shares one picture. `scale` 2 makes its stones and blades twice as large. */
export function groundSurface(kind: Kind, { scale = 1, glow = 0 } = {}): SurfaceSpec {
  const { color, pixel, deep, gaps, even } = GROUNDS[kind];
  const vars = varsOf(kind, glow);
  return { name: `ground ${kind}`, color, texture: { metres: TILE * scale, reliefDepth: deep * scale, pixel, draw: nothing, relief: nothing, even, ...(vars && { vars }), tuning: { wear: 0.12, gaps } } };
}

/** The strip on which a kind thins out. Only for styles that show hair as cards with holes. */
export function fringeSurface(kind: Kind): SurfaceSpec {
  const { color, fringe, deep } = GROUNDS[kind];
  return { name: `edge of ${kind}`, color, texture: { metres: TILE, reliefDepth: deep * 0.5, pixel: fringe, draw: nothing, relief: nothing, strands: true, tuning: { wear: 0.12, gaps: 0.1 } } };
}
