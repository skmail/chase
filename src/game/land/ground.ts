import { SCENE_FORMAT } from '../../engine/gpu/open-gpu.ts';
import { CASTER, SCENE_SAMPLES, SOLID, type Drawing } from '../../engine/render/drawing.ts';
import { CHUNK, COLUMNS } from '../world/land.ts';
import { GROUND_WGSL } from './ground.wgsl.ts';
import type { LandView } from './land-view.ts';
import { SLOTS } from './world.wgsl.ts';

export interface GroundPipelines { ground: GPURenderPipeline; shadow: GPURenderPipeline; water: GPURenderPipeline }

export async function makeGroundPipelines(device: GPUDevice, frame: GPUBindGroupLayout, world: GPUBindGroupLayout): Promise<GroundPipelines> {
  const module = device.createShaderModule({ label: 'ground', code: GROUND_WGSL });
  const layout = device.createPipelineLayout({ label: 'ground', bindGroupLayouts: [frame, world] });
  const vertex: GPUVertexState = { module, entryPoint: 'field', buffers: [{ arrayStride: 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'uint16x2' }] }] };
  const [ground, shadow, water] = await Promise.all([
    device.createRenderPipelineAsync({
      label: 'ground', layout, vertex, fragment: { module, entryPoint: 'ground', targets: [{ format: SCENE_FORMAT }] },
      primitive: { cullMode: 'back' }, depthStencil: SOLID, multisample: { count: SCENE_SAMPLES },
    }),
    device.createRenderPipelineAsync({ label: 'ground shadow', layout, vertex, primitive: { cullMode: 'back' }, depthStencil: CASTER }),
    // It takes its cover away from alpha: the lens mirrors the world there.
    device.createRenderPipelineAsync({
      label: 'water', layout, vertex: { ...vertex, entryPoint: 'pool' }, primitive: { cullMode: 'back' }, multisample: { count: SCENE_SAMPLES },
      depthStencil: { ...SOLID, depthWriteEnabled: false },
      fragment: { module, entryPoint: 'water', targets: [{ format: SCENE_FORMAT, blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one-minus-src-alpha' } } }] },
    }),
  ]);
  return { ground, shadow, water };
}

/** One grid of corners for all pieces of land: the height comes from the map. */
export class Ground implements Drawing {
  private readonly pipelines: GroundPipelines;
  private readonly land: LandView;
  private readonly corners: GPUBuffer;
  private readonly list: GPUBuffer;
  private readonly count = CHUNK * COLUMNS * 6;

  constructor(device: GPUDevice, pipelines: GroundPipelines, land: LandView) {
    this.pipelines = pipelines;
    this.land = land;
    const wide = COLUMNS + 1;
    const corners = new Uint16Array(wide * (CHUNK + 1) * 2);
    for (let row = 0; row <= CHUNK; row++) for (let u = 0; u < wide; u++) corners.set([u, row], (row * wide + u) * 2);
    const list = new Uint16Array(this.count);
    let o = 0;
    for (let row = 0; row < CHUNK; row++) for (let u = 0; u < COLUMNS; u++) {
      const a = row * wide + u;
      // Forward is -z: seen from above, the corners go around to the left.
      list.set([a, a + 1, a + wide, a + 1, a + wide + 1, a + wide], o);
      o += 6;
    }
    this.corners = device.createBuffer({ label: 'land corners', size: corners.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    this.list = device.createBuffer({ label: 'land corners', size: list.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.corners, 0, corners);
    device.queue.writeBuffer(this.list, 0, list);
  }

  cast(pass: GPURenderPassEncoder): void { this.show(pass, this.pipelines.shadow); }
  draw(pass: GPURenderPassEncoder): void {
    this.show(pass, this.pipelines.ground);
    this.show(pass, this.pipelines.water);
  }

  private show(pass: GPURenderPassEncoder, pipeline: GPURenderPipeline): void {
    pass.setPipeline(pipeline);
    pass.setBindGroup(1, this.land.group);
    pass.setVertexBuffer(0, this.corners);
    pass.setIndexBuffer(this.list, 'uint16');
    for (let slot = 0; slot < SLOTS; slot++) if (this.land.ring.counts[slot] > 0) pass.drawIndexed(this.count, 1, 0, 0, slot);
  }
}
