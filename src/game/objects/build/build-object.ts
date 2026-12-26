import type { BakedObject } from '../baked-file.ts';
import type { ObjectOrder } from '../catalogue.ts';
import { putTogether } from './put-together.ts';
import { Workshop } from './workshop.ts';

/** One object alone, for the tools. */
export async function buildObject(order: ObjectOrder): Promise<BakedObject> {
  const workshop = new Workshop({ hands: 1, painters: 2, packers: 2, painting: 1 });
  try { return putTogether(await workshop.make(order, 'urgent').sharp); } finally { workshop.close(); }
}
