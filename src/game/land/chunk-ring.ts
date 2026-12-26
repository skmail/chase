import type { Chunk } from '../world/chunk-job.ts';
import { CHUNK } from '../world/land.ts';
import { SLOTS } from './world.wgsl.ts';

/** Pieces of land behind the middle of the chase. The rest of the slots lies ahead: the camera looks to both sides. */
const BEHIND = 5;

/** The land comes ahead of the chase and goes behind it. Each piece has a fixed slot, so that nothing is made during play. */
export class ChunkRing {
  /** The piece that is in each slot now, or NaN. */
  readonly held: number[] = Array.from({ length: SLOTS }, () => Number.NaN);
  readonly counts: number[] = Array.from({ length: SLOTS }, () => 0);
  private readonly asked = new Map<number, Promise<void>>();
  private readonly ready: Chunk[] = [];
  private readonly make: (chunk: number) => Promise<Chunk>;
  private first = Number.NaN;

  constructor(make: (chunk: number) => Promise<Chunk>) { this.make = make; }

  static slotOf(chunk: number): number { return ((chunk % SLOTS) + SLOTS) % SLOTS; }

  /** The place on the way up to which the land is asked for: nothing before it may change any more. */
  get end(): number { return (this.first + SLOTS) * CHUNK; }

  /** Asks for all land around a place that is not there. */
  follow(s: number): void {
    const first = Math.floor(s / CHUNK) - BEHIND;
    if (first === this.first) return;
    this.first = first;
    // The nearest first: they are seen first.
    for (let k = 0; k < SLOTS; k++) {
      const chunk = first + ((k + BEHIND) % SLOTS);
      if (this.asked.has(chunk) || this.held[ChunkRing.slotOf(chunk)] === chunk) continue;
      this.asked.set(chunk, this.make(chunk).then((made) => {
        this.asked.delete(chunk);
        this.ready.push(made);
      }));
    }
  }

  /** One piece that is finished and still wanted, for the graphics card. One in a frame is enough: a new one is needed each 4 seconds. */
  take(): Chunk | null {
    for (let made = this.ready.shift(); made; made = this.ready.shift()) {
      if (made.chunk < this.first || made.chunk >= this.first + SLOTS) continue;
      const slot = ChunkRing.slotOf(made.chunk);
      this.held[slot] = made.chunk;
      this.counts[slot] = made.count;
      return made;
    }
    return null;
  }

  /** All land around a place, for the load and for a jump in time. */
  async fill(s: number): Promise<void> {
    this.follow(s);
    await Promise.all(this.asked.values());
  }
}
