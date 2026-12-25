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
import { emptyPicture, fillPicture, surfaceNumbers, toBuffer, type Drawable, type ObjectPart, type Skeleton } from "./draw.ts";
import { openWorld, Store, type Shapes, type Wish, type World as AnyWorld, type WorldOptions } from "./orders.ts";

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
}

const storeOf = (device: GPUDevice): Store<Pictures> => new Store<Pictures>({
  fill({ surface: { mapsKey }, maps: { color, normal } }, known) {
    // The key begins with the size that the picture has in the end.
    const size = parseInt(mapsKey, 10);
    const picture = known ?? { color: emptyPicture(device, size, "rgba8unorm-srgb"), normal: emptyPicture(device, normal ? size : 1, "rgba8unorm") };
    fillPicture(device, picture.color, color);
    if (normal) fillPicture(device, picture.normal, normal);
    else device.queue.writeTexture({ texture: picture.normal }, new Uint8Array([128, 128, 255, 255]), {}, [1, 1]);
    for (const one of [color, normal]) one?.close();
    return { picture };
  },
  free({ color, normal }) {
    color.destroy();
    normal.destroy();
  },
});

function toObject(device: GPUDevice, store: Store<Pictures>, { name, objects, notes }: Shapes): BuiltObject {
  const { VERTEX, INDEX, UNIFORM, STORAGE } = GPUBufferUsage;
  const { parts: sent, min, max, rig } = objects[0]!.raw!;
  const waits: Promise<void>[] = [];
  const parts = sent.map(({ mapsKey, vertices, indices, holds, spots, pattern, tints: _tints, ...info }) => {
    const { picture: { color, normal }, sharp } = store.take(mapsKey);
    waits.push(sharp);
    const patches = pattern && device.createTexture({ size: [512, 512], format: "rgba8unorm", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST });
    if (patches) device.queue.writeTexture({ texture: patches }, pattern, { bytesPerRow: 2048 }, [512, 512]);
    const about = { ...info, vertices: vertices.length / 36, indices: indices.length };
    return {
      info: about,
      vertices: toBuffer(device, vertices, VERTEX), indices: toBuffer(device, indices, INDEX),
      holds: holds && toBuffer(device, holds, VERTEX), spots: spots && toBuffer(device, spots, VERTEX),
      surface: toBuffer(device, new Float32Array(surfaceNumbers(about)), UNIFORM),
      color, normal, pattern: patches, group: null, picture: mapsKey, lists: { vertices, indices, holds, spots },
    };
  });
  const bones = rig ? toBuffer(device, rig.matrices, STORAGE) : null;
  let isThere = true;
  return {
    name, notes, min, max, parts, bones, matrices: rig?.matrices ?? null, boneCount: rig?.boneCount ?? 0, skeleton: rig?.skeleton ?? [], moves: rig?.moves ?? {}, sharp: Promise.all(waits).then(() => undefined),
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
  const store = storeOf(device);
  return openWorld({ store, fine: false, finish: (shapes) => toObject(device, store, shapes), close: () => undefined }, options);
}
