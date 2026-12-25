/** A job is a pure function: plain data in, finished data out. It knows no DOM, no GPU and no game state. It may be async. */
export type JobRegistry = Record<string, (input: never) => unknown>;
export type JobInput<R extends JobRegistry, K extends keyof R> = Parameters<R[K]>[0];
export type JobOutput<R extends JobRegistry, K extends keyof R> = Awaited<ReturnType<R[K]>>;

export interface JobRequest { id: number; name: string; input: unknown }
export type JobReply = { ready: true } | { id: number; output: unknown } | { id: number; error: string };

/** Runs a job by name. The worker and the main-thread fallback both use this, so they cannot differ. */
export async function runJob(jobs: JobRegistry, name: string, input: unknown): Promise<unknown> {
  const job = jobs[name] as ((input: unknown) => unknown) | undefined;
  if (!job) throw new Error(`No job named '${name}' in the registry.`);
  return job(input);
}
