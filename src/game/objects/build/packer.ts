import { receive as pack, type Job } from '../../../world-objects/pack/packer.ts';
import { holdMane } from './held-hair.ts';

/** The packer of the library, after our own work on the shapes. It runs in its worker. */
export function receive(job: Job): void {
  if ('raw' in job) holdMane(job.raw);
  pack(job);
}
