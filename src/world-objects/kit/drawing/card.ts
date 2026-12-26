/** Paints a drawing on the graphics card and brings the picture back. Null when there is no card for it, and then the processor paints. */
import type { Recipe } from "../drawing.ts";

export interface Order {
  recipe: Recipe;
  /** The number that all noise begins with. */
  seed: number;
  base: readonly number[];
  vars: Readonly<Record<string, number | string>>;
  size: number;
  from: number;
  to: number;
}
export interface Strip {
  colors: Uint8ClampedArray<ArrayBuffer>;
  heights: Float32Array<ArrayBuffer>;
}
interface Program {
  pipeline: GPUComputePipeline;
  numbers: Float32Array<ArrayBuffer>;
}
/** A game draws at the same time. No single piece of work takes the card for longer than so many points need. */
const POINTS = 1 << 19;
/** Where the points of a group are, see `workgroup_size`. */
const GROUP = 8;
/** The colour and the height of a point. */
const BYTES = 8;

/** One card for a worker. */
let card: Promise<GPUDevice | null> | null = null;
/** By the mark of the drawing. */
let programs = new Map<string, Promise<Program | null>>();

async function openCard(): Promise<GPUDevice | null> {
  // Not every worker has it: https://caniuse.com/webgpu
  const adapter = await navigator.gpu?.requestAdapter().catch(() => null);
  const device = await adapter?.requestDevice().catch(() => null);
  if (!device) return null;
  void device.lost.then(() => {
    // The next picture asks for a new one.
    [card, programs] = [null, new Map()];
  });
  return device;
}
export const hasCard = async (): Promise<boolean> => (await (card ??= openCard())) !== null;

async function programFor(device: GPUDevice, { card: code, tables, starts, length }: Recipe): Promise<Program | null> {
  const numbers = new Float32Array(length);
  tables.forEach((values, i) => numbers.set(values, starts[i]));
  const module = device.createShaderModule({ code });
  try {
    return { pipeline: await device.createComputePipelineAsync({ layout: "auto", compute: { module, entryPoint: "main" } }), numbers };
  } catch {
    return null;
  }
}

export async function paintOnCard({ recipe, seed, base, vars, size, from, to }: Order): Promise<Strip | null> {
  const device = await (card ??= openCard());
  if (!device) return null;
  let known = programs.get(recipe.mark);
  if (!known) programs.set(recipe.mark, (known = programFor(device, recipe)));
  const program = await known;
  if (!program) return null;
  const { pipeline } = program;
  const numbers = program.numbers.slice();
  numbers.set([...base, ...recipe.settings.map(([name, otherwise]) => Number(vars[name] ?? otherwise))]);
  const rows = to - from;
  const strip: Strip = { colors: new Uint8ClampedArray(size * rows * 4), heights: new Float32Array(size * rows) };
  const most = Math.min(Math.max(Math.floor(POINTS / size), 1), rows);
  const made: GPUBuffer[] = [];
  const buffer = (bytes: number, usage: number) => {
    const own = device.createBuffer({ size: bytes, usage });
    made.push(own);
    return own;
  };
  const { COPY_DST, COPY_SRC, MAP_READ, STORAGE, UNIFORM } = GPUBufferUsage;
  try {
    const given = buffer(numbers.byteLength, STORAGE | COPY_DST);
    device.queue.writeBuffer(given, 0, numbers);
    const work = buffer(16, UNIFORM | COPY_DST);
    const picture = buffer(size * most * BYTES, STORAGE | COPY_SRC);
    const back = buffer(size * most * BYTES, MAP_READ | COPY_DST);
    const bindings = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [work, given, picture].map((own, binding) => ({ binding, resource: { buffer: own } })) });
    for (let first = 0; first < rows; first += most) {
      const now = Math.min(most, rows - first);
      const points = size * now;
      device.queue.writeBuffer(work, 0, new Uint32Array([size, from + first, now, seed]));
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindings);
      pass.dispatchWorkgroups(Math.ceil(size / GROUP), Math.ceil(now / GROUP));
      pass.end();
      encoder.copyBufferToBuffer(picture, 0, back, 0, points * BYTES);
      device.queue.submit([encoder.finish()]);
      await back.mapAsync(GPUMapMode.READ, 0, points * BYTES);
      const got = back.getMappedRange(0, points * BYTES);
      strip.colors.set(new Uint8Array(got, 0, points * 4), first * size * 4);
      strip.heights.set(new Float32Array(got, points * 4, points), first * size);
      back.unmap();
    }
    return strip;
  } catch {
    // The card went away in the middle of it.
    return null;
  } finally {
    for (const own of made) own.destroy();
  }
}
