import type { ObjectId } from '../objects/catalogue.ts';

/** What glows by itself in the twilight: the colour of its light, and how many metres of ground it lights at size 1. */
export interface Glow { color: readonly [r: number, g: number, b: number]; reach: number }

export const GLOWS: ReadonlyMap<string, Glow> = new Map<ObjectId, Glow>([
  ['glow-blue', { color: [0.1, 0.62, 1.05], reach: 2.3 }],
  ['glow-amber', { color: [1.15, 0.52, 0.1], reach: 2 }],
  ['glow-bell', { color: [0.2, 0.72, 0.9], reach: 1.5 }],
]);

/** The brightest light that the map of the glow can hold. */
export const GLOW_MOST = 4;
