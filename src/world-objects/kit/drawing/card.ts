/** Paints a drawing on the graphics card and brings the picture back. Null when there is no card for it, and then the processor paints. */
import type { Recipe } from "../drawing.ts";
import { type Masonry, stoneNumbers } from "../masonry.ts";
import { HEADER, SPEC } from "./stones.ts";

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
type Vars = Order["vars"];
interface Program {
  pipeline: GPUComputePipeline;
  numbers: Float32Array<ArrayBuffer>;
  walls: ((vars: Vars) => number[][]) | null;
}
/** A game draws at the same time. No single piece of work takes the card for longer than so many points need. */
const POINTS = 1 << 19;
/** Where the points of a group are, see `workgroup_size`. */
const GROUP = 8;
/** The colour and the height of a point. */
const BYTES = 8;

/** After so many milliseconds without an answer the processor paints. A busy card needs a few seconds at most. */
const PATIENCE = 20_000;
class Silent extends Error {}
/** Stops with an error when the card does not answer. */
export async function answered<T>(work: Promise<T>): Promise<T> {
  let clock: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => { clock = setTimeout(() => reject(new Silent("The graphics card does not answer")), PATIENCE); });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(clock);
  }
}

/** One card for a worker. */
let card: Promise<GPUDevice | null> | null = null;
/** By the mark of the drawing. */
let programs = new Map<string, Promise<Program | null>>();

async function openCard(): Promise<GPUDevice | null> {
  // Not every worker has it: https://caniuse.com/webgpu
  const adapter = await answered(Promise.resolve(navigator.gpu?.requestAdapter())).catch(() => null);
  const device = adapter && await answered(adapter.requestDevice()).catch(() => null);
  if (!device) return null;
  void device.lost.then(() => {
    // The next picture asks for a new one.
    [card, programs] = [null, new Map()];
  });
  return device;
}
export const openedCard = (): Promise<GPUDevice | null> => (card ??= openCard());
export const hasCard = async (): Promise<boolean> => (await openedCard()) !== null;
/** A card that does not answer is not asked again. */
export function silence(error: unknown): void {
  if (error instanceof Silent) card = Promise.resolve(null);
}

async function programFor(device: GPUDevice, { card: code, tables, starts, length, walls }: Recipe): Promise<Program | null> {
  const numbers = new Float32Array(length);
  tables.forEach((values, i) => numbers.set(values, starts[i]));
  const module = device.createShaderModule({ code });
  try {
    return { pipeline: await answered(device.createComputePipelineAsync({ layout: "auto", compute: { module, entryPoint: "main" } })), numbers, walls: walls === null ? null : (new Function("vars", walls) as (vars: Vars) => number[][]) };
  } catch {
    return null;
  }
}

/** Everything that a drawing reads on the card: the colour, the settings, its tables and its stones. */
function numbersOf({ numbers, walls }: Program, { recipe, base, vars }: Order): Float32Array<ArrayBuffer> {
  const laid = walls?.(vars).map((all) => Object.fromEntries(SPEC.map((name, i) => [name, all[i]!])) as unknown as Masonry) ?? [];
  const stones = laid.map(stoneNumbers);
  const own = new Float32Array(numbers.length + stones.reduce((sum, { length }) => sum + length, 0));
  own.set(numbers);
  own.set([...base, ...recipe.settings.map(([name, otherwise]) => Number(vars[name] ?? otherwise))]);
  let start = numbers.length;
  stones.forEach((one, i) => {
    const { courses, across, irregular } = laid[i]!;
    own.set([start, courses, across, irregular], recipe.wallsAt + i * HEADER);
    own.set(one, start);
    start += one.length;
  });
  return own;
}

export async function paintOnCard(order: Order): Promise<Strip | null> {
  const { recipe, seed, size, from, to } = order;
  const device = await openedCard();
  if (!device) return null;
  let known = programs.get(recipe.mark);
  if (!known) programs.set(recipe.mark, (known = programFor(device, recipe)));
  const program = await known;
  if (!program) return null;
  const { pipeline } = program;
  const numbers = numbersOf(program, order);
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
      await answered(back.mapAsync(GPUMapMode.READ, 0, points * BYTES));
      const got = back.getMappedRange(0, points * BYTES);
      strip.colors.set(new Uint8Array(got, 0, points * 4), first * size * 4);
      strip.heights.set(new Float32Array(got, points * 4, points), first * size);
      back.unmap();
    }
    return strip;
  } catch (error) {
    // The card went away in the middle of it, or it does not answer.
    silence(error);
    return null;
  } finally {
    for (const own of made) own.destroy();
  }
}
