/** One of several helpers of the worker. Each one paints strips of a texture, and finishes whole ones. */
import * as MATHS from "../maths/index.ts";
import { runGenerator, type BuildOptions, type ParamValue, type Places } from "./contract.ts";
import type { Pixel, TextureVars } from "./draw.ts";
import { findEntry, gather } from "./library.ts";
import type { SurfaceSpec } from "./describe.ts";
import { PLAIN } from "./dress.ts";
import { STYLES, type StyleName } from "./styles.ts";
import { allKey, drawingKey, finishBare, joinRows, keepsGrain, paintHeights, paintMaps, paintRows, rowsOf, type Maps, type Rows, type TextureSpec } from "./texture.ts";

/** The object that a texture belongs to. */
export interface Made {
  object: string;
  values: Record<string, ParamValue>;
  options: BuildOptions;
  places: Places;
}
export interface Strip extends Made {
  /** Comes back with the rows, so a late strip never lands in a newer picture. */
  ticket: number;
  /** Which drawing of the object, see drawingKey. */
  drawing: string;
  name: string;
  color: string;
  vars: TextureVars;
  size: number;
  from: number;
  to: number;
}
type Drawings = Pick<TextureSpec, "pixel" | "draw" | "relief">;
/** All that comes after the bare material: marks, finish, wear, light and relief. */
export interface Finishing extends Made {
  ticket: number;
  /** Which drawings of the object, see allKey. */
  finishing: string;
  name: string;
  color: string;
  texture: Omit<TextureSpec, keyof Drawings>;
  style: StyleName;
  size: number;
  fine: boolean;
  /** Null when the style shows nothing of it. "yours" when nobody has it yet: the helper paints it too, and sends it back. */
  bare: Rows | "yours" | null;
}

export type Helped = { ticket: number; rows: Rows } | { ticket: number; maps: Maps<ImageBitmap> | null; bare?: Rows } | { ticket: number; reason: string };
/** A painter can serve several workers. Each of them has its own way to it. */
export interface Joined {
  port: MessagePort;
}

interface Asker {
  postMessage(reply: Helped, transfer: Transferable[]): void;
}
const page = self as unknown as Asker;
/** A drawing is a function and cannot be sent. So the object is built here once to get its drawings, and they serve all settings. */
const drawings = new Map<string, Pixel>();
const complete = new Map<string, Drawings>([[allKey(PLAIN), PLAIN]]);

const keep = ({ texture }: SurfaceSpec) => {
  drawings.set(drawingKey(texture), texture.pixel);
  complete.set(allKey(texture), texture);
  return new MATHS.Material();
};
async function learn({ object, values, options, places }: Made): Promise<void> {
  const owner = await findEntry(object).load();
  runGenerator(owner, values, options, keep, await gather(owner, places, new Set(), {}));
}

async function paintFor(asker: Asker, strip: Strip): Promise<void> {
  const { ticket, drawing, name, color, vars, size, from, to } = strip;
  if (!drawings.has(drawing)) await learn(strip);
  const rows = paintRows(name, color, { pixel: drawings.get(drawing)!, vars }, size, from, to);
  asker.postMessage({ ticket, rows }, [rows.colors.buffer, rows.heights.buffer]);
}

const ROWS = 32;
const channel = new MessageChannel();
/** Lets a strip go first that a moving slider waits for. */
const nextTurn = () =>
  new Promise<void>((resolve) => {
    channel.port1.addEventListener("message", () => resolve(), { once: true });
    channel.port1.start();
    channel.port2.postMessage(null);
  });

/** The complete material, before anything is drawn over it. */
async function bareFor({ name, color, size }: Finishing, spec: TextureSpec): Promise<Rows> {
  const strips: Rows[] = [];
  for (let from = 0; from < size; from += ROWS) {
    strips.push(paintRows(name, color, spec, size, from, Math.min(from + ROWS, size)));
    await nextTurn();
  }
  return rowsOf(joinRows(size, strips, keepsGrain(spec)));
}

async function finishFor(asker: Asker, wish: Finishing): Promise<void> {
  const { ticket, finishing, name, color, texture, style, size, fine } = wish;
  if (!complete.has(finishing)) await learn(wish);
  const own = complete.get(finishing);
  if (!own) {
    asker.postMessage({ ticket, maps: null }, []);
    return;
  }
  const spec: TextureSpec = { ...texture, pixel: own.pixel, draw: own.draw, relief: own.relief };
  const { wear, texture: look } = STYLES[style];
  const bare = wish.bare === "yours" ? await bareFor(wish, spec) : wish.bare;
  const steps = finishBare({ name, base: color, spec, size }, bare, (fine ? paintHeights : paintMaps)(name, color, spec, wear, look!, size));
  let step = steps.next();
  for (; !step.done; step = steps.next()) await nextTurn();
  const { color: top, normal, heights } = step.value;
  const maps: Maps<ImageBitmap> = { color: top.transferToImageBitmap(), normal: normal && normal.transferToImageBitmap(), ...(heights && { heights }) };
  const back = wish.bare === "yours" ? bare : null;
  asker.postMessage({ ticket, maps, ...(back && { bare: back }) }, [maps.color, ...(maps.normal ? [maps.normal] : []), ...(heights ? [heights.values.buffer] : []), ...(back ? [back.colors.buffer, back.heights.buffer] : [])]);
}

const answer = (asker: Asker, wish: Strip | Finishing): Promise<void> =>
  ("finishing" in wish ? finishFor(asker, wish) : paintFor(asker, wish)).catch((error: unknown) => asker.postMessage({ ticket: wish.ticket, reason: error instanceof Error ? (error.stack ?? error.message) : String(error) }, []));

export function receive(data: Strip | Finishing | Joined): void {
  if (!("port" in data)) {
    void answer(page, data);
    return;
  }
  const { port } = data;
  port.addEventListener("message", ({ data: wish }: MessageEvent<Strip | Finishing>) => void answer(port, wish));
  port.start();
}
