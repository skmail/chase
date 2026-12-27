import type { Pictures } from '../../engine/gpu/open-gpu.ts';
import type { JobPool } from '../../engine/jobs/job-pool.ts';
import type { Jobs } from '../../jobs/registry.ts';
import type { BakedObject } from './baked-file.ts';
import { Workshop, type Crew, type Haste, type Making } from './build/workshop.ts';
import { CATALOGUE, type ObjectId, type ObjectOrder } from './catalogue.ts';

export type Objects = Map<ObjectId, BakedObject>;
/** Objects with small pictures, and the promise of each one with sharp ones. */
export interface Begun { objects: Objects; later: Map<ObjectId, Promise<BakedObject>> }
/** Each worker holds the library and an object in its memory, and a phone closes a page that takes too much. */
const crewFor = (pictures: Pictures): Crew => {
  const cores = navigator.hardwareConcurrency || 2;
  if (pictures === 'phone') return { hands: 2, painters: 1, packers: 2, painting: 1 };
  return { hands: Math.min(Math.max(cores - 4, 1), 5), painters: 2, packers: 3, painting: 3 };
};

/** Where the game gets its objects: from this device when they are there, else from the workshop. */
export class ObjectSource {
  private readonly pool: JobPool<Jobs>;
  private readonly pictures: Pictures;
  private readonly missing: Set<ObjectId>;
  private workshop: Workshop | undefined;
  /** One for each object that may be put together at the same time: all at once would fill the memory of a phone, and take the processor from the chase. */
  private readonly lanes: Promise<unknown>[];
  private lane = 0;
  private constructor(pool: JobPool<Jobs>, pictures: Pictures, missing: Set<ObjectId>) {
    this.pool = pool;
    this.pictures = pictures;
    this.missing = missing;
    this.lanes = Array.from({ length: pictures === 'phone' ? 2 : 4 }, () => Promise.resolve());
  }
  static async open(pool: JobPool<Jobs>, pictures: Pictures, ids: readonly ObjectId[]): Promise<ObjectSource> {
    return new ObjectSource(pool, pictures, new Set(await pool.run('find missing objects', { ids, pictures })));
  }

  get isFirstVisit(): boolean { return this.missing.size > 0; }
  /** At least one of these must be built. */
  lacks(ids: readonly ObjectId[]): boolean { return ids.some((id) => this.missing.has(id)); }

  private build(id: ObjectId, haste: Haste): Making {
    return this.shop().make(CATALOGUE.find((one) => one.id === id)!, haste);
  }
  private shop(): Workshop { return this.workshop ??= new Workshop(crewFor(this.pictures)); }
  private async finish(making: Making['first'], isKept = true): Promise<BakedObject> {
    const pieces = await making;
    const lane = this.lane++ % this.lanes.length;
    const made = this.lanes[lane].then(() => this.pool.run('finish object', { pieces, pictures: this.pictures, isKept }));
    this.lanes[lane] = made.catch(() => undefined);
    const object = await made;
    if (isKept && pieces.isFinal) this.missing.delete(object.head.id as ObjectId);
    return object;
  }
  private async read(id: ObjectId): Promise<BakedObject> {
    const found = await this.pool.run('read object', { id, pictures: this.pictures });
    // The browser can throw its store away at any moment.
    return found ?? this.finish(this.build(id, 'urgent').sharp);
  }

  /** Objects with all that they will ever have. The first ones are asked for first. */
  async whole(ids: readonly ObjectId[], report?: (id: ObjectId, made: number) => void): Promise<Objects> {
    const made: Objects = new Map();
    await Promise.all(ids.map(async (id) => {
      made.set(id, await (this.missing.has(id) ? this.finish(this.build(id, 'urgent').sharp) : this.read(id)));
      report?.(id, made.size);
    }));
    return made;
  }

  /** What is not on this device yet comes with small pictures, and `later` has a promise for each of these. */
  async begin(ids: readonly ObjectId[], haste: Haste, report: (id: ObjectId, made: number) => void): Promise<Begun> {
    const later = new Map<ObjectId, Promise<BakedObject>>();
    const small = ids.filter((id) => this.missing.has(id));
    const count = { made: 0 };
    const heard = (id: ObjectId) => report(id, ++count.made);
    const first = this.whole(ids.filter((id) => !small.includes(id)), heard);
    const objects: Objects = new Map();
    await Promise.all(small.map(async (id) => {
      const making = this.build(id, haste);
      const whole = this.finish(making.sharp);
      whole.catch(() => undefined);
      later.set(id, whole);
      objects.set(id, await this.finish(making.first));
      heard(id);
    }));
    for (const [id, object] of await first) objects.set(id, object);
    return { objects, later };
  }

  /** An object that is not in the catalogue: somebody plays with its settings. It is never kept on the device. */
  attempt(order: ObjectOrder): { first: Promise<BakedObject>; sharp: Promise<BakedObject> } {
    const { first, sharp } = this.shop().make(order, 'urgent');
    return { first: this.finish(first), sharp: this.finish(sharp, false) };
  }

  /** Nothing more is built. */
  close(): void {
    this.workshop?.close();
    this.workshop = undefined;
  }
}
