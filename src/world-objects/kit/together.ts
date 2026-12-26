/** The helpers of a worker: together they paint the rows of a texture, and each of them can finish another one meanwhile. */
import type { SurfaceSpec } from "./describe.ts";
import { isDrawing, type Recipe } from "./drawing.ts";
import { seedOf } from "./layers.ts";
import type { Finishing, Helped, Made, Parts, Strip } from "./painter.ts";
import { paintersFor } from "./painters.ts";
import { createRng, hash } from "./rng.ts";
import { record } from "./strokes.ts";
import { STYLES, type StyleName } from "./styles.ts";
import { canStay } from "./sheets.ts";
import { allKey, bareOf, drawingKey, hasBare, isForCard, joinRows, keepBare, keepsGrain, type Maps, type Rows, type TextureSpec } from "./texture.ts";

type Helper = Worker | MessagePort;
export interface Sheet {
  made: Made;
  spec: SurfaceSpec;
  style: StyleName;
  size: number;
  /** With heights in the place of normals. */
  fine: boolean;
  /** As sheets, see sheets.ts. */
  here: boolean;
}
type Asked = Omit<Strip, "ticket"> | Omit<Finishing, "ticket">;

const STRIP_ROWS = 64;
/** So many points are painted at the same time. Each one needs about 30 bytes. */
const POINTS = 16 << 20;

const helpers: Helper[] = [];
/** The finishing that each helper still has to do. */
const load = new Map<Helper, number>();
/** The helpers belong to the page, and other workers use them too. */
let isShared = false;
let tickets = 0;

export function shareHelpers(ports: readonly MessagePort[]): void {
  isShared = true;
  helpers.push(...ports);
  for (const port of ports) port.start();
}
/** Starts the helpers. Their code can load while the shapes are built. */
export function start(): void {
  // Those of the page are there before anything is painted.
  const wanted = isShared ? 0 : paintersFor(navigator.hardwareConcurrency);
  while (helpers.length < wanted) helpers.push(new Worker(new URL("./start-painter.ts", import.meta.url), { type: "module" }));
}

/** The drawings that went to each helper. They arrive in order, so each one is sent only once. */
const sent = new WeakMap<Helper, Set<string>>();
function recipeFor(helper: Helper, { pixel }: TextureSpec): Recipe | undefined {
  if (!isDrawing(pixel)) return undefined;
  const known = sent.get(helper) ?? new Set();
  sent.set(helper, known);
  const { recipe } = pixel;
  if (known.has(recipe.mark)) return undefined;
  known.add(recipe.mark);
  return recipe;
}
/** All that a helper needs, so it never builds the object only to find a drawing. Undefined when one of the drawings cannot be sent. */
function partsFor(helper: Helper, name: string, texture: TextureSpec): Parts | undefined {
  if (!isDrawing(texture.pixel)) return undefined;
  const [draw, relief] = [texture.draw, texture.relief].map((one) => record(one, createRng(hash(name)), texture.vars ?? {}));
  return draw && relief ? { drawing: drawingKey(texture), recipe: recipeFor(helper, texture), draw, relief } : undefined;
}

function ask(helper: Helper, asked: Asked): Promise<Helped> {
  const ticket = ++tickets;
  return new Promise((resolve, reject) => {
    const end = new AbortController();
    const onReply = ({ data }: MessageEvent<Helped>) => {
      if (data.ticket !== ticket) return;
      end.abort();
      if ("reason" in data) reject(new Error(`A painter failed: ${data.reason}`));
      else resolve(data);
    };
    // Such as code that did not load.
    const onError = (event: Event) => {
      end.abort();
      reject(new Error(`A painter failed: ${event instanceof ErrorEvent ? event.message : "it did not start"}`));
    };
    helper.addEventListener("message", onReply as EventListener, { signal: end.signal });
    helper.addEventListener("error", onError, { signal: end.signal });
    helper.postMessage({ ...asked, ticket }, []);
  });
}

/** Paints the generator's own picture with all helpers. Ends early when nobody wants it any more. */
export async function paintTogether({ made, spec, style, size }: Sheet, isWanted: () => boolean): Promise<void> {
  const { color, texture } = spec;
  const name = seedOf(spec);
  if (STYLES[style].texture!.own === 0 || hasBare(name, color, texture, size)) return;
  // A card needs no help: one helper lets it paint the whole picture, see finishAlone.
  if (await isForCard(texture)) return;
  start();
  const strips: Rows[] = [];
  let next = 0;
  // Small pictures get smaller strips, so every helper has work until the end.
  const rows = Math.min(STRIP_ROWS, size / 16);
  const order = { ...made, drawing: drawingKey(texture), name, color, vars: texture.vars ?? {}, size };
  const work = async (helper: Helper) => {
    for (let k = next++; k * rows < size && isWanted(); k = next++) {
      const painted = await ask(helper, { ...order, recipe: recipeFor(helper, texture), from: k * rows, to: Math.min((k + 1) * rows, size) });
      if ("rows" in painted) strips[k] = painted.rows;
    }
  };
  await Promise.all(helpers.map(work));
  if (isWanted()) keepBare(name, color, texture, size, joinRows(size, strips, keepsGrain(texture)));
}

const leastBusy = () => helpers.toSorted((a, b) => (load.get(a) ?? 0) - (load.get(b) ?? 0))[0]!;
/** True while no helper finishes a texture. */
export const areFree = (): boolean => [...load.values()].every((points) => points === 0);

/**
 * One helper does the whole way from the drawing to the finished pictures. This worker can build a shape meanwhile. The material comes back too,
 * because another style begins with it. Null when the helper does not know the drawing.
 */
export async function finishAlone({ made, spec, style, size, fine, here }: Sheet): Promise<Maps<ImageBitmap> | null> {
  start();
  const { draw: _draw, relief: _relief, pixel: _pixel, ...texture } = spec.texture;
  const [name, { color }, helper] = [seedOf(spec), spec, leastBusy()];
  load.set(helper, (load.get(helper) ?? 0) + size ** 2);
  try {
    const bare = STYLES[style].texture!.own === 0 ? null : hasBare(name, color, spec.texture, size) ? bareOf(name, color, spec.texture, size) : "yours";
    const done = await ask(helper, { ...made, parts: partsFor(helper, name, spec.texture), finishing: allKey(spec.texture), name, color, texture, style, size, fine, here, bare });
    if (!("maps" in done)) return null;
    if (done.bare) keepBare(name, color, spec.texture, size, joinRows(size, [done.bare], true));
    return done.maps;
  } finally {
    load.set(helper, load.get(helper)! - size ** 2);
  }
}
/** All helpers paint the material of a texture together, and one of them finishes it. Null also when nobody wants it any more. */
export async function finishElsewhere(sheet: Sheet, isWanted: () => boolean): Promise<Maps<ImageBitmap> | null> {
  // The card of the game paints the material.
  if (!sheet.here || !canStay(sheet.spec.texture, STYLES[sheet.style].texture!)) await paintTogether(sheet, isWanted);
  return isWanted() ? finishAlone(sheet) : null;
}

/** Does the work for each of these, several at the same time, but never with too many points at once. */
export async function several<T>(things: readonly T[], sizeOf: (thing: T) => number, work: (thing: T) => Promise<void>): Promise<void> {
  const largest = Math.max(...things.map(sizeOf), 1);
  const most = Math.min(Math.max(Math.floor(POINTS / largest ** 2), 1), paintersFor(navigator.hardwareConcurrency));
  const queue = [...things];
  const one = async () => {
    for (let thing = queue.shift(); thing !== undefined; thing = queue.shift()) await work(thing);
  };
  await Promise.all(Array.from({ length: most }, one));
}
