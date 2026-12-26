/**
 * Builds objects from their generators and draws them, with plain WebGPU. No library is needed.
 *
 *   const world = createWorld(device);
 *   const oak = await world.build({ object: "oak-tree", settings: { height: 9 }, seed: 4 });
 *   const painter = createPainter(device, { format, depthFormat: "depth24plus", sampleCount: 4 });
 *   painter.look({ viewProjection, eye: [4, 2, 6], seconds }); // seconds since the start: water flows
 *   // in a render pass, once for all copies of an object:
 *   painter.draw(pass, oak, instances);
 *
 * A game that builds many objects at its start says `createWorld(device, { workers: 4 })`, and `urgent: true` in a wish puts it before the others.
 * With `painting: 1` one of the workers makes textures sharp while the others still build, the urgent objects first. What goes to the
 * graphics card takes at most `budget` milliseconds of each frame, 2 without a number. Behind a loading screen `budget: Infinity` is faster.
 *
 * With `paint: "here"` the card of the game paints the large textures itself, a part in each frame, and they never leave it.
 * Take it for the packed world or behind a loading screen with `budget: Infinity`. This world with a small budget is sharp sooner without it.
 *
 * The generators run in a worker, so the game never stops. Another seed or setting is another object: build it, draw it, and
 * call `destroy()` on the old one. Objects share their textures by themselves.
 *
 * An object with movements (`object.moves` has their names), such as an animal, or a chest that was built with `moves: true`:
 *   const herd = createAnimator(device, object, 20);
 *   herd.play(0, "Walk");              // copy 0 walks, with a soft change from what it did before
 *   herd.update(seconds);              // in each frame, with the time since the start
 *   painter.draw(pass, object, instances, herd);
 *
 * `instances` is a GPUBuffer with one 4 x 4 matrix (column by column) for each copy, see `createInstances`.
 * Metres, y up, counter-clockwise faces, depth from 0 to 1.
 */
import type { RawPart } from "./kit/raw.ts";
import type { SentMaps } from "./kit/worker.ts";
import { emptyPicture, fillPicture, surfaceNumbers, type Drawable, type ObjectPart, type Skeleton } from "./draw.ts";
import { openWorld, Store, type Shapes, type Wish, type World as AnyWorld, type WorldOptions } from "./orders.ts";
import { fromWorker, isSheeted, paintFlat } from "./paint/card.ts";
import { bufferOf, Pace, pointsInto, type Steps } from "./pace.ts";

export type { Wish, WorldOptions };
export type World = AnyWorld<BuiltObject>;
/**
 * The same as in the buffers, for collision and for a pipeline of the game. Each vertex has 36 bytes: position (3 floats), normal
 * (3 floats), place in the texture (2 floats), and half of its tint (4 bytes, so 128 is white).
 */
export type Lists = Pick<RawPart, "vertices" | "indices" | "holds" | "spots">;
export interface BuiltObject extends Drawable, Skeleton {
  /** `picture` is the name of the two textures of a part. Parts with the same name share them. */
  parts: (ObjectPart & { lists: Lists; picture: string })[];
  /** With movements: for each frame of each one and each bone, the three rows of its matrix. The same as in `bones`. */
  matrices: Float32Array | null;
  min: number[];
  max: number[];
  triangles: number;
  /** What found no room, for example. */
  notes: string[];
  /** Its textures are small ones at first, and become sharp in place. */
  sharp: Promise<void>;
  destroy(): void;
}
interface Pictures {
  color: GPUTexture;
  normal: GPUTexture;
  isGone: boolean;
}

/** Both textures of a surface, as long as somebody wants them. */
function* fillBoth(device: GPUDevice, picture: Pictures, { color, normal }: SentMaps["maps"]): Steps {
  try {
    for (const [texture, source] of [[picture.color, color], [picture.normal, normal]] as const) {
      if (!source) continue;
      const steps = fillPicture(device, texture, source);
      while (!picture.isGone && !steps.next().done) yield;
      steps.return();
    }
    if (!normal && !picture.isGone) device.queue.writeTexture({ texture: picture.normal }, new Uint8Array([128, 128, 255, 255]), {}, [1, 1]);
  } finally {
    for (const one of [color, normal]) one?.close();
  }
}

/** Paints it on the card of the game, or fills in what the processor painted when the card cannot do it. */
async function fillAny(device: GPUDevice, pace: Pace, { picture, maps, isLate }: { picture: Pictures; maps: SentMaps["maps"]; isLate: boolean }): Promise<void> {
  if (!isSheeted(maps)) return pace.run(fillBoth(device, picture, maps), isLate);
  const painting = await paintFlat(device, maps, picture);
  if (!painting) return pace.run(fillBoth(device, picture, await fromWorker(maps)), isLate);
  maps.sheets.plain.close();
  return pace.run((function* () {
    while (!picture.isGone) {
      const step = painting.steps.next();
      if (step.done) return;
      yield step.value;
    }
    painting.steps.return();
    painting.drop();
  })(), isLate);
}

const storeOf = (device: GPUDevice, pace: Pace): Store<Pictures> => new Store<Pictures>({
  fill({ surface: { mapsKey }, maps }, known) {
    // The key begins with the size that the picture has in the end.
    const size = parseInt(mapsKey, 10);
    const picture = known ?? { color: emptyPicture(device, size, "rgba8unorm-srgb"), normal: emptyPicture(device, maps.normal || maps.sheets ? size : 1, "rgba8unorm"), isGone: false };
    return { picture, ready: fillAny(device, pace, { picture, maps, isLate: known !== null }) };
  },
  free(picture) {
    picture.isGone = true;
    picture.color.destroy();
    picture.normal.destroy();
  },
});

async function toObject(device: GPUDevice, store: Store<Pictures>, pace: Pace, { name, objects, notes }: Shapes): Promise<BuiltObject> {
  const { VERTEX, INDEX, UNIFORM, STORAGE } = GPUBufferUsage;
  const { parts: sent, min, max, rig } = objects[0]!.raw!;
  // Before anything else, because the store forgets a texture that nobody uses.
  const taken = sent.map(({ mapsKey }) => store.take(mapsKey));
  const makePart = function* ({ mapsKey, vertices, indices, holds, spots, pattern, tints: _tints, ...info }: RawPart, { color, normal }: Pictures): Steps<BuiltObject["parts"][number]> {
    const patches = pattern && device.createTexture({ size: [512, 512], format: "rgba8unorm", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST });
    if (pattern && patches) yield* pointsInto(device, { texture: patches }, pattern, { perRow: 2048, size: 512 });
    const about = { ...info, vertices: vertices.length / 36, indices: indices.length };
    return {
      info: about,
      vertices: yield* bufferOf(device, vertices, VERTEX), indices: yield* bufferOf(device, indices, INDEX),
      holds: holds && (yield* bufferOf(device, holds, VERTEX)), spots: spots && (yield* bufferOf(device, spots, VERTEX)),
      surface: yield* bufferOf(device, new Float32Array(surfaceNumbers(about)), UNIFORM),
      color, normal, pattern: patches, group: null, picture: mapsKey, lists: { vertices, indices, holds, spots },
    };
  };
  const parts: BuiltObject["parts"] = [];
  let bones: GPUBuffer | null = null;
  // Its small textures are in the line before it.
  await pace.run((function* () {
    for (const [i, part] of sent.entries()) parts.push(yield* makePart(part, taken[i]!.picture));
    if (rig) bones = yield* bufferOf(device, rig.matrices, STORAGE);
  })());
  let isThere = true;
  return {
    name, notes, min, max, parts, bones, matrices: rig?.matrices ?? null, boneCount: rig?.boneCount ?? 0, skeleton: rig?.skeleton ?? [], moves: rig?.moves ?? {}, sharp: Promise.all(taken.map(({ sharp }) => sharp)).then(() => undefined),
    triangles: parts.reduce((sum, { info }) => sum + info.indices / 3, 0),
    destroy() {
      if (!isThere) return;
      isThere = false;
      bones?.destroy();
      for (const { vertices, indices, surface, holds, spots, pattern } of parts) for (const thing of [vertices, indices, surface, holds, spots, pattern]) thing?.destroy();
      for (const { mapsKey } of sent) store.release(mapsKey);
    },
  };
}

/**
 * Builds objects in workers. They load a generator when somebody wants it for the first time. Ask for many at once: all shapes come
 * first, with small textures, and then the textures become sharp. With `density`, the points for each metre, small parts get small textures,
 * and `resolution` is the most that a texture may have.
 */
export function createWorld(device: GPUDevice, options: WorldOptions = {}): World {
  const pace = new Pace(options.budget);
  const store = storeOf(device, pace);
  return openWorld({ store, fine: false, finish: (shapes) => toObject(device, store, pace, shapes), close: () => undefined }, options);
}
