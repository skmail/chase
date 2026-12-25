import type { JobRegistry } from '../engine/jobs/job-types.ts';
import { readBaked } from '../game/objects/baked-file.ts';
import { readAnimal } from '../game/objects/read-animal.ts';
import { makeChunk } from '../game/world/chunk-job.ts';

/**
 * Every job the workers can run: meshes, noise, textures, sound. Add the function here, then `pool.run('name', input)` in a load stage.
 * A job is pure: a seed and plain data in, typed arrays out, only in the form the game uses. No DOM, no GPU, no game state.
 */
export const jobs = {
  'read object': readBaked,
  'read animal': readAnimal,
  'make land': makeChunk,
} satisfies JobRegistry;

export type Jobs = typeof jobs;
