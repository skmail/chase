import type { Look } from '../engine/render/look.ts';

/** Late afternoon: a low warm sun, deep haze, long distances. Two hues only, sand and slate. */
export const LATE_AFTERNOON: Look = {
  sunYaw: -0.22,
  sunPitch: 0.13,
  zenith: [0.13, 0.22, 0.34],
  horizon: [0.52, 0.5, 0.47],
  sunHaze: [0.86, 0.56, 0.33],
  sun: [1.25, 1.02, 0.74],
  depth: [0.2, 0.17, 0.16],
  sunLight: [3.3, 2.3, 1.35],
  haze: 80,
  exposure: 1,
};
