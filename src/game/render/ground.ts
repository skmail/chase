import { SCENE_FORMAT } from '../../engine/gpu/open-gpu.ts';
import { SCENE_SAMPLES, SOLID, type Drawing } from '../../engine/render/drawing.ts';
import { GROUND_WGSL } from './ground.wgsl.ts';
import type { PackedPart } from './packed-object.ts';

export function makeGroundPipeline(device: GPUDevice, frame: GPUBindGroupLayout, packed: GPUBindGroupLayout): Promise<GPURenderPipeline> {
  const module = device.createShaderModule({ label: 'ground', code: GROUND_WGSL });
  return device.createRenderPipelineAsync({
    label: 'ground', layout: device.createPipelineLayout({ label: 'ground', bindGroupLayouts: [frame, packed] }),
    vertex: { module, entryPoint: 'field' },
    fragment: { module, entryPoint: 'ground', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-strip' },
    depthStencil: SOLID,
    multisample: { count: SCENE_SAMPLES },
  });
}

export class Ground implements Drawing {
  private readonly pipeline: GPURenderPipeline;
  /** The part of a land object whose surface is the material. Its shape is not used. */
  private readonly material: PackedPart;

  constructor(pipeline: GPURenderPipeline, material: PackedPart) {
    this.pipeline = pipeline;
    this.material = material;
  }

  draw(pass: GPURenderPassEncoder): void {
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(1, this.material.group);
    pass.draw(4);
  }
}
