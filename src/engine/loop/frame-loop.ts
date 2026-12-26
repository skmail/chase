import type { FrameProfiler } from '../perf/frame-profiler.ts';

/** The game waits when a frame takes longer than this, for example in a hidden tab. It never jumps. */
const LONGEST_MS = 100;

/** Owns the clock of the game: `draw` gets its seconds, and the same seconds give the same picture. */
export class FrameLoop {
  private seconds: number;
  private last = 0;
  private request = 0;
  private readonly draw: (seconds: number) => void;
  private readonly profiler: FrameProfiler;
  private readonly drawing: number;

  /** `start`: the first second of the clock. */
  constructor(draw: (seconds: number) => void, profiler: FrameProfiler, start: number) {
    this.seconds = start;
    this.draw = draw;
    this.profiler = profiler;
    this.drawing = profiler.scope('draw');
  }

  start(): void {
    this.stop();
    this.request = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.request);
    this.last = 0;
  }

  /** Draws one frame, outside the loop too: for the first frame and for a picture. `at` sets the clock. */
  show(at = this.seconds): void {
    this.seconds = at;
    this.profiler.begin(this.drawing);
    this.draw(at);
    this.profiler.end(this.drawing);
  }

  private readonly tick = (now: number): void => {
    this.request = requestAnimationFrame(this.tick);
    this.profiler.frame(now);
    if (this.last > 0) this.seconds += Math.min(now - this.last, LONGEST_MS) / 1000;
    this.last = now;
    this.show();
  };
}
