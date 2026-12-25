interface Span { kind: string; name: string; start: number; end: number }

/** Stages, worker jobs and long main-thread tasks of one load, on one clock (ms since the page opened). */
export class LoadTimeline {
  private readonly spans: Span[] = [];
  private readonly running = new Map<string, number>();
  private readonly observer: PerformanceObserver | undefined;
  private closed = false;

  constructor() {
    // Only Chromium reports long tasks. Elsewhere the report has none, which is not proof that there were none.
    if (!PerformanceObserver.supportedEntryTypes.includes('longtask')) return;
    this.observer = new PerformanceObserver((list) => this.addLongTasks(list.getEntries()));
    this.observer.observe({ type: 'longtask', buffered: true });
  }

  recorder(kind: string): (name: string, start: number, end: number) => void {
    return (name, start, end) => {
      this.running.delete(name);
      if (!this.closed) this.spans.push({ kind, name, start, end });
    };
  }

  /** A stage began. Its `recorder` ends it. */
  begin(name: string): void {
    this.running.set(name, performance.now());
  }

  /** Call it when the game is ready: jobs during play must not grow the list. */
  close(): void {
    this.addLongTasks(this.observer?.takeRecords() ?? []);
    this.observer?.disconnect();
    this.closed = true;
  }

  /** `withJobs` false leaves out the single jobs, for a short list. */
  text(withJobs = true): string {
    const lines = this.spans.filter(({ kind }) => withJobs || kind !== 'job').sort((a, b) => a.start - b.start)
      .map((s) => `  ${s.start.toFixed(0).padStart(6)} ms  +${(s.end - s.start).toFixed(0).padStart(5)} ms  ${s.kind} ${s.name}`);
    const now = [...this.running].map(([name, start]) => `  ${start.toFixed(0).padStart(6)} ms  running   stage ${name}`);
    const longTasks = this.observer ? 'long tasks included' : 'this browser does not report long tasks';
    return [`load (${this.closed ? 'done' : 'running'}, ${longTasks}):`, ...lines, ...now].join('\n');
  }

  private addLongTasks(entries: PerformanceEntryList): void {
    for (const e of entries) this.spans.push({ kind: 'LONG TASK', name: 'main thread', start: e.startTime, end: e.startTime + e.duration });
  }
}
