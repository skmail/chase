import type { Animal } from '../objects/read-animal.ts';
import type { Gait } from './chase.ts';

/** A movement of a finished animal as a gait of the chase. */
export function gaitOf({ head, rig }: Animal, name: string): Gait {
  const move = rig.moves[name];
  if (!move) throw new Error(`${head.id} has no movement '${name}'. It has: ${Object.keys(rig.moves).join(', ')}`);
  return { first: move.first, frames: move.frames, stride: move.speed * move.seconds };
}
