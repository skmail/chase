import { packBaked, unpackBaked, type BakedObject } from './baked-file.ts';
import { buildObject } from './build/build-object.ts';
import { CATALOGUE, type ObjectId } from './catalogue.ts';
import { fileNameOf } from './file-name.ts';

/** The place on the device of the player where finished objects are kept, so that only the first visit builds them. */
const KEPT = 'chase-objects';
const addressOf = (name: string): string => `/objects/${name}`;

/** A browser can refuse to keep anything, for example in a private window. Then each visit builds. */
const openKept = (): Promise<Cache | null> => caches.open(KEPT).catch(() => null);

async function keep(kept: Cache, name: string, made: BakedObject): Promise<void> {
  try {
    await kept.put(addressOf(name), new Response(await packBaked(made)));
  } catch (error) {
    console.warn(`[objects] ${name} cannot be kept on this device, so the next visit builds it again: ${String(error)}`);
  }
}

/** Development only: `bun run bake` lays finished objects down for the tests and the tools, and the server of the development gives them out. */
async function fromTools(name: string): Promise<BakedObject | null> {
  const answer = await fetch(`/baked/${name}`);
  return answer.ok && answer.headers.get('content-type') === 'application/octet-stream' ? unpackBaked(new Uint8Array(await answer.arrayBuffer())) : null;
}

/** Gives an object of the catalogue: from this device when it is there, else built now. Nothing is downloaded. */
export async function makeObject(id: ObjectId): Promise<BakedObject> {
  const order = CATALOGUE.find((one) => one.id === id)!;
  const name = await fileNameOf(order);
  const given = import.meta.env.DEV ? await fromTools(name) : null;
  if (given) return given;
  const kept = await openKept();
  const found = await kept?.match(addressOf(name));
  if (found) return unpackBaked(new Uint8Array(await found.arrayBuffer()));
  const made = await buildObject(order);
  if (kept) await keep(kept, name, made);
  return made;
}

/** Forgets the objects of older versions of the game. */
export async function forgetOld(): Promise<void> {
  const kept = await openKept();
  if (!kept) return;
  const wanted = new Set((await Promise.all(CATALOGUE.map(fileNameOf))).map(addressOf));
  for (const request of await kept.keys()) if (!wanted.has(new URL(request.url).pathname)) await kept.delete(request);
}
