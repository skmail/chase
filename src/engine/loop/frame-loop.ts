import type { FrameProfiler } from '../perf/frame-profiler.ts';

export class FrameLoop {
  private request = 0;
  private readonly draw: () => void;
  private readonly profiler: FrameProfiler;
  private readonly drawing: number;

  constructor(draw: () => void, profiler: FrameProfiler) {
    this.draw = draw;
    this.profiler = profiler;
    this.drawing = profiler.scope('draw');
  }

  start(): void {
    this.request = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.request);
  }

  /** Draws one frame, outside the loop too: for the first frame and for a picture. */
  show(): void {
    this.profiler.begin(this.drawing);
    this.draw();
    this.profiler.end(this.drawing);
  }

  private readonly tick = (now: number): void => {
    this.request = requestAnimationFrame(this.tick);
    this.profiler.frame(now);
    this.show();
  };
}
