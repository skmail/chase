/** Textures that the helpers paint while the shape of the same object is still built, so both are ready at about the same time. */
import type { Maps } from "./texture.ts";
import { areFree, finishAlone, type Sheet } from "./together.ts";

type Pictures = Maps<ImageBitmap>;
interface Begun {
  size: number;
  maps: Promise<Pictures | null>;
  ready?: Pictures | null;
}
const begun = new Map<string, Begun>();

function close({ color, normal }: Pictures): void {
  color.close();
  normal?.close();
}

/** Each sheet under the key of its pictures. While a slider moves the helpers have enough to do, and then this does nothing. */
export function beginEarly(sheets: ReadonlyMap<string, Sheet>): void {
  if (!areFree()) return;
  for (const { maps } of begun.values()) void maps.then((old) => old && close(old));
  begun.clear();
  for (const [key, sheet] of sheets) {
    // What goes wrong here is painted again in the usual way, which tells the reason.
    const one: Begun = { size: sheet.size, maps: finishAlone(sheet).catch(() => null) };
    void one.maps.then((maps) => (one.ready = maps));
    begun.set(key, one);
  }
}
export const isBegun = (key: string, size: number): boolean => begun.get(key)?.size === size;

/** The pictures can go to the page only once, so they are taken away here. */
export function takeEarly(key: string, size: number): Promise<Pictures | null> | null {
  if (!isBegun(key, size)) return null;
  const { maps } = begun.get(key)!;
  begun.delete(key);
  return maps;
}
/** The same, when they are finished already. */
export function takeReady(key: string, size: number): Pictures | null {
  const ready = isBegun(key, size) ? begun.get(key)!.ready : null;
  if (ready) begun.delete(key);
  return ready ?? null;
}
