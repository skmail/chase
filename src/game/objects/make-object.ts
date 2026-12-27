import { packBaked, unpackBaked, type BakedObject } from './baked-file.ts';
import type { Pictures } from '../../engine/gpu/open-gpu.ts';
import { putTogether } from './build/put-together.ts';
import { forPhones } from './build/phone-pictures.ts';
import type { Pieces } from './build/pieces.ts';
import { CATALOGUE, type ObjectId } from './catalogue.ts';
import { fileNameOf } from './file-name.ts';

/** The place on the device of the player where finished objects are kept, so that only the first visit builds them. */
const KEPT = 'chase-objects';
const addressOf = (name: string, pictures: Pictures): string => `/objects/${pictures}/${name}`;

/** A browser can refuse to keep anything, for example in a private window. Then each visit builds. */
const openKept = (): Promise<Cache | null> => caches.open(KEPT).catch(() => null);

async function keep(kept: Cache, address: string, made: BakedObject): Promise<void> {
  try {
    await kept.put(address, new Response(await packBaked(made)));
  } catch (error) {
    console.warn(`[objects] ${address} cannot be kept on this device, so the next visit builds it again: ${String(error)}`);
  }
}

/** Development only: `bun run bake` lays finished objects down for the tests and the tools, and the server of the development gives them out. */
async function fromTools(name: string): Promise<BakedObject | null> {
  const answer = await fetch(`/baked/${name}`);
  return answer.ok && answer.headers.get('content-type') === 'application/octet-stream' ? unpackBaked(new Uint8Array(await answer.arrayBuffer())) : null;
}

/** Gives an object that is on this device already, or null. Nothing is downloaded. */
export async function readObject({ id, pictures }: { id: ObjectId; pictures: Pictures }): Promise<BakedObject | null> {
  const name = await fileNameOf(CATALOGUE.find((one) => one.id === id)!);
  const given = import.meta.env.DEV ? await fromTools(name) : null;
  if (given) return pictures === 'phone' ? forPhones(given) : given;
  const found = await (await openKept())?.match(addressOf(name, pictures));
  return found ? unpackBaked(new Uint8Array(await found.arrayBuffer())) : null;
}

/** Puts together what the workshop made. Only an object with its sharp pictures is kept. */
export async function finishObject({ pieces, pictures, isKept }: { pieces: Pieces; pictures: Pictures; isKept: boolean }): Promise<BakedObject> {
  const whole = putTogether(pieces);
  const made = pictures === 'phone' ? forPhones(whole) : whole;
  const kept = pieces.isFinal && isKept ? await openKept() : null;
  if (kept) await keep(kept, addressOf(await fileNameOf(CATALOGUE.find((one) => one.id === pieces.id)!), pictures), made);
  return made;
}

/** Those of these objects that this device does not have yet. */
export async function notKept({ ids, pictures }: { ids: readonly ObjectId[]; pictures: Pictures }): Promise<ObjectId[]> {
  const kept = await openKept();
  const isKept = await Promise.all(ids.map(async (id) => {
    const name = await fileNameOf(CATALOGUE.find((one) => one.id === id)!);
    if (import.meta.env.DEV && (await fetch(`/baked/${name}`, { method: 'HEAD' })).headers.get('content-type') === 'application/octet-stream') return true;
    return (await kept?.match(addressOf(name, pictures))) !== undefined;
  }));
  return ids.filter((_, k) => !isKept[k]);
}

/** Forgets the objects of older versions of the game. */
export async function forgetOld(pictures: Pictures): Promise<void> {
  const kept = await openKept();
  if (!kept) return;
  const wanted = new Set((await Promise.all(CATALOGUE.map(fileNameOf))).map((name) => addressOf(name, pictures)));
  for (const request of await kept.keys()) if (!wanted.has(new URL(request.url).pathname)) await kept.delete(request);
}
