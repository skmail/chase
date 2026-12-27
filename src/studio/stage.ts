import { CATALOGUE } from '../game/objects/catalogue.ts';
import { ROWS, SHADE_ROWS, SHADE_WIDTH, THING_FLOATS, type Chunk } from '../game/world/chunk-job.ts';
import { CHUNK, COLUMNS, wayX } from '../game/world/land.ts';
import { EXHIBITS } from './exhibits.ts';

/** One piece of the studio, flat and empty: a tree, a plant or a stone stands in the middle of its world. */
export function makeStage({ chunk }: { chunk: number }): Chunk {
  const start = chunk * CHUNK;
  const one = EXHIBITS.find(({ s, order }) => s >= start && s < start + CHUNK && !order.moves);
  const things = new Float32Array(one ? THING_FLOATS : 0);
  if (one) things.set([wayX(one.s), 0, start - one.s, 1, 0, 0, 0, CATALOGUE.findIndex(({ id }) => id === one.id) + 0.5]);
  const land = new Float32Array((COLUMNS + 1) * ROWS * 4);
  // The water lies under the ground.
  for (let k = 3; k < land.length; k += 4) land[k] = -1;
  return { chunk, land, shade: new Uint8Array(SHADE_WIDTH * SHADE_ROWS).fill(255), glow: new Uint8Array(SHADE_WIDTH * SHADE_ROWS * 4), things, count: one ? 1 : 0, low: 0, high: 0 };
}
