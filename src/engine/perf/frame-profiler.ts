import { causeOf, COUNTERS, type Counter, type FrameFacts } from './slow-frame.ts';

const RING = 1024;
/** Frames on each side of a slow one that can hold its cause: a compile stalls later frames, and GPU times arrive late. */
const REACH = 4;
const SLOW_KEPT = 64;

export interface SlowFrame { at: number; ms: number; cause: string }

function emptyFrame(): FrameFacts {
  return { start: 0, ms: 0, scopes: [], counts: Object.fromEntries(COUNTERS.map((name) => [name, 0])) as Record<Counter, number>, note: '' };
}

/**
 * Records each interval between two frames, and names the cause of each slow one. The interval is what the player sees: its cause can be
 * our code, the GPU, or nothing in the game. A frame allocates nothing.
 */
export class FrameProfiler {
  readonly slow: SlowFrame[] = [];
  readonly budgetMs: number;
  private readonly names: string[] = [];
  private readonly began: number[] = [];
  private readonly ring = Array.from({ length: RING }, emptyFrame);
  private closed = 0;
  private current = this.ring[0];

  constructor(budgetMs: number) {
    this.budgetMs = budgetMs;
  }

  scope(name: string): number {
    this.names.push(name);
    this.began.push(0);
    for (const frame of this.ring) frame.scopes.push(0);
    return this.names.length - 1;
  }

  begin(scope: number): void {
    this.began[scope] = performance.now();
  }

  end(scope: number): void {
    this.current.scopes[scope] += performance.now() - this.began[scope];
  }

  /** Adds to a counter of the present frame. `note` names the thing, for the report. */
  count(counter: Counter, amount: number, note = ''): void {
    this.current.counts[counter] += amount;
    if (note) this.current.note = note;
  }

  /** A new frame starts. Closes the one before it. */
  frame(now: number): void {
    if (this.current.start > 0) {
      this.current.ms = now - this.current.start;
      this.closed++;
      this.judge(this.closed - 1 - REACH);
    }
    const next = this.ring[this.closed % RING];
    next.start = now;
    next.ms = 0;
    next.note = '';
    next.scopes.fill(0);
    for (const name of COUNTERS) next.counts[name] = 0;
    this.current = next;
  }

  /** Forgets everything. Call it when the load ends, or before a measurement. */
  reset(): void {
    this.slow.length = 0;
    this.closed = 0;
    this.current = this.ring[0];
    this.current.start = 0;
  }

  /** Milliseconds of the last frames, shortest first. */
  sorted(): number[] {
    const known = Math.min(this.closed, RING - 1);
    return Array.from({ length: known }, (_, i) => this.ring[(this.closed - 1 - i) % RING].ms).sort((a, b) => a - b);
  }

  text(): string {
    const all = this.sorted();
    if (all.length === 0) return 'frames: none yet';
    const at = (share: number) => all[Math.min(all.length - 1, Math.floor(all.length * share))].toFixed(1);
    const last = this.ring[(this.closed - 1) % RING];
    return [
      `frames: ${all.length}, p50 ${at(0.5)} ms, p95 ${at(0.95)} ms, p99 ${at(0.99)} ms, worst ${at(1)} ms (budget ${this.budgetMs.toFixed(1)} ms)`,
      `last frame: ${this.names.map((name, i) => `${name} ${last.scopes[i].toFixed(2)} ms`).join(', ')}`,
      `slow frames: ${this.slow.length === 0 ? 'none' : ''}`,
      ...this.slow.map(({ at: start, ms, cause }) => `  ${start.toFixed(0)} ms  +${ms.toFixed(1)} ms  ${cause}`),
    ].join('\n');
  }

  private judge(index: number): void {
    if (index < 0) return;
    const frame = this.ring[index % RING];
    // One missed refresh at the target rate. A frame that is only a little late is noise of the clock.
    if (frame.ms < this.budgetMs * 1.5) return;
    const around: FrameFacts[] = [];
    for (let i = Math.max(0, index - REACH); i <= index + REACH; i++) around.push(this.ring[i % RING]);
    this.slow.push({ at: frame.start, ms: frame.ms, cause: causeOf(frame, around, this.names, this.budgetMs) });
    if (this.slow.length > SLOW_KEPT) this.slow.shift();
  }
}
