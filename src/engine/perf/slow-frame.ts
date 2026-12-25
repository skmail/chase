export const COUNTERS = ['compiles', 'uploadKB', 'createdKB', 'freedHeapKB', 'gpuMs'] as const;
export type Counter = (typeof COUNTERS)[number];

export interface FrameFacts {
  start: number;
  ms: number;
  /** Milliseconds of each scope. */
  scopes: number[];
  counts: Record<Counter, number>;
  /** The last thing that was compiled or made. */
  note: string;
}

/** An upload or new GPU memory of this size in one frame can stall it. */
const LARGE_KB = 4096;
/** The heap falls by more than this only when the garbage collector ran. */
const COLLECTED_KB = 1024;

const movedKB = ({ counts }: FrameFacts): number => counts.uploadKB + counts.createdKB;

/** Names the cause of a slow frame. `around` holds the frames before and after it, because a compile, an upload or the GPU can act late. */
export function causeOf(frame: FrameFacts, around: readonly FrameFacts[], names: readonly string[], budgetMs: number): string {
  const compiled = around.find((f) => f.start <= frame.start && f.counts.compiles > 0);
  if (compiled) return `pipeline compiled during play: ${compiled.note}`;

  const longest = frame.scopes.indexOf(Math.max(...frame.scopes));
  if (longest >= 0 && frame.scopes[longest] > budgetMs / 2) return `game code: ${names[longest]} took ${frame.scopes[longest].toFixed(1)} ms`;

  const moved = around.find((f) => f.start <= frame.start && movedKB(f) > LARGE_KB);
  if (moved) return `upload or new GPU memory: ${(movedKB(moved) / 1024).toFixed(1)} MB${moved.note && `, ${moved.note}`}`;

  const gpuMs = Math.max(...around.map((f) => f.counts.gpuMs));
  if (gpuMs > budgetMs) return `GPU: a frame took ${gpuMs.toFixed(1)} ms until it was done`;

  if (frame.counts.freedHeapKB > COLLECTED_KB) return `garbage collection: ${(frame.counts.freedHeapKB / 1024).toFixed(1)} MB freed`;
  return 'nothing in the game: driver, compositor or another program';
}
