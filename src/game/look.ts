import type { Look } from '../engine/render/look.ts';
import { smooth } from './world/noise.ts';
import { plainPlace, ROUND, ROUND_LENGTH, sharesAt, WORLD_LENGTH } from './world/worlds.ts';

/** Early morning in a green wood: the sun comes low through the crowns, warm on cool green shade, and mist lies on the ground. */
const FOREST: Look = {
  zenith: [0.3, 0.46, 0.58], horizon: [0.36, 0.46, 0.42], sunHaze: [0.74, 0.62, 0.38], sun: [1.3, 1.15, 0.85], depth: [0.2, 0.24, 0.18],
  sunLight: [6.4, 5.4, 4], bounce: [0.46, 0.48, 0.27],
  haze: 290, mist: 0.7, mistHigh: 3, dust: { reach: 95, size: 1, strong: 1, soft: 0.25 }, roof: 1.45, leafLight: 0.9, wind: 0.3, exposure: 0.92, night: 0,
  shade: [0.9, 0.99, 1.12], shine: [1.05, 1, 0.92], contrast: 0.86, richness: 1.02,
};

/** Late afternoon over golden hills: a low sun ahead, long shadows towards us, and dust that glows in the air. */
const GRASSLAND: Look = {
  zenith: [0.34, 0.6, 1.02], horizon: [1.12, 1.18, 1.26], sunHaze: [1.72, 1.6, 1.44], sun: [1.55, 1.3, 0.95], depth: [0.36, 0.32, 0.26],
  sunLight: [6.9, 6.05, 4.95], bounce: [0.52, 0.47, 0.4],
  haze: 470, mist: 0.5, mistHigh: 10, dust: { reach: 260, size: 2.6, strong: 1.3, soft: 1 }, roof: 0.8, leafLight: 1.1, wind: 0.85, exposure: 0.47, night: 0,
  shade: [0.84, 0.95, 1.2], shine: [1.02, 1, 0.97], contrast: 0.95, richness: 0.94,
};

/** A red canyon: one wall in the sun, one in shade, long shadows across the floor, and red light from the ground. */
const CANYON: Look = {
  zenith: [0.24, 0.46, 0.84], horizon: [0.98, 0.88, 0.8], sunHaze: [1.42, 1.16, 0.88], sun: [1.5, 1.2, 0.85], depth: [0.4, 0.2, 0.12],
  sunLight: [7.6, 6.3, 4.9], bounce: [0.9, 0.64, 0.52],
  haze: 380, mist: 1, mistHigh: 14, dust: { reach: 240, size: 2.2, strong: 1.5, soft: 1 }, roof: 1.08, leafLight: 0.8, wind: 0.4, exposure: 0.72, night: 0,
  shade: [0.88, 0.95, 1.2], shine: [1.03, 1, 0.97], contrast: 0.9, richness: 0.98,
};

/** A marsh after rain: a warm low sun breaks through thin cloud, over blue mist that hugs the wet ground. */
const MARSH: Look = {
  zenith: [0.27, 0.41, 0.56], horizon: [0.4, 0.5, 0.57], sunHaze: [1, 0.8, 0.54], sun: [1.4, 1.15, 0.8], depth: [0.3, 0.37, 0.42],
  sunLight: [5.2, 4.2, 2.9], bounce: [0.15, 0.16, 0.13],
  haze: 240, mist: 1.7, mistHigh: 1.6, dust: { reach: 95, size: 1, strong: 1, soft: 0.6 }, roof: 1, leafLight: 0.95, wind: 0.35, exposure: 0.9, night: 0,
  shade: [0.88, 1, 1.12], shine: [1.05, 1, 0.92], contrast: 0.84, richness: 1.04,
};

/** Deep blue evening: the last light comes from behind the old trees, and what glows on the ground is brighter than the sky. */
const TWILIGHT: Look = {
  zenith: [0.1, 0.17, 0.36], horizon: [0.13, 0.23, 0.42], sunHaze: [0.2, 0.26, 0.42], sun: [1.15, 1, 0.78], depth: [0.03, 0.05, 0.1],
  sunLight: [1.7, 2.15, 3.1], bounce: [0.26, 0.36, 0.5],
  haze: 190, mist: 0.75, mistHigh: 2, dust: { reach: 95, size: 1, strong: 1, soft: 0.35 }, roof: 0.9, leafLight: 0.8, wind: 0.2, exposure: 1.35, night: 1,
  shade: [0.92, 0.98, 1.14], shine: [1.02, 1, 0.98], contrast: 0.7, richness: 1.08,
};

/** The gate of the canyon: the walls are there already, in the light of the hills. */
const GATE: Look = {
  ...CANYON,
  sunLight: [6.9, 6.05, 4.95], bounce: [0.6, 0.47, 0.38], mist: 0.45, leafLight: 1, wind: 0.7, exposure: 0.48,
};

/** The light of each world, in the order of WORLDS, and that of the gate. */
export const LOOKS: readonly Look[] = [FOREST, GRASSLAND, CANYON, MARSH, TWILIGHT, GATE];
/** Metres before (-) and after the first wall between which the light of the gate comes and goes. */
const CLIMBS = { from: -205, to: -55, down: -15, gone: 95 } as const;

/** Metres in which the light of one world goes over into the next one: longer than the land takes, so that nobody sees a lamp that is switched. */
const FADES = 220;

/** How much of each of LOOKS lights a place. */
export function lightAt(s: number): number[] {
  const place = plainPlace(s) / WORLD_LENGTH;
  const round = place - Math.floor(place / ROUND.length) * ROUND.length;
  const into = (round - ROUND.indexOf('canyon')) * WORLD_LENGTH;
  const gate = smooth(CLIMBS.from, CLIMBS.to, into) * smooth(CLIMBS.gone, CLIMBS.down, into);
  return [...sharesAt(s, undefined, FADES).map((share) => share * (1 - gate)), gate];
}

/**
 * One sun goes in one slow arc over the whole round. `at`: metres of the round, `yaw` and `pitch`: degrees. It stands low over the hills, climbs before the
 * canyon so that it falls between the walls, sinks over the marsh, and is a moon low behind the old trees.
 */
const ARC = [
  { at: 340, yaw: 14, pitch: 35.5 }, { at: 630, yaw: -24, pitch: 16 }, { at: 850, yaw: -22, pitch: 40 }, { at: 1050, yaw: -50, pitch: 34 }, { at: 1200, yaw: -50, pitch: 34 },
  { at: 1450, yaw: -14, pitch: 19 }, { at: 1840, yaw: 42, pitch: 8 }, { at: 2020, yaw: 42, pitch: 8 }, { at: 2300, yaw: 14, pitch: 35.5 }, { at: 340 + ROUND_LENGTH, yaw: 14, pitch: 35.5 },
] as const;
/** Metres before and after a place over which the arc is smoothed, and in how many steps. */
const SMOOTH = { reach: 60, steps: 4 } as const;

function arcAt(plain: number): { yaw: number; pitch: number } {
  const first = ARC[0].at;
  // The first morning stands still: the entrance and the whole wood are made for this light.
  const at = plain < first ? first : first + ((plain - first) % ROUND_LENGTH);
  const next = Math.max(ARC.findIndex((key) => key.at > at), 1);
  const [a, b] = [ARC[next - 1], ARC[next]];
  const part = (at - a.at) / (b.at - a.at);
  return { yaw: a.yaw + (b.yaw - a.yaw) * part, pitch: a.pitch + (b.pitch - a.pitch) * part };
}

/** Where the sun stands at a place of the way, in radians. */
export function sunAt(s: number): { yaw: number; pitch: number } {
  const plain = plainPlace(s);
  const sun = { yaw: 0, pitch: 0 };
  const turn = Math.PI / 180 / (SMOOTH.steps * 2 + 1);
  for (let k = -SMOOTH.steps; k <= SMOOTH.steps; k++) {
    const { yaw, pitch } = arcAt(plain + (k / SMOOTH.steps) * SMOOTH.reach);
    sun.yaw += yaw * turn;
    sun.pitch += pitch * turn;
  }
  return sun;
}
