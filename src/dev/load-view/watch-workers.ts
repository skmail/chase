/**
 * Listens to every worker that the page starts, ours and those of a library, and keeps what each one does now. Only for the loading
 * view of a developer: it looks at the messages from outside, so no pool knows about it.
 */
interface Task { label: string; began: number }
export interface WatchedWorker {
  name: string;
  /** Work that was sent and has no answer yet. */
  open: Map<number, Task>;
  done: number;
  /** World library: objects that have their shape, and still wait for sharp pictures. */
  painting: Set<number>;
}

const HASH = /-[0-9a-f]{16}$/;
type Message = Partial<Record<string, unknown>> | null;

/** What a request asks for: a job of our pool has a name, an order of the world library has variants. */
function labelOf(request: Message): string | null {
  if (typeof request?.name === 'string') {
    const { input } = request;
    const { id, name } = (typeof input === 'object' && input !== null ? input : { name: input }) as { id?: unknown; name?: unknown };
    const about = [id, name].find((text) => typeof text === 'string' && !text.includes('.')) as string | undefined;
    return about ? `${request.name}  ${about.replace(HASH, '')}` : request.name;
  }
  const [order] = Array.isArray(request?.variants) ? (request.variants as { object: string }[]) : [];
  return order ? `build  ${order.object}` : null;
}

function hear(worker: WatchedWorker, reply: Message): void {
  if (typeof reply?.id !== 'number') return;
  const { id, kind } = reply;
  if (kind === 'shapes') worker.painting.add(id);
  if (kind === 'done' || kind === 'failed') worker.painting.delete(id);
  // The library also tells how far it is. Only these answers end a task.
  const isEnd = kind === undefined || kind === 'shapes' || kind === 'failed';
  if (isEnd && worker.open.delete(id)) worker.done++;
}

/** Call it before the first worker starts. The answer ends the watch for workers that come later. */
export function watchWorkers(into: WatchedWorker[]): () => void {
  const Original = globalThis.Worker;
  globalThis.Worker = class extends Original {
    private readonly watched: WatchedWorker;

    constructor(url: string | URL, options?: WorkerOptions) {
      super(url, options);
      const name = options?.name ?? (String(url).includes('world-objects') ? 'world library' : 'worker');
      const same = into.filter((other) => other.name.startsWith(name)).length;
      this.watched = { name: `${name} ${same + 1}`, open: new Map(), done: 0, painting: new Set() };
      into.push(this.watched);
      this.addEventListener('message', ({ data }: MessageEvent<Message>) => hear(this.watched, data));
    }

    override postMessage(message: unknown, transfer?: Transferable[] | StructuredSerializeOptions): void {
      super.postMessage(message, transfer as Transferable[]);
      const label = labelOf(message as Message);
      if (label) this.watched.open.set((message as { id: number }).id, { label, began: performance.now() });
    }

    override terminate(): void {
      super.terminate();
      into.splice(into.indexOf(this.watched), 1);
    }
  };
  return () => { globalThis.Worker = Original; };
}
