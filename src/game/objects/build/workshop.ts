/**
 * The workers that build objects on the device of the player. They live as long as something is built, so the library starts only once, and each worker keeps what it
 * learned. An object is ready two times: first with all its shapes and small pictures, then with its sharp pictures.
 */
import { buffersOf } from '../../../world-objects/kit/buffers.ts';
import { lendPainters } from '../../../world-objects/kit/painters.ts';
import type { DropRequest, Reply, Request, SentMaps } from '../../../world-objects/kit/worker.ts';
import type { Job, Packed, PackedShapes } from '../../../world-objects/pack/packer.ts';
import type { PackedMaps } from '../../../world-objects/pack/pictures.ts';
import type { ObjectOrder } from '../catalogue.ts';
import type { Role } from './library-worker.ts';
import { levelPieces, type LevelPieces, type Pieces } from './pieces.ts';

/** `painters`: for each hand, and only while it paints. */
export interface Crew { hands: number; painters: number; packers: number; /** Hands that paint side by side when no shapes wait any more. */ painting: number }
export interface Making { /** With pictures of at most 256 points. */ first: Promise<Pieces>; sharp: Promise<Pieces> }

/** A picture that is on its way. Objects share them. */
interface Picture { now: PackedMaps | null; isFinal: boolean; users: number; /** The request that paints it. */ from: number; begun: Promise<void>; sharp: Promise<void>; settle: (error?: Error) => void }
/** `urgent`: its sharp pictures are painted at once, and its worker takes nothing else until then. `calm`: its shapes wait while something else can be painted. */
export type Haste = 'urgent' | 'normal' | 'calm';
/** One level of detail of an object. */
interface Order { variant: Request['variants'][number]; haste: Haste; resolve: (level: LevelPieces) => void; reject: (error: Error) => void }
interface Hand { /** None while it has nothing to do: a worker keeps up to 200 MB of what it painted. */ worker: Worker | null; painters: Worker[]; /** The object whose levels it builds. */ last: Order['variant']['options'] | null; now: { id: number; order: Order; have: string[] } | null; /** Requests of which it has not painted the sharp pictures yet. */ owes: number; /** It paints them, and new shapes would stop it. */ paints: boolean }

const startWorker = (name: Role): Worker => new Worker(new URL('./library-worker.ts', import.meta.url), { type: 'module', name });

/** After so many points a packer makes room for a new one. */
const MANY_POINTS = 1 << 20;

/** Workers that pack shapes and pictures for the card. The one with the least to do gets the next. */
class Packers {
  private readonly hands: { worker: Worker | null; tickets: Set<number>; /** Points of the pictures that it packed. */ points: number }[];
  private readonly waiting = new Map<number, { resolve: (packed: Packed) => void; reject: (error: Error) => void }>();
  private count = 0;

  constructor(many: number) {
    this.hands = Array.from({ length: many }, () => ({ worker: null, tickets: new Set<number>(), points: 0 }));
  }

  private start(hand: Packers['hands'][number]): Worker {
    const { tickets } = hand;
    const worker = startWorker('packer');
    hand.points = 0;
    worker.addEventListener('message', ({ data }: MessageEvent<Packed>) => {
      tickets.delete(data.ticket);
      const asker = this.waiting.get(data.ticket)!;
      this.waiting.delete(data.ticket);
      if ('reason' in data) asker.reject(new Error(data.reason));
      else asker.resolve(data);
      // Its lists of a large picture lie in its memory until somebody cleans up. A new worker is there in a moment.
      if (tickets.size > 0 || hand.points < MANY_POINTS) return;
      worker.terminate();
      hand.worker = null;
    });
    worker.addEventListener('error', ({ message }) => { for (const ticket of tickets) this.waiting.get(ticket)!.reject(new Error(`A packer failed: ${message}`)); });
    return worker;
  }

  private ask(job: Omit<Job, 'ticket'>, transfer: Transferable[]): Promise<Packed> {
    const ticket = ++this.count;
    const hand = this.hands.reduce((least, one) => (one.tickets.size < least.tickets.size ? one : least));
    const worker = hand.worker ??= this.start(hand);
    if ('color' in job) hand.points += (job as { color: ImageBitmap }).color.width ** 2;
    hand.tickets.add(ticket);
    return new Promise((resolve, reject) => {
      this.waiting.set(ticket, { resolve, reject });
      worker.postMessage({ ...job, ticket }, transfer);
    });
  }
  async maps({ surface: { strands }, maps: { color, heights } }: SentMaps): Promise<PackedMaps> {
    return ((await this.ask({ color, heights: heights!, hasHoles: strands !== false }, [color, heights!.values.buffer])) as { maps: PackedMaps }).maps;
  }
  async shapes(raw: PackedShapes['raw']): Promise<PackedShapes> { return ((await this.ask({ raw }, buffersOf(raw))) as { shapes: PackedShapes }).shapes; }
  close(): void { for (const { worker } of this.hands) worker?.terminate(); }
}

export class Workshop {
  private readonly hands: Hand[];
  private readonly painters: number;
  private readonly painting: number;
  private readonly packers: Packers;
  private readonly orders: Order[] = [];
  private readonly pictures = new Map<string, Picture>();
  private count = 0;

  constructor({ hands, painters, packers, painting }: Crew) {
    this.painting = painting;
    this.packers = new Packers(packers);
    this.painters = painters;
    this.hands = Array.from({ length: hands }, () => ({ worker: null, painters: [], last: null, now: null, owes: 0, paints: false }));
  }

  private startBuilder(hand: Hand): Worker {
    const worker = startWorker('builder');
    worker.addEventListener('message', ({ data }: MessageEvent<Reply>) => this.hear(hand, data));
    worker.addEventListener('error', ({ message }) => this.fail(hand, `A builder failed: ${message || 'it did not start'}`));
    return worker;
  }

  make({ id, object, preset, settings, seed = 1, levels, density, resolution, moves }: ObjectOrder, haste: Haste): Making {
    // One for all levels: it also says which orders belong together.
    const options = { seed, style: 'realistic', theme: 'none', resolution, density } as const;
    const shapes = Promise.all(levels.map((level) => new Promise<LevelPieces>((resolve, reject) => {
      const { triangles, settings: own } = typeof level === 'number' ? { triangles: level, settings: {} } : level;
      const variant = { object, values: { ...settings, ...own }, options, places: {}, textures: {}, ...(moves && { moves: [...moves] }), triangles, raw: { preset, fine: true } };
      this.orders.push({ variant, haste, resolve, reject });
    })));
    queueMicrotask(() => this.next());
    const surfacesOf = (built: readonly LevelPieces[]) => [...new Set(built.flatMap(({ parts }) => parts.map(({ surface }) => surface)))];
    const pieces = (built: LevelPieces[], isFinal: boolean): Pieces => ({ id, levels: built, isFinal, surfaces: Object.fromEntries(surfacesOf(built).map((key) => [key, this.pictures.get(key)!.now!])) });
    const first = shapes.then(async (built) => {
      await Promise.all(surfacesOf(built).map((key) => this.pictures.get(key)!.begun));
      return pieces(built, false);
    });
    const sharp = shapes.then(async (built) => {
      await first;
      await Promise.all(surfacesOf(built).map((key) => this.pictures.get(key)!.sharp));
      const made = pieces(built, true);
      for (const { parts } of built) this.release(parts.map(({ surface }) => surface));
      return made;
    });
    // Who waits for only one of the two must not hear of the other one as an error that nobody caught.
    first.catch(() => undefined);
    sharp.catch(() => undefined);
    return { first, sharp };
  }

  close(): void {
    for (const hand of this.hands) this.rest(hand);
    this.packers.close();
  }

  private next(): void {
    for (const hand of this.hands) {
      if (hand.now || hand.paints) continue;
      if (this.canPaint(hand) && this.orders.every(({ haste, variant }) => haste === 'calm' && variant.options !== hand.last)) {
        this.paint(hand);
        continue;
      }
      const order = this.pick(hand);
      if (order) this.give(hand, order);
    }
    if (this.orders.length > 0 || this.hands.some(({ now }) => now)) return;
    for (const hand of this.hands) if (!hand.paints && this.canPaint(hand)) this.paint(hand);
  }
  private canPaint({ owes }: Hand): boolean { return owes > 0 && this.hands.filter(({ paints }) => paints).length < this.painting; }
  /** All levels of an object go to one worker: it still has the full form, and each level is made from it. */
  private pick(hand: Hand): Order | undefined {
    const { orders, hands } = this;
    const own = orders.findIndex(({ variant }) => variant.options === hand.last);
    const at = own >= 0 ? own : orders.findIndex(({ variant }) => !hands.some(({ last }) => last === variant.options));
    return at >= 0 ? orders.splice(at, 1)[0] : undefined;
  }
  /** Painters learn each object, and keep what they learned: 100 MB and more for a lion. So they come for this work only, and go with it. */
  private paint(hand: Hand): void {
    hand.paints = true;
    hand.painters = Array.from({ length: this.painters }, () => startWorker('painter'));
    lendPainters(hand.painters, hand.worker!);
    hand.worker!.postMessage({ id: ++this.count, have: [], kinds: [], more: false, variants: [] } satisfies Request);
  }

  private give(hand: Hand, order: Order): void {
    const have = [...this.pictures.keys()];
    for (const key of have) this.pictures.get(key)!.users++;
    hand.last = order.variant.options;
    hand.now = { id: ++this.count, order, have };
    hand.worker ??= this.startBuilder(hand);
    hand.worker.postMessage({ id: this.count, have, kinds: [], more: true, variants: [order.variant] } satisfies Request);
  }

  private hear(hand: Hand, reply: Reply): void {
    if (!('id' in reply)) return;
    if (reply.kind === 'maps') this.put(reply.maps, reply.id);
    if (reply.kind === 'shapes' && reply.id === hand.now?.id) this.shaped(hand, reply);
    if (reply.kind === 'failed') {
      if (reply.id === hand.now?.id) this.fail(hand, reply.reason);
      else for (const one of this.pictures.values()) if (one.from === reply.id) one.settle(new Error(reply.reason));
    }
  }

  private shaped(hand: Hand, reply: Extract<Reply, { kind: 'shapes' }>): void {
    const { id, order, have } = hand.now!;
    for (const maps of reply.maps) this.put(maps, id);
    // Two workers can begin the same picture. Only the first one paints it sharp.
    const drop = reply.maps.map(({ surface }) => surface.mapsKey).filter((key) => { const { isFinal, from } = this.pictures.get(key)!; return !isFinal && from !== id; });
    if (drop.length > 0) hand.worker!.postMessage({ drop } satisfies DropRequest);
    const raw = reply.objects[0].raw!;
    for (const { mapsKey } of raw.parts) this.pictures.get(mapsKey)!.users++;
    this.release(have);
    this.packers.shapes(raw).then((packed) => order.resolve(levelPieces(packed)), order.reject);
    const own = [...this.pictures.values()].filter(({ from, isFinal }) => from === id && !isFinal);
    hand.now = null;
    if (own.length > 0) {
      hand.owes++;
      void Promise.allSettled(own.map(({ sharp }) => sharp)).then(() => this.painted(hand));
    }
    const hasMore = this.orders.some(({ variant }) => variant.options === order.variant.options);
    if (order.haste === 'urgent' && hand.owes > 0 && !hasMore) this.paint(hand);
    this.next();
  }
  private rest(hand: Hand): void {
    for (const worker of [hand.worker, ...hand.painters]) worker?.terminate();
    [hand.worker, hand.painters] = [null, []];
  }
  private painted(hand: Hand): void {
    if (--hand.owes === 0 && hand.paints) {
      hand.paints = false;
      this.rest(hand);
    }
    this.next();
  }

  private put(maps: SentMaps, from: number): void {
    const { surface: { mapsKey }, final } = maps;
    const known = this.pictures.get(mapsKey);
    if (known?.isFinal || (known && !final && known.from !== from)) {
      maps.maps.color.close();
      return;
    }
    let settle!: Picture['settle'];
    const sharp = known?.sharp ?? new Promise<void>((resolve, reject) => { settle = (error) => (error ? reject(error) : resolve()); });
    sharp.catch(() => undefined);
    const picture: Picture = known ?? { now: null, isFinal: false, users: 0, from, begun: Promise.resolve(), sharp, settle };
    this.pictures.set(mapsKey, picture);
    picture.isFinal = final;
    const packed = this.packers.maps(maps).then((made) => {
      // The sharp one can be packed before the small one.
      if (final || !picture.isFinal || !picture.now) picture.now = made;
    });
    if (!known) picture.begun = packed;
    packed.then(() => { if (final) picture.settle(); }, picture.settle);
  }

  private release(keys: readonly string[]): void {
    for (const key of keys) if (--this.pictures.get(key)!.users === 0) this.pictures.delete(key);
  }

  private fail(hand: Hand, reason: string): void {
    if (!hand.now) return;
    const { order, have } = hand.now;
    hand.now = null;
    this.release(have);
    order.reject(new Error(`${order.variant.object}: ${reason}`));
    this.next();
  }
}
