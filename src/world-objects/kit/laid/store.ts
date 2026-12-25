/** The pictures of the pieces on the graphics card. Every wall and roof of every house takes them from here. */
import * as MATHS from "../../maths/index.ts";
import type { Delivery, Order } from "./baker.ts";
import { piecesOf } from "./bodies.ts";
import { CLOUDS } from "./sheets.ts";
import type { PieceKind } from "./spec.ts";

/** Rows of pixels in the picture of one piece, and in a sheet. */
const PIECE_SIZE = 256;
const SHEET_SIZE = 512;
/** Kinds that are baked at the same time. */
const WORKERS = 2;

const textures = new Map<string, MATHS.DataArrayTexture>();
const waiting = new Map<string, () => void>();
const workers: Worker[] = [];
/** What each picture took, in milliseconds of one worker. */
const times = new Map<string, number>();
let next = 0;

const keyOf = (kind: PieceKind | null) => kind ?? "sheets";

function order(request: Order): void {
  if (workers.length < WORKERS) {
    const made = new Worker(new URL("./baker.ts", import.meta.url), { type: "module" });
    made.addEventListener("message", ({ data }: MessageEvent<Delivery>) => receive(data));
    workers.push(made);
  }
  workers[next++ % workers.length]!.postMessage(request, []);
}

function receive({ kind, baked, ms }: Delivery): void {
  const key = keyOf(kind);
  const texture = textures.get(key)!;
  texture.image.data = baked.data;
  texture.needsUpdate = true;
  times.set(key, ms);
  waiting.get(key)?.();
  waiting.delete(key);
}

/** Flat and plain until the baked one arrives. */
function textureOf(kind: PieceKind | null): MATHS.DataArrayTexture {
  const known = textures.get(keyOf(kind));
  if (known) return known;
  const height = kind ? PIECE_SIZE : SHEET_SIZE;
  const [width, layers] = kind ? [height * 2, piecesOf(kind).layers] : [height, CLOUDS + 1];
  const texture = new MATHS.DataArrayTexture(new Uint8Array(width * height * 4 * layers).fill(128), width, height, layers);
  texture.name = `laid ${keyOf(kind)}`;
  texture.wrapS = texture.wrapT = kind ? MATHS.ClampToEdgeWrapping : MATHS.RepeatWrapping;
  texture.magFilter = MATHS.LinearFilter;
  texture.minFilter = MATHS.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  textures.set(keyOf(kind), texture);
  order({ kind, size: height });
  return texture;
}

export const pieceTexture = (kind: PieceKind): MATHS.DataArrayTexture => textureOf(kind);
export const sheetTexture = (): MATHS.DataArrayTexture => textureOf(null);

/** Resolves when every picture that was asked for is there. */
export async function laidReady(): Promise<void> {
  const open = [...textures.keys()].filter((key) => !times.has(key));
  await Promise.all(open.map((key) => new Promise<void>((resolve) => {
    const before = waiting.get(key);
    waiting.set(key, () => {
      before?.();
      resolve();
    });
  })));
}

/** Bytes on the graphics card with the smaller copies, and the time each picture took. */
export function laidCost(): { bytes: number; ms: Record<string, number> } {
  const bytes = [...textures.values()].reduce((sum, { image }) => sum + (image.width * image.height * image.depth * 4 * 4) / 3, 0);
  return { bytes, ms: Object.fromEntries(times) };
}
