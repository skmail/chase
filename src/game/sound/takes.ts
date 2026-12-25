/** Made by tools/sound/cut.py: how many sounds each file of public/sound holds, and the seconds of each one. */
export const TAKES = {
  paws: { count: 5, seconds: 0.26 },
  hooves: { count: 7, seconds: 0.16 },
  splash: { count: 6, seconds: 0.21 },
  landing: { count: 1, seconds: 0.55 },
  breath: { count: 3, seconds: 0.28 },
  snarl: { count: 1, seconds: 1.25 },
  grass: { count: 3, seconds: 0.65 },
  robin: { count: 2, seconds: 2.35 },
  pigeon: { count: 2, seconds: 2.05 },
  eagle: { count: 1, seconds: 1.0 },
  owl: { count: 1, seconds: 1.35 },
  frog: { count: 2, seconds: 0.85 },
  cricket: { count: 8, seconds: 0.3 },
} as const;
export type TakeName = keyof typeof TAKES;

export const BEDS = ['wind', 'air', 'canyon'] as const;
export type BedName = (typeof BEDS)[number];
