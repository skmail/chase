/** Copies to the graphics card in small steps, so that a game which already runs keeps its frames while more objects arrive. */

/** Work that stops after each small step. A number says for how many milliseconds the step keeps the graphics card busy, which counts as the work of the frame too. */
export type Steps<Result = void> = Generator<number | void, Result>;

interface Work {
  steps: Steps;
  resolve: () => void;
  reject: (reason: unknown) => void;
}

/** The most bytes that go in one step. */
const STEP = 2 ** 18;
/** Nobody sees the frames of a page in the background, and it has only a few. */
const HIDDEN = 100;

export class Pace {
  /** The most milliseconds of each frame. */
  private readonly budget: number;
  /** What an object needs before one can draw it, and after that the pictures that become sharp. */
  private readonly first: Work[] = [];
  private readonly later: Work[] = [];
  private isWaiting = false;

  constructor(budget = 2) {
    this.budget = budget;
  }

  /** Does the steps in the order in which they came. All with `isLate` wait until nothing else is left. */
  run(steps: Steps, isLate = false): Promise<void> {
    return new Promise((resolve, reject) => {
      (isLate ? this.later : this.first).push({ steps, resolve, reject });
      if (this.budget === Infinity) this.work(Infinity);
      else this.wait();
    });
  }

  private wait(): void {
    if (this.isWaiting) return;
    this.isWaiting = true;
    let isDone = false;
    const go = () => {
      if (isDone) return;
      isDone = true;
      this.isWaiting = false;
      this.work(globalThis.document?.hidden ? HIDDEN : this.budget);
      if (this.first.length + this.later.length > 0) this.wait();
    };
    globalThis.requestAnimationFrame?.(go);
    // A page in the background has no frames.
    setTimeout(go, 50);
  }

  /** At least one step, or it would never end. */
  private work(most: number): void {
    let end = performance.now() + most;
    do {
      const list = this.first.length > 0 ? this.first : this.later;
      const work = list[0];
      if (!work) return;
      try {
        const step = work.steps.next();
        if (!step.done) {
          end -= step.value ?? 0;
          continue;
        }
        work.resolve();
      } catch (error) {
        work.reject(error);
      }
      list.shift();
    } while (performance.now() < end);
  }
}

/** A buffer with this in it, piece by piece. */
export function* bufferOf(device: GPUDevice, data: ArrayBufferView<ArrayBuffer>, usage: number): Steps<GPUBuffer> {
  const buffer = device.createBuffer({ size: Math.ceil(data.byteLength / 4) * 4, usage: usage | GPUBufferUsage.COPY_DST });
  for (let at = 0; at < data.byteLength; at += STEP) {
    device.queue.writeBuffer(buffer, at, data.buffer, data.byteOffset + at, Math.min(STEP, data.byteLength - at));
    yield;
  }
  return buffer;
}

/** The points of a picture, strip by strip. `perRow` are the bytes of a row, and a row of blocks is `high` points high. */
export function* pointsInto(device: GPUDevice, into: GPUTexelCopyTextureInfo, data: Uint8Array, { perRow, size, high = 1 }: { perRow: number; size: number; high?: number }): Steps {
  const rows = Math.max(Math.floor(STEP / perRow), 1);
  for (let row = 0; row * high < size; row += rows) {
    const count = Math.min(rows, size / high - row);
    device.queue.writeTexture({ ...into, origin: [0, row * high] }, data.subarray(row * perRow, (row + count) * perRow) as Uint8Array<ArrayBuffer>, { bytesPerRow: perRow }, [size, count * high]);
    yield;
  }
}
