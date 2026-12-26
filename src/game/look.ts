import type { Look } from '../engine/render/look.ts';
import { smooth } from './world/noise.ts';
import { plainPlace, ROUND, sharesAt, WORLD_LENGTH } from './world/worlds.ts';

/** Early morning in a green wood: the sun comes low through the crowns, warm on cool green shade, and mist lies on the ground. */
const FOREST: Look = {
  sunYaw: 0.24, sunPitch: 0.62,
  zenith: [0.3, 0.46, 0.58], horizon: [0.36, 0.46, 0.42], sunHaze: [0.74, 0.62, 0.38], sun: [1.3, 1.15, 0.85], depth: [0.2, 0.24, 0.18],
  sunLight: [6.4, 5.4, 4], bounce: [0.46, 0.48, 0.27],
  haze: 290, mist: 0.7, mistHigh: 3, roof: 1.45, leafLight: 0.9, wind: 0.3, exposure: 0.92, night: 0,
  shade: [0.9, 0.99, 1.12], shine: [1.05, 1, 0.92], contrast: 0.86, richness: 1.02,
};

/** Late afternoon over golden hills: a low sun ahead, long shadows towards us, and dust that glows in the air. */
const GRASSLAND: Look = {
  sunYaw: -0.42, sunPitch: 0.27,
  zenith: [0.2, 0.38, 0.68], horizon: [0.62, 0.68, 0.72], sunHaze: [1.02, 0.9, 0.72], sun: [1.55, 1.3, 0.95], depth: [0.36, 0.32, 0.26],
  sunLight: [6.9, 6.05, 4.95], bounce: [0.52, 0.47, 0.4],
  haze: 620, mist: 0.3, mistHigh: 5, roof: 1.4, leafLight: 1.1, wind: 0.85, exposure: 0.47, night: 0,
  shade: [0.84, 0.95, 1.2], shine: [1.02, 1, 0.97], contrast: 0.95, richness: 0.94,
};

/** A red canyon: one wall in the sun, one in shade, long shadows across the floor, and red light from the ground. */
const CANYON: Look = {
  sunYaw: -0.95, sunPitch: 0.6,
  zenith: [0.17, 0.34, 0.66], horizon: [0.66, 0.64, 0.62], sunHaze: [1, 0.86, 0.66], sun: [1.5, 1.2, 0.85], depth: [0.4, 0.2, 0.12],
  sunLight: [7.6, 6.3, 4.9], bounce: [0.9, 0.64, 0.52],
  haze: 520, mist: 0.4, mistHigh: 6, roof: 1.5, leafLight: 0.8, wind: 0.4, exposure: 0.72, night: 0,
  shade: [0.88, 0.95, 1.2], shine: [1.03, 1, 0.97], contrast: 0.9, richness: 0.98,
};

/** A marsh after rain: a warm low sun breaks through thin cloud, over blue mist that hugs the wet ground. */
const MARSH: Look = {
  sunYaw: -0.5, sunPitch: 0.33,
  zenith: [0.27, 0.41, 0.56], horizon: [0.4, 0.5, 0.57], sunHaze: [1, 0.8, 0.54], sun: [1.4, 1.15, 0.8], depth: [0.3, 0.37, 0.42],
  sunLight: [5.2, 4.2, 2.9], bounce: [0.15, 0.16, 0.13],
  haze: 240, mist: 1.7, mistHigh: 1.6, roof: 1, leafLight: 0.95, wind: 0.35, exposure: 0.9, night: 0,
  shade: [0.88, 1, 1.12], shine: [1.05, 1, 0.92], contrast: 0.84, richness: 1.04,
};

/** Deep blue evening: the last light comes from behind the old trees, and what glows on the ground is brighter than the sky. */
const TWILIGHT: Look = {
  sunYaw: 0.74, sunPitch: 0.135,
  zenith: [0.1, 0.17, 0.36], horizon: [0.13, 0.23, 0.42], sunHaze: [0.2, 0.26, 0.42], sun: [1.15, 1, 0.78], depth: [0.03, 0.05, 0.1],
  sunLight: [1.7, 2.15, 3.1], bounce: [0.26, 0.36, 0.5],
  haze: 190, mist: 0.75, mistHigh: 2, roof: 0.9, leafLight: 0.8, wind: 0.2, exposure: 1.35, night: 1,
  shade: [0.92, 0.98, 1.14], shine: [1.02, 1, 0.98], contrast: 0.7, richness: 1.08,
};

/** The gate of the canyon: the walls are there, but the sun of the hills is low. So it comes high over the way here, and falls between the walls. */
const GATE: Look = {
  ...CANYON, sunYaw: -0.3, sunPitch: 0.8,
  sunLight: [6.9, 6.05, 4.95], bounce: [0.6, 0.47, 0.38], mist: 0.35, leafLight: 1, wind: 0.7, exposure: 0.48,
};

/** The light of each world, in the order of WORLDS, and that of the gate. */
export const LOOKS: readonly Look[] = [FOREST, GRASSLAND, CANYON, MARSH, TWILIGHT, GATE];
/** Metres before (-) and after the first wall between which the sun climbs, and goes down again: slow, or the shade would leave like a switched lamp. */
const CLIMBS = { from: -205, to: -55, down: -15, gone: 95 } as const;

/** How much of each of LOOKS lights a place. */
export function lightAt(s: number): number[] {
  const place = plainPlace(s) / WORLD_LENGTH;
  const round = place - Math.floor(place / ROUND.length) * ROUND.length;
  const into = (round - ROUND.indexOf('canyon')) * WORLD_LENGTH;
  const gate = smooth(CLIMBS.from, CLIMBS.to, into) * smooth(CLIMBS.gone, CLIMBS.down, into);
  return [...sharesAt(s).map((share) => share * (1 - gate)), gate];
}
