/** What both kinds of world have in common: a list of orders, the workers that build them, and the textures that objects share. See world.ts and pack/world.ts. */
import type { BuildOptions, ParamValue, Places } from "./kit/contract.ts";
import type { Tunings } from "./kit/layers.ts";
import { lendPainters, startPainters } from "./kit/painters.ts";
import type { MoveWish } from "./kit/rig.ts";
import type { DropRequest, Reply, Request, SentMaps } from "./kit/worker.ts";

/** What to build. Everything but the name can stay out. */
export interface Wish {
  object: string;
  preset?: string;
  settings?: Record<string, ParamValue>;
  seed?: number;
  /** What stands on it: `{ roof: [{ object: "lantern", count: 3 }] }`. */
  places?: Places;
  textures?: Tunings;
  /** At most so many. Without a number about 8,000, and more only when the form would break. Stripes and spots go into a picture. */
  triangles?: number;
  /**
   * With bones for its movements: a chest that opens. It then stands as they begin, and `object.moves` has their names, but not when this
   * preset has none. Animals and people have theirs without it.
   * A list has only these, which saves time and memory: `["Idle", { name: "Walk", speed: 1.4 }]`.
   */
  moves?: MoveWish;
  /** It goes before all that wait and are not urgent, such as what the first picture shows. */
  urgent?: boolean;
}
export interface WorldOptions extends Partial<Omit<BuildOptions, "seed">> {
  triangles?: number;
  /** How many objects are built at the same time, each one in its own worker. They share the painters and all textures. Four are good for a game that asks for many at its start. */
  workers?: number;
}
export interface World<Built> {
  build(wish: Wish): Promise<Built>;
  /** Ends the workers. The objects stay. */
  close(): void;
}

/** How a world keeps a texture on the graphics card. */
export interface Keeper<Picture> {
  /** Puts what is painted into a picture, a new one when there is none yet. It can take a while. */
  fill(maps: SentMaps, known: Picture | null): { picture: Picture; ready?: Promise<void> };
  free(picture: Picture): void;
}
/** A texture with all its smaller copies, and how many use it. */
interface Entry<Picture> {
  picture: Picture;
  isFinal: boolean;
  users: number;
  /** The request that paints it. */
  from: number;
  /** Ends when it is sharp, or when it never will be. */
  sharp: Promise<void>;
  settle: () => void;
}

/** Textures that several objects use. Each one goes with its last user. */
export class Store<Picture> {
  private readonly keeper: Keeper<Picture>;
  private readonly entries = new Map<string, Entry<Picture>>();

  constructor(keeper: Keeper<Picture>) {
    this.keeper = keeper;
  }

  put(maps: SentMaps, from: number): void {
    const { surface: { mapsKey }, final } = maps;
    const known = this.entries.get(mapsKey);
    // Two workers can paint the same one. The first that is sharp stays, and a small one never comes in its place.
    if (known?.isFinal || (known && !final && known.from !== from)) {
      for (const picture of [maps.maps.color, maps.maps.normal]) picture?.close();
      return;
    }
    const { picture, ready } = this.keeper.fill(maps, known?.picture ?? null);
    let settle!: () => void;
    const entry = known ?? { picture, isFinal: false, users: 0, from, sharp: new Promise<void>((resolve) => (settle = resolve)), settle };
    this.entries.set(mapsKey, entry);
    entry.isFinal = final;
    if (!final) return;
    if (ready) void ready.then(entry.settle, entry.settle);
    else entry.settle();
  }

  has(key: string): boolean {
    return this.entries.has(key);
  }

  /** Whose painting it is, when it is not sharp yet. */
  painterOf(key: string): number | undefined {
    const entry = this.entries.get(key);
    return entry?.isFinal ? undefined : entry?.from;
  }

  take(key: string): Pick<Entry<Picture>, "picture" | "sharp"> {
    const entry = this.entries.get(key)!;
    entry.users++;
    return entry;
  }

  /** All of them, so that nobody paints them again. Those that are not sharp yet become sharp for their first object. */
  takeAll(): string[] {
    const keys = [...this.entries.keys()];
    for (const key of keys) this.take(key);
    return keys;
  }

  /** The painting of this request failed, so its textures stay small. */
  giveUp(from: number): void {
    for (const entry of this.entries.values()) if (entry.from === from) entry.settle();
  }

  release(key: string): void {
    const entry = this.entries.get(key)!;
    if (--entry.users > 0) return;
    this.entries.delete(key);
    entry.settle();
    this.keeper.free(entry.picture);
  }
}

export interface Shapes extends Extract<Reply, { kind: "shapes" }> {
  /** The name of the object. */
  name: string;
}
export interface Maker<Picture, Built> {
  store: Store<Picture>;
  /** Asks the workers for heights and exact tints. */
  fine: boolean;
  /** Takes its textures from the store before it waits for anything. */
  finish(shapes: Shapes): Built | Promise<Built>;
  close(): void;
}

interface Order<Built> {
  wish: Wish;
  resolve: (object: Built | Promise<Built>) => void;
  reject: (reason: Error) => void;
}

/** One worker that builds shapes, and what it builds now with the textures that must stay until it is there. */
interface Hand<Built> {
  worker: Worker;
  current: (Order<Built> & { id: number; have: string[] }) | null;
  /** It was told that more shapes come, so it does not paint sharp textures yet. */
  waits: boolean;
}

/** The next order for a free worker. Two copies of one object at the same time would paint the same textures twice, so another object goes first when there is one. */
function pick<Built>(orders: Order<Built>[], hands: readonly Hand<Built>[]): Order<Built> | undefined {
  const busy = new Set(hands.map(({ current }) => current?.wish.object));
  const first = orders.findIndex(({ wish }) => !busy.has(wish.object) && Boolean(wish.urgent) === Boolean(orders[0]!.wish.urgent));
  return orders.splice(Math.max(first, 0), 1)[0];
}

export function openWorld<Picture, Built>({ store, fine, finish, close }: Maker<Picture, Built>, { resolution = 1024, density, triangles, style = "realistic", theme = "none", workers = 1 }: WorldOptions): World<Built> {
  const orders: Order<Built>[] = [];
  const painters: Worker[] = [];
  let count = 0;

  const give = (hand: Hand<Built>, order: Order<Built>) => {
    const { object, preset, settings = {}, seed = 1, places = {}, textures = {}, moves, triangles: most = triangles } = order.wish;
    const have = store.takeAll();
    hand.current = { ...order, id: ++count, have };
    // Several workers paint only when none of them builds, because the shapes come first.
    hand.waits = hands.length > 1 || orders.length > 0;
    const request: Request = {
      id: count, have, kinds: [], more: hand.waits,
      variants: [{ object, values: settings, options: { seed, style, theme, resolution, ...(density !== undefined && { density }) }, places, textures, ...(moves && { moves }), ...(most !== undefined && { triangles: most }), raw: { preset, fine } }],
    };
    hand.worker.postMessage(request, []);
  };
  const next = () => {
    for (const hand of hands) {
      if (hand.current) continue;
      const order = pick(orders, hands);
      if (order) give(hand, order);
    }
    if (hands.some(({ current }) => current)) return;
    if (hands.length > 1 && painters.length === 0) {
      painters.push(...startPainters());
      for (const { worker } of hands) lendPainters(painters, worker);
    }
    for (const hand of hands) {
      if (hand.waits) hand.worker.postMessage({ id: ++count, have: [], kinds: [], more: false, variants: [] } satisfies Request, []);
      hand.waits = false;
    }
  };
  const end = (hand: Hand<Built>) => {
    for (const key of hand.current!.have) store.release(key);
    hand.current = null;
    next();
  };
  const fail = (hand: Hand<Built>, reason: string) => {
    if (!hand.current) return;
    hand.current.reject(new Error(`${hand.current.wish.object}: ${reason}`));
    end(hand);
  };
  const hear = (hand: Hand<Built>, reply: Reply) => {
    const { worker, current } = hand;
    // Without its objects nobody needs a texture any more.
    if (reply.kind === "maps" && store.has(reply.maps.surface.mapsKey)) store.put(reply.maps, reply.id);
    if (reply.kind === "failed" && reply.id !== current?.id) store.giveUp(reply.id);
    if (!current || !("id" in reply) || reply.id !== current.id) return;
    if (reply.kind === "failed") fail(hand, reply.reason);
    if (reply.kind !== "shapes") return;
    for (const maps of reply.maps) store.put(maps, reply.id);
    const drop = reply.maps.map(({ surface }) => surface.mapsKey).filter((key) => ![undefined, reply.id].includes(store.painterOf(key)));
    if (drop.length > 0) worker.postMessage({ drop } satisfies DropRequest, []);
    current.resolve(finish({ ...reply, name: current.wish.object }));
    end(hand);
  };
  const hands = Array.from({ length: Math.max(Math.round(workers), 1) }, (): Hand<Built> => ({ worker: new Worker(new URL("./kit/start-worker.ts", import.meta.url), { type: "module" }), current: null, waits: false }));
  for (const hand of hands) {
    hand.worker.addEventListener("message", ({ data }: MessageEvent<Reply>) => hear(hand, data));
    hand.worker.addEventListener("error", ({ message }) => fail(hand, message || "the worker did not start"));
  }

  return {
    build: (wish) => new Promise((resolve, reject) => {
      const order = { wish, resolve, reject };
      const place = wish.urgent ? orders.findIndex((one) => !one.wish.urgent) : -1;
      orders.splice(place < 0 ? orders.length : place, 0, order);
      // The others that the game asks for in the same moment come into the list first.
      queueMicrotask(next);
    }),
    close: () => {
      for (const worker of [...hands.map((hand) => hand.worker), ...painters]) worker.terminate();
      close();
    },
  };
}
