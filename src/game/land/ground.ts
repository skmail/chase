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

/** Metres of each row of triangles, and the metres from the camera from which that is short enough: a far row would be thinner than a point of the screen, and each point under it would be painted many times. */
const ROW_STEPS = [[1, 0], [2, 40], [4, 110], [8, 260]] as const;

/** One grid of corners for all pieces of land: the height comes from the map. */
export class Ground implements Drawing {
  private readonly pipelines: GroundPipelines;
  private readonly land: LandView;
  private readonly corners: GPUBuffer;
  private readonly list: GPUBuffer;
  /** Where the list of each step begins, and how long it is. */
  private readonly parts: { from: number; first: number; count: number }[] = [];

  constructor(device: GPUDevice, pipelines: GroundPipelines, land: LandView) {
    this.pipelines = pipelines;
    this.land = land;
    const wide = COLUMNS + 1;
    const corners = new Uint16Array(wide * (CHUNK + 1) * 2);
    for (let row = 0; row <= CHUNK; row++) for (let u = 0; u < wide; u++) corners.set([u, row], (row * wide + u) * 2);
    const numbers: number[] = [];
    for (const [step, from] of ROW_STEPS) {
      const first = numbers.length;
      // All pieces have the same corners along their first and last row, so there is no gap between two steps.
      for (let row = 0; row < CHUNK; row += step) for (let u = 0; u < COLUMNS; u++) {
        const a = row * wide + u;
        const b = a + step * wide;
        // Forward is -z: seen from above, the corners go around to the left.
        numbers.push(a, a + 1, b, a + 1, b + 1, b);
      }
      this.parts.push({ from, first, count: numbers.length - first });
    }
    const list = Uint16Array.from(numbers);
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
    // From near to far: a hill hides the land behind it before that is painted. The first piece lies behind the camera.
    const first = Math.floor(this.land.numbers[0] / CHUNK) + SLOTS - 1;
    for (let k = 0; k < SLOTS; k++) {
      const slot = (first + k) % SLOTS;
      if (!(this.land.ring.counts[slot] > 0)) continue;
      const far = this.land.farTo(slot);
      let part = this.parts[0];
      for (const one of this.parts) if (far >= one.from) part = one;
      pass.drawIndexed(part.count, 1, part.first, 0, slot);
    }
  }
}
