import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JobPool } from '../src/engine/jobs/job-pool.ts';
import { serveJobs, type JobPort } from '../src/engine/jobs/serve-jobs.ts';
import { runLoad } from '../src/engine/load/run-load.ts';

const jobs = {
  fill: ({ size, value }: { size: number; value: number }) => ({ data: new Float32Array(size).fill(value) }),
  fail: (_: null): number => { throw new Error('bad seed'); },
};

/** A worker with the real message rules (clone and transfer), without a thread. */
class PortWorker extends EventTarget {
  private readonly port: MessagePort;
  constructor() {
    super();
    const { port1, port2 } = new MessageChannel();
    this.port = port1;
    port1.onmessage = ({ data }) => this.dispatchEvent(new MessageEvent('message', { data }));
    port2.start();
    serveJobs(port2 as unknown as JobPort, jobs);
  }
  postMessage(message: unknown, transfer: Transferable[]): void { this.port.postMessage(message, transfer as ArrayBuffer[]); }
  terminate(): void { this.port.close(); }
}

function makePool(size: number, spawn = () => new PortWorker()) {
  const made: PortWorker[] = [];
  const pool = new JobPool<typeof jobs>({ size, fallback: async () => jobs, spawn: () => { const w = spawn(); made.push(w); return w as unknown as Worker; } });
  return { pool, made, end: () => { for (const w of made) w.terminate(); } };
}

test('more jobs than workers: each result goes to its own caller', async () => {
  const { pool, end } = makePool(2);
  const out = await Promise.all([1, 2, 3, 4, 5].map((value) => pool.run('fill', { size: 3, value })));
  assert.deepEqual(out.map((o) => o.data[2]), [1, 2, 3, 4, 5]);
  end();
});

test('a failed job rejects by name, and its worker takes the next job', async () => {
  const { pool, end } = makePool(1);
  await assert.rejects(pool.run('fail', null), /'fail' failed: .*bad seed/s);
  assert.equal((await pool.run('fill', { size: 1, value: 7 })).data[0], 7);
  end();
});

test('without workers the same jobs run on the main thread', async () => {
  const { pool } = makePool(2, () => { throw new Error('blocked'); });
  await pool.ready;
  assert.equal((await pool.run('fill', { size: 1, value: 9 })).data[0], 9);
});

test('a lost worker rejects its job, and the queue goes on', async () => {
  const { pool, made } = makePool(1);
  await pool.ready;
  const lost = pool.run('fill', { size: 1, value: 1 });
  const next = pool.run('fill', { size: 1, value: 2 });
  made[0]!.dispatchEvent(Object.assign(new Event('error'), { message: 'crash' }));
  await assert.rejects(lost, /lost its worker: crash/);
  assert.equal((await next).data[0], 2);
});

test('stages run side by side, respect `after`, and progress never goes back', async () => {
  const log: string[] = [];
  const seen: number[] = [];
  const texts: string[] = [];
  await runLoad([
    { name: 'a', text: 'the a', weight: 1, run: async () => { log.push('a+'); await new Promise((r) => { setTimeout(r, 20); }); log.push('a-'); } },
    { name: 'b', text: 'the b', weight: 2, run: function* () { log.push('b'); yield; } },
    { name: 'c', text: 'the c', weight: 1, after: ['a', 'b'], run: async () => { log.push('c'); } },
  ], { progress: (fraction, text) => { seen.push(fraction); texts.push(text); } });
  assert.deepEqual(log, ['a+', 'b', 'a-', 'c']);
  assert.deepEqual(seen, [0, 0.5, 0.75, 1]);
  assert.deepEqual(texts, ['the a', 'the a', 'the c', '']);
});

test('long main-thread work gives the browser turns', async () => {
  let turns = 0;
  const timer = setInterval(() => { turns++; }, 1);
  await runLoad([{ name: 'busy', text: 'the busy', weight: 1, run: function* () {
    for (let i = 0; i < 12; i++) { const end = performance.now() + 5; while (performance.now() < end); yield; }
  } }], { progress: () => {} });
  clearInterval(timer);
  assert.ok(turns >= 3, `${turns} turns`);
});

test('after a failed stage no progress covers the error', async () => {
  const seen: string[] = [];
  let endSlow = () => {};
  const slow = new Promise<void>((resolve) => { endSlow = resolve; });
  await assert.rejects(runLoad([
    { name: 'slow', text: 'the slow', weight: 1, run: () => slow },
    { name: 'x', text: 'the x', weight: 1, run: async () => { throw new Error('no file'); } },
  ], { progress: (_, text) => { seen.push(text); } }), /no file/);
  const before = seen.length;
  endSlow();
  await new Promise((r) => { setTimeout(r, 5); });
  assert.equal(seen.length, before);
});

test('a failed stage rejects the load, and a wrong `after` is named', async () => {
  const hooks = { progress: () => {} };
  await assert.rejects(runLoad([{ name: 'x', text: 'the x', weight: 1, run: async () => { throw new Error('no file'); } }], hooks), /no file/);
  await assert.rejects(runLoad([{ name: 'x', text: 'the x', weight: 1, after: ['y'], run: async () => {} }], hooks), /'x' waits for 'y'/);
});
