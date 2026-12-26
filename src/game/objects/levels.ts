import type { ObjectId } from './catalogue.ts';

type Triple = readonly [number, number, number];
/** The sizes of a kind of thing in metres, and where its levels of detail begin. */
export interface Reach { radius: number; high: number; /** The second level begins here, and the third one at `next`. The fourth begins at twice that. */ near: number; next: number; /** It is gone from here on. */ far: number }

function farOf(id: ObjectId, radius: number, high: number): number {
  if (high > 4) return 620;
  if (isHard(id)) return 60 + radius * 170;
  if (id === 'litter') return 34;
  return 40 + Math.max(radius, high) * 40;
}
/** Stone and wood on the ground: nothing bends it. */
export const isHard = (id: ObjectId): boolean => /rock|stone|log|stump|perch|branch|brushwood|river-bank/.test(id);

export function reachOf(id: ObjectId, min: Triple, max: Triple): Reach {
  const radius = Math.max(...[min[0], max[0]].flatMap((x) => [min[2], max[2]].map((z) => Math.hypot(x, z)))) * 0.8;
  const high = max[1];
  const near = 5 + Math.max(radius, high * 0.5) * 3.2;
  return { radius, high, near, next: near * 2.8, far: farOf(id, radius, high) };
}
