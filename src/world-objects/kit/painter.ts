/** One of several helpers of the worker. Each one paints strips of a texture, and finishes whole ones. */
import * as MATHS from "../maths/index.ts";
import { runGenerator, type BuildOptions, type ParamValue, type Places } from "./contract.ts";
import type { Pixel, TextureVars } from "./draw.ts";
import { drawingOf, type Recipe } from "./drawing.ts";
import { findEntry, gather } from "./library.ts";
import type { SurfaceSpec } from "./describe.ts";
import { PLAIN } from "./dress.ts";
import { play, type Strokes } from "./strokes.ts";
import { canStay, type Sheets, sheetsOf } from "./sheets.ts";
import { STYLES, type StyleName } from "./styles.ts";
import { allKey, drawingKey, finishBare, isForCard, joinRows, keepsGrain, paintHeights, paintMaps, paintRowsFast, rowsOf, type Maps, type Rows, type TextureSpec } from "./texture.ts";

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
  /** The drawing itself, for the first time that a helper needs it. */
  recipe?: Recipe | undefined;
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
  /** Everything that is needed to do it without the object, when all of it can be sent. */
  parts?: Parts | undefined;
  name: string;
  color: string;
  texture: Omit<TextureSpec, keyof Drawings>;
  style: StyleName;
  size: number;
  fine: boolean;
  /** As sheets when that is possible, see sheets.ts. */
  here: boolean;
  /** Null when the style shows nothing of it. "yours" when nobody has it yet: the helper paints it too, and sends it back. */
  bare: Rows | "yours" | null;
}

/** The drawing of the material, itself only for the first time, and the strokes over it. */
export interface Parts {
  drawing: string;
  recipe?: Recipe | undefined;
  draw: Strokes;
  relief: Strokes;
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

/** Says that the drawing is there, so nobody needs the rest of the object. */
const FOUND = new Error("found");
/** Most generators make their surfaces first, so this takes a moment and not the time of the whole shape. */
async function learn({ object, values, options, places }: Made, isKnown: () => boolean): Promise<void> {
  const owner = await findEntry(object).load();
  const others = await gather(owner, places, new Set(), {});
  const keep = ({ texture }: SurfaceSpec) => {
    drawings.set(drawingKey(texture), texture.pixel);
    complete.set(allKey(texture), texture);
    if (isKnown()) throw FOUND;
    return new MATHS.Material();
  };
  try {
    runGenerator(owner, values, options, keep, others);
  } catch (error) {
    if (error !== FOUND) throw error;
  }
}

async function paintFor(asker: Asker, strip: Strip): Promise<void> {
  const { ticket, drawing, recipe, name, color, vars, size, from, to } = strip;
  if (recipe) drawings.set(drawing, drawingOf(recipe));
  if (!drawings.has(drawing)) await learn(strip, () => drawings.has(drawing));
  const rows = await paintRowsFast(name, color, { pixel: drawings.get(drawing)!, vars }, size, from, to);
  asker.postMessage({ ticket, rows }, [rows.colors.buffer, rows.heights.buffer]);
}

/** A card paints much more at once, and each way to it and back takes a moment. */
const [ROWS, CARD_ROWS] = [32, 512];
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
  const rows = (await isForCard(spec)) ? CARD_ROWS : ROWS;
  for (let from = 0; from < size; from += rows) {
    strips.push(await paintRowsFast(name, color, spec, size, from, Math.min(from + rows, size)));
    await nextTurn();
  }
  return rowsOf(joinRows(size, strips, keepsGrain(spec)));
}

function unpack({ drawing, recipe, draw, relief }: Parts): Drawings {
  if (recipe) drawings.set(drawing, drawingOf(recipe));
  return { pixel: drawings.get(drawing)!, draw: play(draw), relief: play(relief) };
}

/** For the card of a game. Whoever gets the sheets can still ask for the same from the processor. False when nobody wants them, or when they cannot say everything. */
function sendSheets(asker: Asker, wish: Finishing, spec: TextureSpec): boolean {
  const { ticket, name, color, style, size } = wish;
  const { wear, texture: look } = STYLES[style];
  const found = wish.here && canStay(spec, look!) && sheetsOf(name, color, spec, { ...look!, wear }, size);
  if (!found) return false;
  const { port1, port2 } = new MessageChannel();
  port1.addEventListener("message", () => void answer(port1, { ...wish, here: false }), { once: true });
  port1.start();
  const sheets: Sheets = { ...found.sheets, plain: port2 };
  asker.postMessage({ ticket, maps: { ...found, sheets } }, [found.color, sheets.numbers.buffer, sheets.relief.buffer, sheets.strokes.buffer, port2]);
  return true;
}

function sendMaps(asker: Asker, wish: Finishing, made: Maps, bare: Rows | null): void {
  const { color: top, normal, heights } = made;
  const maps: Maps<ImageBitmap> = { color: top.transferToImageBitmap(), normal: normal && normal.transferToImageBitmap(), ...(heights && { heights }) };
  const { ticket } = wish;
  const back = wish.bare === "yours" ? bare : null;
  asker.postMessage({ ticket, maps, ...(back && { bare: back }) }, [maps.color, ...(maps.normal ? [maps.normal] : []), ...(heights ? [heights.values.buffer] : []), ...(back ? [back.colors.buffer, back.heights.buffer] : [])]);
}

async function finishFor(asker: Asker, wish: Finishing): Promise<void> {
  const { ticket, finishing, parts, name, color, texture, style, size, fine } = wish;
  if (!parts && !complete.has(finishing)) await learn(wish, () => complete.has(finishing));
  const own = parts ? unpack(parts) : complete.get(finishing);
  if (!own) {
    asker.postMessage({ ticket, maps: null }, []);
    return;
  }
  const spec: TextureSpec = { ...texture, pixel: own.pixel, draw: own.draw, relief: own.relief };
  const { wear, texture: look } = STYLES[style];
  if (sendSheets(asker, wish, spec)) return;
  const bare = wish.bare === "yours" ? await bareFor(wish, spec) : wish.bare;
  const steps = finishBare({ name, base: color, spec, size }, bare, (fine ? paintHeights : paintMaps)(name, color, spec, wear, look!, size));
  let step = steps.next();
  for (; !step.done; step = steps.next()) await nextTurn();
  sendMaps(asker, wish, step.value, bare);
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
