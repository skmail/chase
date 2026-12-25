/** Bakes the pictures of the pieces away from the page. */
import { bakePieces, type Baked } from "./bodies.ts";
import { bakeSheets } from "./sheets.ts";
import type { PieceKind } from "./spec.ts";

export interface Order {
  /** Without a kind it is the sheets of the grains. */
  kind: PieceKind | null;
  size: number;
}
export interface Delivery extends Order {
  baked: Baked;
  ms: number;
}

const page = self as unknown as { postMessage(delivery: Delivery, transfer: Transferable[]): void };
self.addEventListener("message", ({ data: { kind, size } }: MessageEvent<Order>) => {
  const start = performance.now();
  const baked = kind ? bakePieces(kind, size) : bakeSheets(size);
  page.postMessage({ kind, size, baked, ms: performance.now() - start }, [baked.data.buffer]);
});
