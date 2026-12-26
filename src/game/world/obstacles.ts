import { hash } from './noise.ts';
import { remembered, sharesAt } from './worlds.ts';
import type { ObjectId } from '../objects/catalogue.ts';

/** Something that lies across the way. The gazelle leaps over it, and the lion bounds after it. */
export type Obstacle = Readonly<{ index: number; s: number; d: number; id: ObjectId; scale: number; turn: number; height: number }>;

/** Metres between two of them. Each one closes one round of the chase: near, lunge, cut, leap, and away. */
export const OBSTACLE_STEP = 138;

const KINDS = [
  { id: 'moss-log', height: 0.72, scale: 1, turn: 0 },
  { id: 'field-rock', height: 0.7, scale: 0.78, turn: 0.5 },
  { id: 'red-rock', height: 0.74, scale: 0.34, turn: 1.1 },
  { id: 'moss-log', height: 0.72, scale: 0.95, turn: 0 },
  { id: 'moss-log', height: 0.76, scale: 1.05, turn: 0 },
] as const satisfies readonly { id: ObjectId; height: number; scale: number; turn: number }[];

/** Each object that can lie across the way, once. */
export const OBSTACLE_KINDS = [...new Set(KINDS.map(({ id }) => id))];
/** The one of a world, by its place in WORLDS. */
export const obstacleIn = (world: number): ObjectId => KINDS[world].id;

/** The side to which the gazelle cuts before an obstacle: 1 is to the right. */
export const sideOf = (index: number): 1 | -1 => (hash(index, 4, 5) > 0.5 ? 1 : -1);

const found = remembered<Obstacle>();
/** The story, the land and the sound ask for it many times in each picture. */
export function obstacleOf(index: number): Obstacle {
  const known = found.get(index);
  if (known) return known;
  const s = index * OBSTACLE_STEP + 62 + (hash(index, 1, 5) - 0.5) * 30;
  const shares = sharesAt(s);
  const kind = KINDS[shares.indexOf(Math.max(...shares))];
  const d = (hash(index, 2, 5) - 0.5) * 1.6;
  const made: Obstacle = { index, s, d, id: kind.id, scale: kind.scale, height: kind.height, turn: kind.turn + (hash(index, 3, 5) - 0.5) * 0.5 };
  found.set(index, made);
  return made;
}
/** The number of the first obstacle at or after `s`. */
export function nextObstacle(s: number): number {
  let index = Math.floor((s - 62 - 15) / OBSTACLE_STEP);
  while (obstacleOf(index).s < s) index++;
  return index;
}
