import { SPEED } from './story.ts';

/** Seconds of the clock of the chase. The film begins at START, the lion pounces and misses at POUNCE, runs out of the landing at CHARGE, and from BEGIN on the story runs. */
export const START = -7.7;
export const POUNCE = 5.6;
export const CHARGE = POUNCE + 0.86;
export const BEGIN = 103 / SPEED;
