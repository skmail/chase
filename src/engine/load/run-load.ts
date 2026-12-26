/** Main-thread work gives the browser a turn after this many ms, so the loading screen keeps moving. */
const SLICE_MS = 8;

export interface LoadStage {
  /** For developers: the load report, the developer view and `after`. */
  name: string;
  /** For the player: a line from the world of the game, not a technical one. */
  text: string;
  /** Share of the progress bar, relative to the other stages. Set it from the measured time. */
  weight: number;
  /** Stages that must end first. They must stand earlier in the list. Stages without it start together. */
  after?: string[];
  /** Main-thread work is a generator that yields between small steps. Waiting for jobs, files or pipelines is an async function, and a long one reports the part that is done, 0 to 1, and what it does now. */
  run: (report: (part: number, text: string) => void) => Generator<void, void> | Promise<void>;
}

export interface LoadHooks {
  /** `fraction` goes from 0 to 1 and never back. `text` is that of the earliest stage that still runs. */
  progress: (fraction: number, text: string) => void;
  begin?: (name: string) => void;
  record?: (name: string, start: number, end: number) => void;
}

/** Runs the stages side by side as far as `after` allows. Rejects at the first failed stage. */
export async function runLoad(stages: LoadStage[], hooks: LoadHooks): Promise<void> {
  const total = stages.reduce((sum, stage) => sum + stage.weight, 0);
  const running = new Map<string, Promise<void>>();
  const left = new Map(stages.map((stage) => [stage.name, stage.text]));
  let done = 0;
  /** What the stages that run have done of their weight. */
  const parts = new Map<string, number>();
  let failed = false;
  // Other stages can still end after a failure. Their progress must not cover the error on the screen.
  const report = () => { if (!failed) hooks.progress(total > 0 ? (done + [...parts.values()].reduce((sum, part) => sum + part, 0)) / total : 1, left.values().next().value ?? ''); };

  const start = async (stage: LoadStage, before: Promise<void>[]) => {
    await Promise.all(before);
    const from = performance.now();
    hooks.begin?.(stage.name);
    const work = stage.run((part, text) => { parts.set(stage.name, part * stage.weight); left.set(stage.name, text); report(); });
    await (work instanceof Promise ? work : runSliced(work));
    hooks.record?.(stage.name, from, performance.now());
    left.delete(stage.name);
    parts.delete(stage.name);
    done += stage.weight;
    report();
  };

  report();
  for (const stage of stages) {
    const before = (stage.after ?? []).map((name) => {
      const other = running.get(name);
      if (!other) throw new Error(`Load stage '${stage.name}' waits for '${name}', which is not an earlier stage.`);
      return other;
    });
    running.set(stage.name, start(stage, before));
  }
  try {
    await Promise.all(running.values());
  } catch (error) {
    failed = true;
    throw error;
  }
}

async function runSliced(steps: Generator<void, void>): Promise<void> {
  let sliceEnd = performance.now() + SLICE_MS;
  while (!steps.next().done) {
    if (performance.now() < sliceEnd) continue;
    await giveTurn();
    sliceEnd = performance.now() + SLICE_MS;
  }
}

// Not requestAnimationFrame: it stops in a hidden tab, and the load would stop with it.
function giveTurn(): Promise<void> {
  const { scheduler } = globalThis as { scheduler?: { yield?: () => Promise<void> } };
  return scheduler?.yield ? scheduler.yield() : new Promise((resolve) => { setTimeout(resolve, 0); });
}
