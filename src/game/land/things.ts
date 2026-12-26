import { SCENE_FORMAT } from '../../engine/gpu/open-gpu.ts';
import { COVERED, CASTER, SCENE_SAMPLES, SOLID, type Drawing } from '../../engine/render/drawing.ts';
import type { BakedObject } from '../objects/baked-file.ts';
import { CATALOGUE, type ObjectId } from '../objects/catalogue.ts';
import { isHard, reachOf } from '../objects/levels.ts';
import type { PackedPart } from '../render/packed-object.ts';
import { GLOWS } from '../world/glow.ts';
import { MOST_THINGS } from '../world/chunk-job.ts';
import type { LandView } from './land-view.ts';
import { CHOOSE_WGSL, COUNTED, LEVELS, LISTED, THINGS_WGSL, VIEWS } from './things.wgsl.ts';
import { SLOTS } from './world.wgsl.ts';

type Style = 'solid' | 'patterned' | 'leaf' | 'far leaf';
const STYLES: readonly Style[] = ['solid', 'patterned', 'leaf', 'far leaf'];
/** Only what the shader of the style reads: Safari cannot build one that is given more. */
const SETTINGS: Record<Style, Record<string, number>> = { solid: { hasPattern: 0 }, patterned: { hasPattern: 1 }, leaf: { hasRelief: 1 }, 'far leaf': { hasRelief: 0 } };
interface Choose { count: GPUComputePipeline; order: GPUComputePipeline; place: GPUComputePipeline; group: GPUBindGroupLayout }
/** What can be between two levels as a solid thing, and is then painted apart. */
type Melting = 'solid' | 'patterned';
export interface ThingPipelines { draw: Record<Style, GPURenderPipeline>; melt: Record<Melting, GPURenderPipeline>; cast: Record<Style, GPURenderPipeline>; choose: Choose; lists: GPUBindGroupLayout }

const { VERTEX, COMPUTE } = GPUShaderStage;
const readOnly = (binding: number, visibility: number) => ({ binding, visibility, buffer: { type: 'read-only-storage' as const } });

async function makeChoose(device: GPUDevice, frame: GPUBindGroupLayout, world: GPUBindGroupLayout): Promise<Choose> {
  const group = device.createBindGroupLayout({
    label: 'choose things',
    entries: [readOnly(0, COMPUTE), readOnly(1, COMPUTE), readOnly(2, COMPUTE), ...[3, 4, 5, 6].map((binding) => ({ binding, visibility: COMPUTE, buffer: { type: 'storage' as const } }))],
  });
  const module = device.createShaderModule({ label: 'choose things', code: CHOOSE_WGSL });
  const layout = device.createPipelineLayout({ label: 'choose things', bindGroupLayouts: [frame, world, group] });
  const make = (entryPoint: string) => device.createComputePipelineAsync({ label: `choose things: ${entryPoint}`, layout, compute: { module, entryPoint } });
  const [count, order, place] = await Promise.all([make('count'), make('order'), make('place')]);
  return { count, order, place, group };
}

export async function makeThingPipelines(device: GPUDevice, layouts: { frame: GPUBindGroupLayout; packed: GPUBindGroupLayout; world: GPUBindGroupLayout }): Promise<ThingPipelines> {
  const { frame, packed, world } = layouts;
  const lists = device.createBindGroupLayout({ label: 'thing lists', entries: [readOnly(0, VERTEX), readOnly(1, VERTEX), readOnly(2, VERTEX)] });
  const module = device.createShaderModule({ label: 'things', code: THINGS_WGSL });
  const layout = device.createPipelineLayout({ label: 'things', bindGroupLayouts: [frame, packed, lists, world] });
  const make = (style: Style, isShadow: boolean) => {
    const isLeaf = style === 'leaf' || style === 'far leaf';
    const fragment = { module, entryPoint: isShadow ? 'leafShadow' : isLeaf ? 'leaf' : 'solid', targets: isShadow ? [] : [isLeaf ? COVERED : { format: SCENE_FORMAT }], ...(!isShadow && { constants: SETTINGS[style] }) };
    return device.createRenderPipelineAsync({
      label: `${style} things${isShadow ? ' shadow' : ''}`, layout,
      vertex: { module, entryPoint: isLeaf ? (isShadow ? 'leafCast' : 'leafCorner') : 'solidCorner' },
      // A solid shadow needs no colour work at all.
      ...((isLeaf || !isShadow) && { fragment }),
      primitive: { cullMode: isLeaf ? 'none' : 'back' }, depthStencil: isShadow ? CASTER : SOLID,
      ...(!isShadow && { multisample: { count: SCENE_SAMPLES, alphaToCoverageEnabled: isLeaf } }),
    });
  };
  const makeMelting = (style: Melting) => device.createRenderPipelineAsync({
    label: `melting ${style} things`, layout, vertex: { module, entryPoint: 'meltingCorner' },
    fragment: { module, entryPoint: 'melting', targets: [{ format: SCENE_FORMAT }], constants: { hasPattern: Number(style === 'patterned') } },
    primitive: { cullMode: 'back' }, depthStencil: SOLID, multisample: { count: SCENE_SAMPLES },
  });
  const all = async (isShadow: boolean) => Object.fromEntries(await Promise.all(STYLES.map(async (style) => [style, await make(style, isShadow)] as const))) as Record<Style, GPURenderPipeline>;
  const [draw, cast, choose, solid, patterned] = await Promise.all([all(false), all(true), makeChoose(device, frame, world), makeMelting('solid'), makeMelting('patterned')]);
  return { draw, cast, choose, lists, melt: { solid, patterned } };
}

/** One part of one level of one object, with its place in the list of orders. */
interface Ordered { part: PackedPart; style: Style; level: number; number: number }
export interface LoadedThing { object: BakedObject; levels: PackedPart[][] }

/** How far the wind bends the top of a thing, as a part of its height. */
function flexOf(id: ObjectId, high: number): number {
  if (high > 4) return /wall|stack|bridge/.test(id) ? 0 : 0.022;
  return isHard(id) || id === 'litter' || /glow-(blue|amber)/.test(id) ? 0 : 0.16;
}

/** Everything that stands on the land. The card chooses what each picture shows, so the main thread does the same small work for ten things or for sixty thousand. */
export class Things implements Drawing {
  private readonly pipelines: ThingPipelines;
  private readonly land: LandView;
  private readonly frame: GPUBindGroup;
  private readonly ordered: Ordered[] = [];
  private readonly counts: GPUBuffer;
  private readonly orders: GPUBuffer;
  private readonly chooseGroup: GPUBindGroup;
  private readonly listGroup: GPUBindGroup;

  constructor(device: GPUDevice, pipelines: ThingPipelines, options: { land: LandView; frame: GPUBindGroup; loaded: readonly LoadedThing[] }) {
    const { land, frame, loaded } = options;
    this.pipelines = pipelines;
    this.land = land;
    this.frame = frame;
    const kinds = new Float32Array(CATALOGUE.length * 8);
    const parts: number[] = [];
    for (const { object: { head }, levels } of loaded) {
      const kind = CATALOGUE.findIndex(({ id }) => id === head.id);
      const { radius, high, near, next, far } = reachOf(head.id as ObjectId, head.min, head.max);
      kinds.set([radius, high, far, flexOf(head.id as ObjectId, high), near, next, levels.length, GLOWS.has(head.id) ? 1 : 0], kind * 8);
      for (const [level, list] of levels.entries()) for (const part of list) {
        this.ordered.push({ part, style: part.hair ? (level === 0 ? 'leaf' : 'far leaf') : part.patterned ? 'patterned' : 'solid', level, number: this.ordered.length });
        parts.push(part.count, kind * LEVELS + level, part.indices ? 1 : 0, 0);
      }
    }
    // Parts with one pipeline come one after the other, and the fine near ones first: they hide the far ones before those are painted.
    this.ordered.sort((a, b) => STYLES.indexOf(a.style) - STYLES.indexOf(b.style) || a.level - b.level);
    const { STORAGE, COPY_DST, INDIRECT } = GPUBufferUsage;
    const make = (label: string, size: number, usage: number) => device.createBuffer({ label, size, usage });
    const buckets = CATALOGUE.length * LEVELS * COUNTED;
    const kindBuffer = make('kinds of things', kinds.byteLength, STORAGE | COPY_DST);
    const partBuffer = make('parts of things', parts.length * 4, STORAGE | COPY_DST);
    device.queue.writeBuffer(kindBuffer, 0, kinds);
    device.queue.writeBuffer(partBuffer, 0, new Uint32Array(parts));
    this.counts = make('counts of things', buckets * 4, STORAGE | COPY_DST);
    const starts = make('starts of lists', buckets * 4, STORAGE);
    const lists = make('lists of things', LISTED * VIEWS * 4, STORAGE);
    this.orders = make('orders of things', this.ordered.length * VIEWS * 20, STORAGE | INDIRECT);
    const group = (label: string, layout: GPUBindGroupLayout, buffers: GPUBuffer[]) => device.createBindGroup({ label, layout, entries: buffers.map((buffer, binding) => ({ binding, resource: { buffer } })) });
    this.chooseGroup = group('choose things', pipelines.choose.group, [kindBuffer, land.things, partBuffer, this.counts, starts, lists, this.orders]);
    this.listGroup = group('thing lists', pipelines.lists, [kindBuffer, land.things, lists]);
  }

  prepare(encoder: GPUCommandEncoder): void {
    const { count, order, place } = this.pipelines.choose;
    encoder.clearBuffer(this.counts);
    const pass = encoder.beginComputePass({ label: 'choose things' });
    pass.setBindGroup(0, this.frame);
    pass.setBindGroup(1, this.land.group);
    pass.setBindGroup(2, this.chooseGroup);
    const most = Math.ceil(MOST_THINGS / 64);
    pass.setPipeline(count);
    pass.dispatchWorkgroups(most, SLOTS, VIEWS);
    pass.setPipeline(order);
    pass.dispatchWorkgroups(1);
    pass.setPipeline(place);
    pass.dispatchWorkgroups(most, SLOTS, VIEWS);
    pass.end();
  }

  cast(pass: GPURenderPassEncoder, cascade: number): void { this.show(pass, this.pipelines.cast, cascade + 1); }
  draw(pass: GPURenderPassEncoder): void {
    this.show(pass, this.pipelines.draw, 0);
    this.show(pass, this.pipelines.melt, 0);
  }

  private show(pass: GPURenderPassEncoder, pipelines: Partial<Record<Style, GPURenderPipeline>>, view: number): void {
    pass.setBindGroup(2, this.listGroup);
    pass.setBindGroup(3, this.land.group);
    let last: Style | null = null;
    for (const { part, style, number } of this.ordered) {
      const pipeline = pipelines[style];
      if (!pipeline) continue;
      if (style !== last) pass.setPipeline(pipeline);
      last = style;
      pass.setBindGroup(1, part.group);
      const order = (view * this.ordered.length + number) * 20;
      if (!part.indices) { pass.drawIndirect(this.orders, order); continue; }
      pass.setIndexBuffer(part.indices.buffer, part.indices.format);
      pass.drawIndexedIndirect(this.orders, order);
    }
  }
}
