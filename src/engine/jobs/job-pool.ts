import { runJob, type JobInput, type JobOutput, type JobRegistry, type JobReply, type JobRequest } from './job-types.ts';

export interface JobPoolOptions<R extends JobRegistry> {
  spawn: () => Worker;
  /** Loads the same jobs for the main thread. Used only when no worker can run. */
  fallback: () => Promise<R>;
  size?: number;
  record?: (name: string, start: number, end: number) => void;
}

interface Pending extends JobRequest {
  transfer: Transferable[];
  start: number;
  resolve: (output: unknown) => void;
  reject: (error: Error) => void;
}

/** Workers pull from one queue, so a long job never blocks the short ones behind it. All workers start at once, in the constructor. */
export class JobPool<R extends JobRegistry> {
  /** Resolves when the first worker answers, or when the fallback takes over. */
  readonly ready: Promise<void>;
  private readonly options: JobPoolOptions<R>;
  private readonly workers = new Set<Worker>();
  private readonly idle: Worker[] = [];
  private readonly active = new Map<Worker, Pending>();
  private readonly queue: Pending[] = [];
  private nextId = 1;
  private onMainThread = false;
  private markReady!: () => void;

  constructor(options: JobPoolOptions<R>) {
    this.options = options;
    this.ready = new Promise((resolve) => { this.markReady = resolve; });
    // One core stays free for the main thread.
    const size = options.size ?? Math.max(1, (navigator.hardwareConcurrency || 2) - 1);
    for (let i = 0; i < size; i++) this.addWorker();
    if (this.workers.size === 0) this.useMainThread();
  }

  /** `transfer` gives input buffers away without a copy. Buffers in the output always move back without a copy. */
  run<K extends keyof R & string>(name: K, input: JobInput<R, K>, transfer: Transferable[] = []): Promise<JobOutput<R, K>> {
    return new Promise((resolve, reject) => {
      this.queue.push({ id: this.nextId++, name, input, transfer, start: 0, resolve: resolve as (output: unknown) => void, reject });
      this.pump();
    });
  }

  private addWorker(): void {
    let worker: Worker;
    try { worker = this.options.spawn(); } catch { return; }
    this.workers.add(worker);
    worker.addEventListener('message', ({ data }: MessageEvent<JobReply>) => this.receive(worker, data));
    worker.addEventListener('error', (event) => this.lose(worker, event.message || 'the worker did not start'));
  }

  private receive(worker: Worker, reply: JobReply): void {
    if ('ready' in reply) this.markReady();
    else {
      const job = this.active.get(worker)!;
      this.active.delete(worker);
      this.options.record?.(job.name, job.start, performance.now());
      if ('error' in reply) job.reject(new Error(`Job '${job.name}' failed: ${reply.error}`));
      else job.resolve(reply.output);
    }
    this.idle.push(worker);
    this.pump();
  }

  private lose(worker: Worker, reason: string): void {
    console.error(`[jobs] worker lost: ${reason}`);
    worker.terminate();
    this.workers.delete(worker);
    const at = this.idle.indexOf(worker);
    if (at >= 0) this.idle.splice(at, 1);
    const job = this.active.get(worker);
    this.active.delete(worker);
    job?.reject(new Error(`Job '${job.name}' lost its worker: ${reason}`));
    if (this.workers.size === 0) this.useMainThread();
  }

  private useMainThread(): void {
    console.warn('[jobs] no worker can run: jobs run on the main thread, and the load will stutter');
    this.onMainThread = true;
    this.markReady();
    this.pump();
  }

  private pump(): void {
    if (this.onMainThread) {
      for (const job of this.queue.splice(0)) void this.runHere(job);
      return;
    }
    while (this.queue.length > 0 && this.idle.length > 0) this.send(this.idle.pop()!, this.queue.shift()!);
  }

  private send(worker: Worker, job: Pending): void {
    job.start = performance.now();
    try {
      worker.postMessage({ id: job.id, name: job.name, input: job.input } satisfies JobRequest, job.transfer);
      this.active.set(worker, job);
    } catch (error) {
      // The input cannot be cloned, for example because it holds a function. The worker itself is fine.
      this.idle.push(worker);
      job.reject(new Error(`Job '${job.name}' got an input that cannot be sent: ${String(error)}`));
    }
  }

  private async runHere(job: Pending): Promise<void> {
    try {
      const jobs = await this.options.fallback();
      job.start = performance.now();
      const output = await runJob(jobs, job.name, job.input);
      this.options.record?.(job.name, job.start, performance.now());
      job.resolve(output);
    } catch (error) {
      job.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }
}
