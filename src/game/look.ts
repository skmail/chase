import type { Look } from '../engine/render/look.ts';

/** Early morning in a green wood: the sun comes low through the crowns, warm on cool green shade, and mist lies on the ground. */
const FOREST: Look = {
  sunYaw: 0.24, sunPitch: 0.62,
  zenith: [0.3, 0.46, 0.58], horizon: [0.56, 0.68, 0.6], sunHaze: [0.95, 0.8, 0.5], sun: [1.3, 1.15, 0.85], depth: [0.2, 0.24, 0.18],
  sunLight: [6.2, 5, 3.2], bounce: [0.2, 0.2, 0.1],
  haze: 210, mist: 0.9, mistHigh: 3, roof: 1.15, leafLight: 0.9, wind: 0.3, exposure: 1, night: 0,
};

/** Late afternoon over golden hills: a low sun ahead, long shadows towards us, and dust that glows in the air. */
const GRASSLAND: Look = {
  sunYaw: -0.42, sunPitch: 0.27,
  zenith: [0.27, 0.44, 0.66], horizon: [0.86, 0.74, 0.54], sunHaze: [1.35, 0.92, 0.46], sun: [1.6, 1.25, 0.8], depth: [0.42, 0.31, 0.18],
  sunLight: [8, 5.4, 2.7], bounce: [0.8, 0.53, 0.22],
  haze: 420, mist: 0.35, mistHigh: 5, roof: 1, leafLight: 1.1, wind: 0.85, exposure: 0.88, night: 0,
};

/** A red canyon: one wall in the sun, one in shade, long shadows across the floor, and red light from the ground. */
const CANYON: Look = {
  sunYaw: -0.95, sunPitch: 0.6,
  zenith: [0.24, 0.4, 0.62], horizon: [0.82, 0.58, 0.42], sunHaze: [1.1, 0.7, 0.42], sun: [1.5, 1.2, 0.85], depth: [0.4, 0.2, 0.12],
  sunLight: [7.4, 5.2, 3.1], bounce: [0.98, 0.42, 0.2],
  haze: 300, mist: 0.6, mistHigh: 6, roof: 0.95, leafLight: 0.8, wind: 0.4, exposure: 0.95, night: 0,
};

/** A cool marsh: a pale sun behind thin cloud, and blue-grey mist that hugs the wet ground. */
const MARSH: Look = {
  sunYaw: -0.5, sunPitch: 0.4,
  zenith: [0.4, 0.5, 0.58], horizon: [0.56, 0.65, 0.7], sunHaze: [0.78, 0.78, 0.72], sun: [1, 0.98, 0.9], depth: [0.3, 0.37, 0.42],
  sunLight: [2.3, 2.3, 2.1], bounce: [0.12, 0.15, 0.16],
  haze: 130, mist: 2.6, mistHigh: 1.6, roof: 1, leafLight: 0.7, wind: 0.35, exposure: 1.05, night: 0,
};

/** Deep blue evening: the last light comes from behind the old trees, and what glows on the ground is brighter than the sky. */
const TWILIGHT: Look = {
  sunYaw: 0.74, sunPitch: 0.135,
  zenith: [0.035, 0.07, 0.18], horizon: [0.09, 0.17, 0.33], sunHaze: [0.2, 0.26, 0.42], sun: [1.15, 1, 0.78], depth: [0.03, 0.05, 0.1],
  sunLight: [0.75, 1.05, 1.8], bounce: [0.09, 0.14, 0.22],
  haze: 190, mist: 0.75, mistHigh: 2, roof: 0.9, leafLight: 0.8, wind: 0.2, exposure: 1.35, night: 1,
};

/** The light of each world, in the order of WORLDS. */
export const LOOKS: readonly Look[] = [FOREST, GRASSLAND, CANYON, MARSH, TWILIGHT];
