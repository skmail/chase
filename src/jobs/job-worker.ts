import { serveJobs, type JobPort } from '../engine/jobs/serve-jobs.ts';
import { jobs } from './registry.ts';

serveJobs(self as unknown as JobPort, jobs);
