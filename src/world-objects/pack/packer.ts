/** Packs what the build worker made, in a worker of its own, so that neither the game nor the building waits for it. */
import { buffersOf } from "../kit/buffers.ts";
import type { RawObject } from "../kit/raw.ts";
import type { Heights } from "../kit/texture.ts";
import { encodeColor } from "./blocks.ts";
import { packBones, packMesh, type PackedMesh } from "./meshes.ts";
import { packMaps, type PackedMaps } from "./pictures.ts";

/** The points along a side of a pattern. */
const PATTERN = 512;

export type Job = { ticket: number } & ({ color: ImageBitmap; heights: Heights; hasHoles: boolean } | { raw: RawObject });
export interface PackedShapes {
  /** Comes back, for collision. */
  raw: RawObject;
  meshes: PackedMesh[];
  patterns: (Uint8Array<ArrayBuffer> | null)[];
  bones: Uint8Array<ArrayBuffer> | null;
}
export type Packed = { ticket: number } & ({ maps: PackedMaps } | { shapes: PackedShapes } | { reason: string });

const page = self as unknown as { postMessage(reply: Packed, transfer: Transferable[]): void };

function patternOf(pattern: Uint8Array): Uint8Array<ArrayBuffer> {
  return encodeColor(pattern.map((value, i) => (i % 4 === 3 ? 255 : value)), PATTERN);
}

function answer(job: Job): void {
  const { ticket } = job;
  if ("raw" in job) {
    const { raw } = job;
    const meshes = raw.parts.map(packMesh);
    const patterns = raw.parts.map(({ pattern }) => pattern && patternOf(pattern));
    const bones = raw.rig && packBones(raw.rig);
    const lists = [bones, ...patterns, ...meshes.flatMap(({ corners, indices, records, holds, tints, box }) => [corners, indices, records, holds, tints, box])];
    page.postMessage({ ticket, shapes: { raw, meshes, patterns, bones } }, [...buffersOf(raw), ...lists.flatMap((list) => (list ? [list.buffer] : []))]);
    return;
  }
  const { color, heights, hasHoles } = job;
  const ctx = new OffscreenCanvas(color.width, color.height).getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(color, 0, 0);
  color.close();
  const maps = packMaps(ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height), heights, hasHoles);
  page.postMessage({ ticket, maps }, [...maps.first.levels, ...maps.second.levels, ...(maps.cover?.levels ?? []), maps.palette].map(({ buffer }) => buffer));
}

export function receive(job: Job): void {
  try {
    answer(job);
  } catch (error) {
    page.postMessage({ ticket: job.ticket, reason: error instanceof Error ? (error.stack ?? error.message) : String(error) }, []);
  }
}
