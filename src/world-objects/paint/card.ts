/** Paints a texture on the graphics card of the game, from the sheets of a worker (kit/sheets.ts) to the finished picture. It never leaves the card. */
import type { Maps } from "../kit/texture.ts";
import { shrink } from "../draw.ts";
import { bufferOf, pointsInto, type Steps } from "../pace.ts";
import type { PackedPicture } from "../pack/draw.ts";
import { CODE, STEPS, type Step, sumsFor } from "./code.ts";

type Sheeted = Pick<Maps<ImageBitmap>, "color"> & { sheets: NonNullable<Maps["sheets"]> };
/** The points of one dispatch. The card of a game must be free again soon. */
const POINTS = 1 << 17;
/** Milliseconds for a million points on a usual card. A drawing takes the most. */
const COST = { draw: 10, step: 4 };
/** Each dispatch has its own numbers in one buffer, that far from each other. */
const APART = 256;
/** A row of blocks that is copied must have whole steps of 256 bytes. */
const ROW = 32;

interface Kit {
  layout: GPUBindGroupLayout;
  steps: Map<Step, GPUComputePipeline>;
  drawings: Map<string, Promise<GPUComputePipeline>>;
}
const kits = new WeakMap<GPUDevice, Promise<Kit>>();
async function openKit(device: GPUDevice): Promise<Kit> {
  const { COMPUTE: visibility } = GPUShaderStage;
  const layout = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility, buffer: { type: "uniform", hasDynamicOffset: true } },
    ...[1, 2, 3, 4, 5, 6, 7].map((binding): GPUBindGroupLayoutEntry => ({ binding, visibility, buffer: { type: "storage" } })),
    { binding: 8, visibility, texture: { sampleType: "unfilterable-float" } },
  ] });
  const module = device.createShaderModule({ code: CODE });
  const whole = device.createPipelineLayout({ bindGroupLayouts: [layout] });
  const steps = await Promise.all(STEPS.map(async (entryPoint) => [entryPoint, await device.createComputePipelineAsync({ layout: whole, compute: { module, entryPoint } })] as const));
  return { layout, steps: new Map(steps), drawings: new Map() };
}
const kitOf = (device: GPUDevice): Promise<Kit> => kits.get(device) ?? kits.set(device, openKit(device)).get(device)!;

function drawingFor(device: GPUDevice, { drawings }: Kit, { mark, code }: Sheeted["sheets"]): Promise<GPUComputePipeline> {
  const known = drawings.get(mark) ?? device.createComputePipelineAsync({ layout: "auto", compute: { module: device.createShaderModule({ code }), entryPoint: "main" } });
  drawings.set(mark, known);
  return known;
}

interface Dispatch {
  step: Step;
  groups: [number, number];
  numbers: number[];
  cost: number;
}
interface Copy {
  side: number;
  /** Where it begins in the smaller copies, and its blocks of colour and of height. */
  at: number;
  colorOut: number;
  heightOut: number;
  /** Blocks from one row to the next one. */
  stride: number;
}
function copiesOf(size: number): { copies: Copy[]; points: number; words: number } {
  const copies: Copy[] = [];
  let [points, words] = [0, 0];
  for (let side = size; side >= 1; side /= 2) {
    const wide = Math.max(side / 4, 1);
    const stride = Math.ceil(wide / ROW) * ROW;
    copies.push({ side, at: points, colorOut: words, heightOut: words + stride * wide * 4, stride });
    if (side < size) points += side * side;
    words += stride * wide * 6;
  }
  return { copies, points: Math.max(points, 1), words };
}

/** Every dispatch after the drawing, in its order. */
function planOf({ size, softens, steep, gaps, reach }: Sheeted["sheets"], copies: readonly Copy[] | null): Dispatch[] {
  const all: Dispatch[] = [];
  const around = [5, 18].flatMap((units) => { const r = Math.max(1, Math.round(((units * reach) / 1024) * size)); return [r, Math.max(1, Math.round(r * 0.7))]; });
  const add = (step: Step, first: number, groups: [number, number], points: number, level = 0) => {
    const { at = 0, colorOut = 0, heightOut = 0, stride = 0 } = copies?.[level] ?? {};
    all.push({ step, groups, cost: (points / 1e6) * COST.step, numbers: [size, first, level, level === (copies?.length ?? 0) - 1 ? 1 : 0, copies?.[level - 1]?.at ?? 0, at, colorOut, heightOut, stride, softens ? 1 : 0, steep, gaps, ...around] });
  };
  /** Over a whole picture in strips. A group has 8 rows. */
  const over = (step: Step, wide: number, high: number, level = 0, each = 1) => {
    const rows = Math.max(Math.floor(POINTS / each / wide / 8) * 8, 8);
    for (let first = 0; first < high; first += rows) add(step, first, [Math.ceil(wide / 8), Math.ceil(Math.min(rows, high - first) / 8)], wide * Math.min(rows, high - first) * each, level);
  };
  if (softens) {
    const rows = Math.max(Math.floor(POINTS / size), 1);
    for (let first = 0; first < size; first += rows) add("sumRows", first, [1, Math.min(rows, size - first)], size * rows);
    add("sumFields", 0, [1, 1], size * 8);
    add("toneRows", 0, [Math.ceil(size / 256), 1], (size * size) / 16);
    add("toneAll", 0, [1, 1], size);
  }
  over("lay", size, size);
  if (gaps > 0) over("darken", size, size);
  if (!copies) over("flat", size, size);
  else copies.forEach(({ side }, level) => {
    if (level > 0) {
      over("halve", side, side, level);
      add("slopeRows", 0, [Math.ceil(side / 64), 1], side * side, level);
      add("slopeAll", 0, [1, 1], side, level);
    }
    over("blocks", Math.max(side / 4, 1), Math.max(side / 4, 1), level, 16);
  });
  return all;
}
function numbersFor(plan: readonly Dispatch[]): ArrayBuffer {
  const all = new ArrayBuffer(plan.length * APART);
  plan.forEach(({ numbers }, i) => {
    new Uint32Array(all, i * APART, 16).set(numbers);
    new Float32Array(all, i * APART + 40, 2).set(numbers.slice(10, 12));
  });
  return all;
}

/** Everything that a painting needs for a while, and what stays of it. */
function roomFor(device: GPUDevice, { sheets: { size, numbers }, color }: Sheeted, isPacked: boolean) {
  const { STORAGE, COPY_DST, COPY_SRC, UNIFORM } = GPUBufferUsage;
  const buffer = (bytes: number, usage: number = STORAGE) => device.createBuffer({ size: bytes, usage });
  const { copies, points, words } = copiesOf(size);
  const area = size * size * 4;
  const how = buffer(80, STORAGE | UNIFORM | COPY_DST | COPY_SRC);
  const texture = (format: GPUTextureFormat, usage: number, mipLevelCount = 1) => device.createTexture({ size: [size, size], format, mipLevelCount, usage: usage | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const strip = Math.max(Math.floor(POINTS / size), 1);
  return {
    copies: isPacked ? copies : null, strip, how,
    strokes: texture("rgba8unorm", 0), color,
    given: buffer(numbers.byteLength, STORAGE | COPY_DST), work: buffer(Math.ceil(size / strip) * APART, UNIFORM | COPY_DST), picture: buffer(size * strip * 8, STORAGE | COPY_SRC),
    colors: buffer(area, STORAGE | COPY_DST), heights: buffer(area, STORAGE | COPY_DST), sums: buffer(sumsFor(size) * 16),
    chain: buffer(isPacked ? points * 16 : 16), made: buffer(isPacked ? words * 4 : area * 2, STORAGE | COPY_SRC),
    first: isPacked ? texture("bc4-r-unorm", GPUTextureUsage.COPY_SRC, copies.length) : null, second: isPacked ? texture("bc7-rgba-unorm-srgb", GPUTextureUsage.COPY_SRC, copies.length) : null,
  };
}
type Room = ReturnType<typeof roomFor>;
/** Null when the card has no room for it. */
async function tryRoom(device: GPUDevice, sheeted: Sheeted, isPacked: boolean): Promise<Room | null> {
  const { size } = sheeted.sheets;
  if (size * size * 8 > Math.min(device.limits.maxStorageBufferBindingSize, device.limits.maxBufferSize)) return null;
  device.pushErrorScope("validation");
  device.pushErrorScope("out-of-memory");
  const room = roomFor(device, sheeted, isPacked);
  const wrong = await Promise.all([device.popErrorScope(), device.popErrorScope()]);
  if (wrong.every((one) => one === null)) return room;
  leaveAll(room);
  return null;
}
/** Also what would have stayed. */
function leaveAll(room: Room): void {
  leave(room);
  for (const one of [room.how, room.first, room.second]) one?.destroy();
}
/** Work that is sent already still ends with them. */
function leave({ strokes, given, work, picture, colors, heights, sums, chain, made, color }: Room): void {
  color.close();
  for (const one of [strokes, given, work, picture, colors, heights, sums, chain, made]) one.destroy();
}

/** The drawing itself, strip by strip. */
function* draw(device: GPUDevice, pipeline: GPUComputePipeline, { sheets: { size, seed, numbers } }: Sheeted, { strip, given, work, picture, colors, heights }: Room): Steps {
  device.queue.writeBuffer(given, 0, numbers);
  for (let first = 0, i = 0; first < size; first += strip, i++) {
    const [rows, offset] = [Math.min(strip, size - first), i * APART];
    device.queue.writeBuffer(work, offset, new Uint32Array([size, first, rows, seed]));
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ buffer: work, offset, size: 16 }, { buffer: given }, { buffer: picture }].map((resource, binding) => ({ binding, resource })) }));
    pass.dispatchWorkgroups(Math.ceil(size / 8), Math.ceil(rows / 8));
    pass.end();
    const bytes = size * rows * 4;
    encoder.copyBufferToBuffer(picture, 0, colors, size * first * 4, bytes);
    encoder.copyBufferToBuffer(picture, bytes, heights, size * first * 4, bytes);
    device.queue.submit([encoder.finish()]);
    yield ((size * rows) / 1e6) * COST.draw;
  }
}

function* finish(device: GPUDevice, { layout, steps }: Kit, { sheets }: Sheeted, room: Room): Steps {
  const plan = planOf(sheets, room.copies);
  const relief = yield* bufferOf(device, sheets.relief, GPUBufferUsage.STORAGE);
  const { size } = sheets;
  yield* pointsInto(device, { texture: room.strokes }, new Uint8Array(sheets.strokes.buffer), { perRow: size * 4, size });
  const numbers = yield* bufferOf(device, new Uint8Array(numbersFor(plan)), GPUBufferUsage.UNIFORM);
  const { colors, heights, sums, chain, made, how, strokes } = room;
  const group = device.createBindGroup({ layout, entries: [{ buffer: numbers, size: 64 }, ...[colors, heights, relief, sums, chain, made, how].map((buffer) => ({ buffer })), strokes.createView()].map((resource, binding) => ({ binding, resource })) });
  try {
    for (const [i, { step, groups, cost }] of plan.entries()) {
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(steps.get(step)!);
      pass.setBindGroup(0, group, [i * APART]);
      pass.dispatchWorkgroups(...groups);
      pass.end();
      device.queue.submit([encoder.finish()]);
      yield cost;
    }
  } finally {
    for (const one of [relief, numbers]) one.destroy();
  }
}

/** A painting that is ready to begin. Its steps go into the pace of the game. */
export interface Painting<Made> {
  steps: Steps<Made>;
  /** For one that nobody wants any more. */
  drop(): void;
}
/** The end of the last painting on each card. */
const turns = new WeakMap<GPUDevice, Promise<void>>();

/** One painting needs much memory for a while, so the next one takes its own only after that. Gives what ends the turn. */
async function turnOn(device: GPUDevice): Promise<() => void> {
  const before = turns.get(device);
  const { promise, resolve } = Promise.withResolvers<void>();
  turns.set(device, promise);
  await before;
  return resolve;
}

async function begin<Made>(device: GPUDevice, sheeted: Sheeted, isPacked: boolean, end: (room: Room) => Made): Promise<Painting<Made> | null> {
  const endTurn = await turnOn(device);
  try {
    const kit = await kitOf(device);
    const drawing = await drawingFor(device, kit, sheeted.sheets);
    const room = await tryRoom(device, sheeted, isPacked);
    if (!room) {
      endTurn();
      return null;
    }
    let isOver = false;
    const drop = () => {
      if (!isOver) leaveAll(room);
      isOver = true;
      endTurn();
    };
    return {
      drop,
      steps: (function* () {
        try {
          yield* draw(device, drawing, sheeted, room);
          yield* finish(device, kit, sheeted, room);
          const made = end(room);
          leave(room);
          isOver = true;
          return made;
        } finally {
          // Also after an error, or the next painting would wait for ever.
          drop();
        }
      })(),
    };
  } catch {
    // The card does not take the shader, or it went away.
    endTurn();
    return null;
  }
}

/** Into the two textures of a surface, which are there already. */
export const paintFlat = (device: GPUDevice, sheeted: Sheeted, into: { color: GPUTexture; normal: GPUTexture }): Promise<Painting<void> | null> =>
  begin(device, sheeted, false, ({ made, how }) => {
    const { size } = sheeted.sheets;
    const encoder = device.createCommandEncoder();
    for (const [i, texture] of [into.color, into.normal].entries()) {
      encoder.copyBufferToTexture({ buffer: made, offset: i * size * size * 4, bytesPerRow: size * 4 }, { texture }, [size, size]);
      shrink(device, encoder, texture);
    }
    device.queue.submit([encoder.finish()]);
    how.destroy();
  });

/** Into blocks with the real colours, see `isDirect` in pack/pictures.ts. A palette would need a look at the whole picture first. */
export const paintBlocks = (device: GPUDevice, sheeted: Sheeted): Promise<Painting<PackedPicture> | null> =>
  begin(device, sheeted, true, ({ made, how, copies, first, second }) => {
    device.queue.writeBuffer(how, 0, new Float32Array([sheeted.sheets.steep, 1, 0, 0, 1]));
    const encoder = device.createCommandEncoder();
    for (const [mipLevel, { side, colorOut, heightOut, stride }] of copies!.entries()) {
      const wide = Math.max(side, 4);
      encoder.copyBufferToTexture({ buffer: made, offset: colorOut * 4, bytesPerRow: stride * 16 }, { texture: second!, mipLevel }, [wide, wide]);
      encoder.copyBufferToTexture({ buffer: made, offset: heightOut * 4, bytesPerRow: stride * 8 }, { texture: first!, mipLevel }, [wide, wide]);
    }
    device.queue.submit([encoder.finish()]);
    const palette = device.createTexture({ size: [1, 1], format: "rgba8unorm-srgb", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC });
    return { first: first!, second: second!, palette, cover: null, how };
  });

/** The same texture from the processor, for a card that could not paint it. */
export function fromWorker({ color, sheets: { plain } }: Sheeted): Promise<Maps<ImageBitmap>> {
  color.close();
  return new Promise((resolve, reject) => {
    plain.addEventListener("message", ({ data }: MessageEvent<{ maps: Maps<ImageBitmap> } | { reason: string }>) => {
      plain.close();
      if ("maps" in data) resolve(data.maps);
      else reject(new Error(`A painter failed: ${data.reason}`));
    }, { once: true });
    plain.start();
    plain.postMessage(null, []);
  });
}
export const isSheeted = (maps: Maps<ImageBitmap>): maps is Maps<ImageBitmap> & Sheeted => maps.sheets !== undefined;
