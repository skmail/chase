import { runJob, type JobReply, type JobRegistry, type JobRequest } from './job-types.ts';

export interface JobPort {
  postMessage: (message: JobReply, transfer: Transferable[]) => void;
  addEventListener: (type: 'message', listener: (event: MessageEvent<JobRequest>) => void) => void;
}

/** The worker side of the pool. */
export function serveJobs(port: JobPort, jobs: JobRegistry): void {
  port.addEventListener('message', async ({ data }) => {
    try {
      const output = await runJob(jobs, data.name, data.input);
      port.postMessage({ id: data.id, output }, buffersIn(output));
    } catch (error) {
      port.postMessage({ id: data.id, error: error instanceof Error ? (error.stack ?? error.message) : String(error) }, []);
    }
  });
  port.postMessage({ ready: true }, []);
}

/** Buffers in the output move to the main thread without a copy. A job must not keep a buffer that it returns. */
export function buffersIn(value: unknown, found = new Set<ArrayBuffer>()): ArrayBuffer[] {
  if (value instanceof ArrayBuffer) found.add(value);
  else if (ArrayBuffer.isView(value)) {
    if (value.buffer instanceof ArrayBuffer) found.add(value.buffer);
  } else if (Array.isArray(value)) for (const item of value) buffersIn(item, found);
  else if (value && Object.getPrototypeOf(value) === Object.prototype) for (const item of Object.values(value)) buffersIn(item, found);
  return [...found];
}
