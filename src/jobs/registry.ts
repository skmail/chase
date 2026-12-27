import type { JobRegistry } from '../engine/jobs/job-types.ts';
import { makeEcho } from '../engine/audio/echo.ts';
import { finishObject, forgetOld, notKept, readObject } from '../game/objects/make-object.ts';
import { makeChunk } from '../game/world/chunk-job.ts';
import { readSettings } from '../studio/read-settings.ts';
import { makeStage } from '../studio/stage.ts';

/**
 * Every job the workers can run: meshes, noise, textures, sound. Add the function here, then `pool.run('name', input)` in a load stage.
 * A job is pure: a seed and plain data in, typed arrays out, only in the form the game uses. No DOM, no GPU, no game state.
 */
export const jobs = {
  'read object': readObject,
  'finish object': finishObject,
  'find missing objects': notKept,
  'forget old objects': forgetOld,
  'make land': makeChunk,
  'make echo': makeEcho,
  'read settings': readSettings,
  'make stage': makeStage,
} satisfies JobRegistry;

export type Jobs = typeof jobs;
