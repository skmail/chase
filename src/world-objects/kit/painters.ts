import type { Joined } from "./painter.ts";
import type { PaintersRequest } from "./worker.ts";

/** How many helpers paint the textures of one page. The page and the worker that builds need a core too. */
export const paintersFor = (cores: number): number => Math.min(Math.max(cores - 2, 1), 6);

/** Painters that all workers of a page use. A texture needs a painter only for a moment, so each worker with its own ones would have most of them idle. */
export const startPainters = (): Worker[] =>
  Array.from({ length: paintersFor(navigator.hardwareConcurrency) }, () => new Worker(new URL("./start-painter.ts", import.meta.url), { type: "module" }));

/** Each worker has its own way to each painter. */
export function lendPainters(painters: readonly Worker[], worker: Worker): void {
  const ports = painters.map((painter) => {
    const { port1, port2 } = new MessageChannel();
    painter.postMessage({ port: port1 } satisfies Joined, [port1]);
    return port2;
  });
  worker.postMessage({ painters: ports } satisfies PaintersRequest, ports);
}
