/** Made by tools/sound/cut.py: how many sounds each file of public/sound holds, and the seconds of each one. */
export const TAKES = {
  splash: { count: 6, seconds: 0.21 },
  landing: { count: 1, seconds: 0.55 },
  breath: { count: 3, seconds: 0.28 },
  twigs: { count: 5, seconds: 0.11 },
  plunge: { count: 2, seconds: 0.85 },
  snort: { count: 2, seconds: 0.65 },
  wings: { count: 1, seconds: 1.3 },
  stones: { count: 1, seconds: 1.6 },
  robin: { count: 2, seconds: 2.35 },
  pigeon: { count: 2, seconds: 2.05 },
  eagle: { count: 1, seconds: 1.0 },
  owl: { count: 1, seconds: 1.35 },
  frog: { count: 2, seconds: 0.85 },
  cricket: { count: 8, seconds: 0.3 },
  'paw-earth': { count: 12, seconds: 0.24 },
  'paw-sand': { count: 12, seconds: 0.26 },
  'paw-mud': { count: 12, seconds: 0.26 },
  'hoof-earth': { count: 12, seconds: 0.17 },
  'hoof-sand': { count: 12, seconds: 0.18 },
  'hoof-mud': { count: 12, seconds: 0.2 },
} as const;
export type TakeName = keyof typeof TAKES;

export const BEDS = ['forest', 'grassland', 'canyon', 'marsh', 'twilight', 'leaves', 'air', 'rustle'] as const;
export type BedName = (typeof BEDS)[number];
/** Loops with a place in the world. */
export const WATERS = ['waterfall', 'river'] as const;
export type WaterName = (typeof WATERS)[number];
export const MUSIC = ['music-stalk', 'music-chase', 'music-night'] as const;
export type MusicName = (typeof MUSIC)[number];
