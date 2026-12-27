import objects from '../../world-objects/objects.json' with { type: 'json' };
import type { ObjectOrder } from './catalogue.ts';

/** Count it up when the form of a finished object changes, or the way in which src/game/objects/build makes it. */
const FORMAT = 10;
const versions = new Map(objects.map(({ name, version }) => [name, version]));

/** The name under which a finished object is kept. It holds the order, the version of the generator and the form, so an old one is never found. */
export async function fileNameOf(order: ObjectOrder): Promise<string> {
  const text = new TextEncoder().encode(JSON.stringify([FORMAT, versions.get(order.object), order]));
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', text)).subarray(0, 6)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${order.id}.${hash}.bin`;
}
