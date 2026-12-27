/** Made by tools/sound/cut.py: how many sounds each file of sounds/public/sound holds, and the seconds of each one. */
export const TAKES = {
  splash: { count: 6, seconds: 0.21 },
  landing: { count: 1, seconds: 0.55 },
  breath: { count: 3, seconds: 0.28 },
  twigs: { count: 5, seconds: 0.11 },
  plunge: { count: 2, seconds: 0.85 },
  snort: { count: 5, seconds: 0.65 },
  wings: { count: 3, seconds: 1.3 },
  bark: { count: 13, seconds: 0.5 },
  bleat: { count: 3, seconds: 0.7 },
  bray: { count: 7, seconds: 1.0 },
  caw: { count: 5, seconds: 0.65 },
  quack: { count: 3, seconds: 0.6 },
  nicker: { count: 6, seconds: 1.0 },
  songbird: { count: 4, seconds: 1.25 },
  curlew: { count: 1, seconds: 1.3 },
  moorhen: { count: 2, seconds: 0.8 },
  nightbird: { count: 1, seconds: 0.65 },
  roar: { count: 5, seconds: 1.1 },
  growl: { count: 7, seconds: 1.0 },
  cub: { count: 4, seconds: 0.5 },
  boulder: { count: 5, seconds: 0.42 },
  stones: { count: 1, seconds: 1.6 },
  blackbird: { count: 2, seconds: 1.95 },
  robin: { count: 2, seconds: 1.75 },
  woodpecker: { count: 2, seconds: 1.3 },
  graze: { count: 6, seconds: 0.3 },
  rumble: { count: 3, seconds: 1.9 },
  trunk: { count: 2, seconds: 2.1 },
  pigeon: { count: 2, seconds: 2.05 },
  eagle: { count: 1, seconds: 1.0 },
  owl: { count: 1, seconds: 1.35 },
  frog: { count: 2, seconds: 0.85 },
  cricket: { count: 8, seconds: 0.3 },
  'paw-earth': { count: 10, seconds: 0.24 },
  'paw-sand': { count: 9, seconds: 0.26 },
  'paw-mud': { count: 10, seconds: 0.26 },
  'hoof-earth': { count: 10, seconds: 0.16 },
  'hoof-sand': { count: 10, seconds: 0.17 },
  'paw-rock': { count: 8, seconds: 0.24 },
  'hoof-rock': { count: 9, seconds: 0.16 },
  'paw-grass': { count: 10, seconds: 0.3 },
  'hoof-grass': { count: 10, seconds: 0.22 },
  'hoof-mud': { count: 10, seconds: 0.18 },
  heart: { count: 1, seconds: 0.3 },
  swish: { count: 6, seconds: 0.62 },
} as const;
export type TakeName = keyof typeof TAKES;

export const BEDS = ['forest', 'morning', 'grassland', 'canyon', 'marsh', 'twilight', 'trees', 'air'] as const;
export type BedName = (typeof BEDS)[number];
/** Loops with a place in the world. */
export const WATERS = ['waterfall', 'river'] as const;
export type WaterName = (typeof WATERS)[number];
export const MUSIC = ['music-stalk', 'music-forest', 'music-grassland', 'music-canyon', 'music-marsh', 'music-twilight'] as const;
export type MusicName = (typeof MUSIC)[number];
