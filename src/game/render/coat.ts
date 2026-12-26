import { SCENE_FORMAT } from '../../engine/gpu/open-gpu.ts';
import { COVERED, SCENE_SAMPLES, SOLID } from '../../engine/render/drawing.ts';
import { ROOT_BYTES } from './fur.wgsl.ts';
import { MOUTH } from './mouth.wgsl.ts';
import type { PackedPart } from './packed-object.ts';

export interface CoatPipelines { fur: GPURenderPipeline; mouth: GPURenderPipeline; roots: GPUComputePipeline; group: GPUBindGroupLayout; rootGroup: GPUBindGroupLayout }
interface Parts { layout: GPUPipelineLayout; module: GPUShaderModule; frame: GPUBindGroupLayout; packed: GPUBindGroupLayout; world: GPUBindGroupLayout }

export async function makeCoatPipelines(device: GPUDevice, { layout, module, frame, packed, world }: Parts): Promise<CoatPipelines> {
  const { VERTEX, COMPUTE } = GPUShaderStage;
  const bones = { binding: 0, buffer: { type: 'read-only-storage' as const } };
  const group = device.createBindGroupLayout({ label: 'coat', entries: [{ ...bones, visibility: VERTEX }, { binding: 1, visibility: VERTEX, buffer: { type: 'read-only-storage' } }] });
  const rootGroup = device.createBindGroupLayout({
    label: 'roots of a coat', entries: [{ ...bones, visibility: COMPUTE }, { binding: 1, visibility: COMPUTE, buffer: { type: 'storage' } }, { binding: 2, visibility: COMPUTE, buffer: {} }],
  });
  const [fur, mouth, roots] = await Promise.all([
    device.createRenderPipelineAsync({
      label: 'animal short fur', layout: device.createPipelineLayout({ label: 'coat', bindGroupLayouts: [frame, packed, group, world] }), vertex: { module, entryPoint: 'furCorner' },
      fragment: { module, entryPoint: 'fur', targets: [COVERED] },
      primitive: { cullMode: 'back' }, depthStencil: SOLID, multisample: { count: SCENE_SAMPLES, alphaToCoverageEnabled: true },
    }),
    device.createRenderPipelineAsync({
      label: 'inside of a mouth', layout, vertex: { module, entryPoint: 'insideCorner' }, fragment: { module, entryPoint: 'inside', targets: [{ format: SCENE_FORMAT }] },
      primitive: { cullMode: 'none' }, depthStencil: SOLID, multisample: { count: SCENE_SAMPLES },
    }),
    device.createComputePipelineAsync({ label: 'roots of a coat', layout: device.createPipelineLayout({ label: 'roots of a coat', bindGroupLayouts: [frame, packed, rootGroup, world] }), compute: { module, entryPoint: 'rootsOf' } }),
  ]);
  return { fur, mouth, roots, group, rootGroup };
}

/** The short fur of one animal. The place and the light of each hair are made once, at its root, and all layers of the fur read them there. */
export class Coat {
  readonly number: number;
  private readonly part: PackedPart;
  private readonly pipelines: CoatPipelines;
  private readonly group: GPUBindGroup;
  private readonly rootGroup: GPUBindGroup;

  constructor(device: GPUDevice, pipelines: CoatPipelines, { number, part, bones }: { number: number; part: PackedPart; bones: GPUBuffer }) {
    this.number = number;
    this.part = part;
    this.pipelines = pipelines;
    const roots = device.createBuffer({ label: 'roots of a coat', size: part.corners * ROOT_BYTES, usage: GPUBufferUsage.STORAGE });
    const who = device.createBuffer({ label: 'owner of a coat', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(who, 0, new Uint32Array([number]));
    const bind = (label: string, layout: GPUBindGroupLayout, buffers: GPUBuffer[]) => device.createBindGroup({ label, layout, entries: buffers.map((buffer, binding) => ({ binding, resource: { buffer } })) });
    this.group = bind('coat', pipelines.group, [bones, roots]);
    this.rootGroup = bind('roots of a coat', pipelines.rootGroup, [bones, roots, who]);
  }

  /** Into a pass with the frame in group 0 and the land in group 3. */
  grow(pass: GPUComputePassEncoder): void {
    pass.setPipeline(this.pipelines.roots);
    pass.setBindGroup(1, this.part.group);
    pass.setBindGroup(2, this.rootGroup);
    pass.dispatchWorkgroups(Math.ceil(this.part.corners / 64));
  }

  /** Group 2 must hold the bones. */
  drawMouth(pass: GPURenderPassEncoder): void {
    pass.setPipeline(this.pipelines.mouth);
    pass.setBindGroup(1, this.part.group);
    pass.draw(MOUTH.corners, MOUTH.pieces, 0, this.number * 64);
  }

  drawFur(pass: GPURenderPassEncoder, layers: number): void {
    const { part, number } = this;
    pass.setPipeline(this.pipelines.fur);
    pass.setBindGroup(1, part.group);
    pass.setBindGroup(2, this.group);
    if (!part.indices) { pass.draw(part.count, Math.ceil(layers), 0, number * 64); return; }
    pass.setIndexBuffer(part.indices.buffer, part.indices.format);
    pass.drawIndexed(part.count, Math.ceil(layers), 0, 0, number * 64);
  }
}
