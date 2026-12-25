import type { Look } from '../engine/render/look.ts';

/** Early morning in a green wood: the sun comes low through the crowns, warm on cool green shade, and mist lies on the ground. */
const FOREST: Look = {
  sunYaw: 0.24, sunPitch: 0.62,
  zenith: [0.3, 0.46, 0.58], horizon: [0.56, 0.68, 0.6], sunHaze: [0.95, 0.8, 0.5], sun: [1.3, 1.15, 0.85], depth: [0.2, 0.24, 0.18],
  sunLight: [6.2, 5, 3.2], bounce: [0.2, 0.2, 0.1],
  haze: 210, mist: 0.9, mistHigh: 3, roof: 1.15, leafLight: 0.9, wind: 0.3, exposure: 1,
};

/** The light of each world, in the order of WORLDS. */
export const LOOKS: readonly Look[] = [FOREST];
