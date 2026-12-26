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
  /** So many of the workers make textures sharp while the others still build, those with urgent objects first. Without a number all shapes come before the first sharp texture. */
  painting?: number;
  /** The most milliseconds of each frame for copies to the graphics card, 2 without a number. `Infinity` copies everything at once, for a loading screen. */
  budget?: number;
  /**
   * The card of the game paints the large textures itself, and they never leave it: `paint: "here"`. It does a small part in each frame, within `budget`.
   * What it cannot paint comes from the workers, as without it.
   */
  paint?: "here" | "workers";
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
  /** Requests whose textures it still has to paint, and if one of them was urgent. */
  owes: Set<number>;
  isUrgent: boolean;
  /** It paints now, and builds nothing until that is done. */
  paints: boolean;
}

/** The next order for a free worker. Two copies of one object at the same time would paint the same textures twice, so another object goes first when there is one. */
function pick<Built>(orders: Order<Built>[], hands: readonly Hand<Built>[]): Order<Built> | undefined {
  const busy = new Set(hands.map(({ current }) => current?.wish.object));
  const first = orders.findIndex(({ wish }) => !busy.has(wish.object) && Boolean(wish.urgent) === Boolean(orders[0]!.wish.urgent));
  return orders.splice(Math.max(first, 0), 1)[0];
}

/** The workers of a world, and the painters that all of them share. */
function createCrew<Built>(workers: number) {
  const hands = Array.from({ length: Math.max(Math.round(workers), 1) }, (): Hand<Built> => ({ worker: new Worker(new URL("./kit/start-worker.ts", import.meta.url), { type: "module" }), current: null, waits: false, owes: new Set(), isUrgent: false, paints: false }));
  const painters: Worker[] = [];
  let count = 0;
  const newId = () => ++count;
  const paint = (hand: Hand<Built>) => {
    if (hands.length > 1 && painters.length === 0) {
      painters.push(...startPainters());
      for (const { worker } of hands) lendPainters(painters, worker);
    }
    if (hand.waits) hand.worker.postMessage({ id: newId(), have: [], kinds: [], more: false, variants: [] } satisfies Request, []);
    hand.waits = false;
  };
  return {
    hands, newId, paint,
    close: () => {
      for (const worker of [...hands.map((hand) => hand.worker), ...painters]) worker.terminate();
    },
  };
}

/** Says when a hand that painted early can build again, because all that it owed is painted or never will be. */
function isRested(hand: Pick<Hand<unknown>, "owes" | "isUrgent" | "paints">, id: number): boolean {
  if (!hand.owes.delete(id) || hand.owes.size > 0) return false;
  hand.isUrgent = false;
  const isFree = hand.paints;
  hand.paints = false;
  return isFree;
}

export function openWorld<Picture, Built>({ store, fine, finish, close }: Maker<Picture, Built>, { resolution = 1024, density, triangles, style = "realistic", theme = "none", workers = 1, painting = 0, paint: painter }: WorldOptions): World<Built> {
  const orders: Order<Built>[] = [];
  const crew = createCrew<Built>(workers);
  const { hands, paint } = crew;

  const give = (hand: Hand<Built>, order: Order<Built>) => {
    const { object, preset, settings = {}, seed = 1, places = {}, textures = {}, moves, triangles: most = triangles } = order.wish;
    const have = store.takeAll();
    const id = crew.newId();
    hand.current = { ...order, id, have };
    // Several workers paint only when none of them builds, because the shapes come first.
    hand.waits = hands.length > 1 || orders.length > 0;
    hand.paints = false;
    hand.owes.add(id);
    hand.isUrgent ||= Boolean(order.wish.urgent);
    const request: Request = {
      id, have, kinds: [], more: hand.waits,
      variants: [{ object, values: settings, options: { seed, style, theme, resolution, ...(density !== undefined && { density }) }, places, textures, ...(moves && { moves }), ...(most !== undefined && { triangles: most }), raw: { preset, fine, here: painter === "here" } }],
    };
    hand.worker.postMessage(request, []);
  };
  /** Some hands paint while others still have to build. Nobody does that while an urgent object waits. */
  const paintEarly = () => {
    const free = hands.filter(({ current, paints, owes }) => !current && !paints && owes.size > 0).sort((a, b) => Number(b.isUrgent) - Number(a.isUrgent));
    for (const hand of free.slice(0, Math.max(painting - hands.filter(({ paints }) => paints).length, 0))) {
      hand.paints = true;
      paint(hand);
    }
  };
  const next = () => {
    if (orders.length > 0 && !orders[0]!.wish.urgent) paintEarly();
    for (const hand of hands) {
      if (hand.current || (hand.paints && !orders[0]?.wish.urgent)) continue;
      const order = pick(orders, hands);
      if (order) give(hand, order);
    }
    if (orders.length > 0 || hands.some(({ current }) => current)) return;
    for (const hand of hands) paint(hand);
  };
  const end = (hand: Hand<Built>) => {
    for (const key of hand.current!.have) store.release(key);
    hand.current = null;
    next();
  };
  const fail = (hand: Hand<Built>, reason: string) => {
    if (!hand.current) return;
    hand.current.reject(new Error(`${hand.current.wish.object}: ${reason}`));
    hand.owes.delete(hand.current.id);
    end(hand);
  };
  const hearPainting = (hand: Hand<Built>, reply: Reply) => {
    // Without its objects nobody needs a texture any more.
    if (reply.kind === "maps" && store.has(reply.maps.surface.mapsKey)) store.put(reply.maps, reply.id);
    if ((reply.kind !== "failed" && reply.kind !== "done") || reply.id === hand.current?.id) return;
    if (reply.kind === "failed") store.giveUp(reply.id);
    if (isRested(hand, reply.id)) next();
  };
  const hear = (hand: Hand<Built>, reply: Reply) => {
    const { worker, current } = hand;
    hearPainting(hand, reply);
    if (!current || !("id" in reply) || reply.id !== current.id) return;
    if (reply.kind === "failed") fail(hand, reply.reason);
    if (reply.kind !== "shapes") return;
    for (const maps of reply.maps) store.put(maps, reply.id);
    const drop = reply.maps.map(({ surface }) => surface.mapsKey).filter((key) => ![undefined, reply.id].includes(store.painterOf(key)));
    if (drop.length > 0) worker.postMessage({ drop } satisfies DropRequest, []);
    current.resolve(finish({ ...reply, name: current.wish.object }));
    end(hand);
  };
  for (const hand of hands) {
    hand.worker.addEventListener("message", ({ data }: MessageEvent<Reply>) => hear(hand, data));
    hand.worker.addEventListener("error", ({ message }) => fail(hand, message || "the worker did not start"));
  }

  return {
    build: (wish) => new Promise((resolve, reject) => {
      const place = wish.urgent ? orders.findIndex((one) => !one.wish.urgent) : -1;
      orders.splice(place < 0 ? orders.length : place, 0, { wish, resolve, reject });
      // The others that the game asks for in the same moment come into the list first.
      queueMicrotask(next);
    }),
    close: () => [crew.close, close].forEach((stop) => stop()),
  };
}
