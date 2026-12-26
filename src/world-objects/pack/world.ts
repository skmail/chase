/**
 * The same as ../world.ts with much less memory: a texture has one byte for each point (one and a half with hair), and a corner has 16 bytes. The generators are the same.
 *
 *   const adapter = await navigator.gpu.requestAdapter();
 *   const device = await adapter.requestDevice({ requiredFeatures: ["texture-compression-bc"] });
 *   const world = createPackedWorld(device, { workers: 4 });
 *   const painter = createPackedPainter(device, { format, sampleCount: 4 });      // from draw.ts
 *   const oak = await world.build({ object: "oak-tree", seed: 4 });
 *   painter.draw(pass, oak, instances);                                           // createInstances and createAnimator are those of ../draw.ts
 *
 * It needs the feature "texture-compression-bc", which computers have and most phones do not: ask `canPack(adapter)`, and take `createWorld` without it.
 * For the pipeline of a game: `READER` in reader.ts has the functions that read a corner and a point, for `packedLayout` and `packedGroups` in draw.ts.
 */
import { buffersOf } from "../kit/buffers.ts";
import type { RawObject, RawPart } from "../kit/raw.ts";
import type { Heights } from "../kit/texture.ts";
import type { SentMaps } from "../kit/worker.ts";
import { surfaceNumbers } from "../draw.ts";
import { openWorld, Store, type Shapes, type World, type WorldOptions } from "../orders.ts";
import { fromWorker, isSheeted, paintBlocks } from "../paint/card.ts";
import { bufferOf, Pace, pointsInto, type Steps } from "../pace.ts";
import type { BuiltObject, Lists } from "../world.ts";
import type { Blocks, PackedMaps } from "./pictures.ts";
import type { PackedDrawable, PackedPart, PackedPicture } from "./draw.ts";
import type { PackedMesh } from "./meshes.ts";
import type { Job, Packed, PackedShapes } from "./packer.ts";

export interface PackedObject extends PackedDrawable, Pick<BuiltObject, "skeleton" | "matrices" | "min" | "max" | "triangles" | "notes" | "sharp" | "destroy"> {
  /** `surface` is the name of the texture of a part. `lists` is the mesh before it is packed, for collision. */
  parts: (PackedPart & { lists: Lists; surface: string })[];
}

/** The points along a side of a pattern. */
const PATTERN = 512;

const NEEDS = "texture-compression-bc";
export const canPack = ({ features }: GPUAdapter | GPUDevice): boolean => features.has(NEEDS);

interface Packers {
  maps(job: { color: ImageBitmap; heights: Heights; hasHoles: boolean }): Promise<PackedMaps>;
  shapes(raw: RawObject): Promise<PackedShapes>;
  close(): void;
}

/** So many workers pack. Each picture and each object goes to the one that has least to do. */
const PACKERS = 3;
function openPackers(): Packers {
  const waiting = new Map<number, { resolve: (answer: Packed) => void; reject: (reason: Error) => void }>();
  const hands = Array.from({ length: PACKERS }, () => ({ worker: new Worker(new URL("./start-packer.ts", import.meta.url), { type: "module" }), tickets: new Set<number>() }));
  let count = 0;
  for (const { worker, tickets } of hands) {
    worker.addEventListener("message", ({ data }: MessageEvent<Packed>) => {
      tickets.delete(data.ticket);
      const asker = waiting.get(data.ticket)!;
      waiting.delete(data.ticket);
      if ("reason" in data) asker.reject(new Error(`A packer failed: ${data.reason}`));
      else asker.resolve(data);
    });
    worker.addEventListener("error", ({ message }) => {
      for (const ticket of tickets) waiting.get(ticket)!.reject(new Error(`A packer failed: ${message || "it did not start"}`));
    });
  }
  const ask = async (job: Omit<Job, "ticket">, transfer: Transferable[]): Promise<Packed> => {
    const ticket = ++count;
    const { worker, tickets } = hands.reduce((least, one) => (one.tickets.size < least.tickets.size ? one : least));
    tickets.add(ticket);
    return await new Promise((resolve, reject) => {
      waiting.set(ticket, { resolve, reject });
      worker.postMessage({ ...job, ticket }, transfer);
    });
  };
  return {
    maps: async (job) => ((await ask(job, [job.color, job.heights.values.buffer])) as Extract<Packed, { maps: PackedMaps }>).maps,
    shapes: async (raw) => ((await ask({ raw }, buffersOf(raw))) as Extract<Packed, { shapes: PackedShapes }>).shapes,
    close: () => hands.forEach(({ worker }) => worker.terminate()),
  };
}

/** Bytes in a row of blocks. */
const perRow = (size: number, block: number) => (Math.max(size, 4) / 4) * block;
function* toTexture(device: GPUDevice, { size, levels }: Blocks, format: GPUTextureFormat): Steps<GPUTexture> {
  const texture = device.createTexture({ size: [size, size], format, mipLevelCount: levels.length, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC });
  for (const [mipLevel, data] of levels.entries()) {
    const side = Math.max(size >> mipLevel, 4);
    yield* pointsInto(device, { texture, mipLevel }, data, { perRow: perRow(side, format.startsWith("bc4") ? 8 : 16), size: side, high: 4 });
  }
  return texture;
}

function* toPicture(device: GPUDevice, { first, second, palette, cover, isDirect, steep, strengths }: PackedMaps): Steps<PackedPicture> {
  const colors = device.createTexture({ size: [palette.length / 4, 1], format: "rgba8unorm-srgb", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC });
  device.queue.writeTexture({ texture: colors }, palette, {}, [palette.length / 4, 1]);
  return {
    first: yield* toTexture(device, first, isDirect ? "bc4-r-unorm" : "bc5-rg-unorm"), second: yield* toTexture(device, second, isDirect ? "bc7-rgba-unorm-srgb" : "bc7-rgba-unorm"),
    palette: colors, cover: cover && (yield* toTexture(device, cover, "bc4-r-unorm")), how: yield* bufferOf(device, new Float32Array([steep, isDirect ? 1 : 0, 0, 0, ...Array.from({ length: 16 }, (_, i) => strengths[i] ?? strengths.at(-1)!)]), GPUBufferUsage.UNIFORM),
  };
}

/** A picture that is packed at the moment, or again for its sharp form. */
interface Holder {
  now: PackedPicture | null;
  /** The small one is there. */
  begun: Promise<void>;
  isSharp: boolean;
  isGone: boolean;
}
/** A frame that is on its way can still read them. */
function freeLater(device: GPUDevice, { first, second, palette, cover, how }: PackedPicture): void {
  void device.queue.onSubmittedWorkDone().then(() => [first, second, palette, cover, how].forEach((one) => one?.destroy()));
}

function storeOf(device: GPUDevice, packers: Packers, pace: Pace): Store<Holder> {
  /** Packed by a worker, or painted and packed on the card of the game when `paint` says so. */
  const picturesFor = async (maps: SentMaps["maps"], hasHoles: boolean): Promise<{ steps: Steps<PackedPicture>; drop?: () => void }> => {
    const painting = isSheeted(maps) ? await paintBlocks(device, maps) : null;
    if (painting && maps.sheets) {
      maps.sheets.plain.close();
      return painting;
    }
    const { color, heights } = isSheeted(maps) ? await fromWorker(maps) : maps;
    return { steps: toPicture(device, await packers.maps({ color, heights: heights!, hasHoles })) };
  };
  return new Store<Holder>({
    fill({ surface: { strands }, maps, final }, known) {
      const picture = known ?? { now: null, begun: Promise.resolve(), isSharp: false, isGone: false };
      const ready = picturesFor(maps, strands !== false).then(({ steps, drop }) => pace.run((function* () {
        // The sharp one can be ready before the small one.
        const isLate = () => picture.isGone || (picture.isSharp && !final);
        if (isLate()) return drop?.();
        const made = yield* steps;
        const old = isLate() ? made : picture.now;
        if (old !== made) [picture.now, picture.isSharp] = [made, final];
        if (old) freeLater(device, old);
      })(), known !== null));
      if (!known) picture.begun = ready;
      return { picture, ready };
    },
    free(picture) {
      picture.isGone = true;
      if (picture.now) freeLater(device, picture.now);
    },
  });
}

/** The index buffer needs whole steps of four bytes, and three numbers of two bytes end in between. */
function* toIndices(device: GPUDevice, indices: NonNullable<PackedMesh["indices"]>): Steps<PackedPart["indices"]> {
  const isShort = indices instanceof Uint16Array;
  const whole = isShort && indices.length % 2 === 1 ? Uint16Array.from([...indices, 0]) : indices;
  return { buffer: yield* bufferOf(device, whole, GPUBufferUsage.INDEX), format: isShort ? "uint16" : "uint32" };
}

async function toObject(device: GPUDevice, store: Store<Holder>, packers: Packers, pace: Pace, { name, objects, notes }: Shapes): Promise<PackedObject> {
  const { STORAGE, UNIFORM } = GPUBufferUsage;
  const sent = objects[0]!.raw!;
  const keys = sent.parts.map(({ mapsKey }) => mapsKey);
  // Before anything else, because the store forgets a texture that nobody uses.
  const taken = keys.map((key) => store.take(key));
  const release = () => keys.forEach((key) => store.release(key));
  let packed: PackedShapes;
  try {
    [packed] = await Promise.all([packers.shapes(sent), ...taken.map(({ picture }) => picture.begun)]);
  } catch (error) {
    release();
    throw error;
  }
  const { raw: { parts: raw, min, max, rig }, meshes, patterns, bones: turns } = packed;
  const makePart = function* ({ mapsKey, vertices, indices, holds, spots, pattern: _pattern, tints: _tints, ...info }: RawPart, i: number): Steps<PackedObject["parts"][number]> {
    const mesh = meshes[i]!;
    const pattern = patterns[i] ? yield* toTexture(device, { size: PATTERN, levels: [patterns[i]] }, "bc7-rgba-unorm") : null;
    const kind = mesh.records ? (mesh.isWide ? 2 : 1) : 0;
    const list = (data: Uint32Array<ArrayBuffer>) => bufferOf(device, data.length > 0 ? data : new Uint32Array(4), STORAGE);
    return {
      info: { ...info, vertices: mesh.corners.length / 4, indices: indices.length },
      part: yield* bufferOf(device, new Float32Array([...surfaceNumbers(info), ...mesh.box, 0, 0, kind, info.strands ? 1 : 0, mesh.holds ? 1 : 0, 0]), UNIFORM),
      corners: yield* list(mesh.corners), tints: yield* list(mesh.tints), records: mesh.records && (yield* list(mesh.records)), holds: mesh.holds && (yield* list(mesh.holds)), pattern,
      indices: mesh.indices && mesh.indices.length > 0 ? yield* toIndices(device, mesh.indices) : null,
      picture: taken[i]!.picture as { now: PackedPicture }, group: null, surface: mapsKey, lists: { vertices, indices, holds, spots },
    };
  };
  const parts: PackedObject["parts"] = [];
  let bones: GPUBuffer | null = null;
  await pace.run((function* () {
    for (const [i, part] of raw.entries()) parts.push(yield* makePart(part, i));
    if (turns) bones = yield* bufferOf(device, turns, STORAGE);
  })());
  let isThere = true;
  return {
    name, notes, min, max, parts, bones, matrices: rig?.matrices ?? null, boneCount: rig?.boneCount ?? 0, skeleton: rig?.skeleton ?? [], moves: rig?.moves ?? {}, sharp: Promise.all(taken.map(({ sharp }) => sharp)).then(() => undefined),
    triangles: parts.reduce((sum, { info }) => sum + info.indices / 3, 0),
    destroy() {
      if (!isThere) return;
      isThere = false;
      bones?.destroy();
      for (const { part, corners, tints, records, holds, indices, pattern } of parts) for (const thing of [part, corners, tints, records, holds, indices?.buffer, pattern]) thing?.destroy();
      release();
    },
  };
}

export function createPackedWorld(device: GPUDevice, options: WorldOptions = {}): World<PackedObject> {
  if (!canPack(device)) throw new Error(`The device needs the feature "${NEEDS}". Ask for it in requiredFeatures, or take createWorld`);
  const packers = openPackers();
  const pace = new Pace(options.budget);
  const store = storeOf(device, packers, pace);
  return openWorld({ store, fine: true, finish: (shapes) => toObject(device, store, packers, pace, shapes), close: () => packers.close() }, options);
}
