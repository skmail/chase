import type { Camera } from '../../engine/camera/camera.ts';
import { SCENE_FORMAT } from '../../engine/gpu/open-gpu.ts';
import { SCENE_SAMPLES, SOLID, type Drawing } from '../../engine/render/drawing.ts';
import { fallOf } from '../world/forms.ts';
import { waySlope, wayX } from '../world/land.ts';
import { CLOUDS, FALLS_WGSL, SHEET } from './falls.wgsl.ts';

/** Half the width of the falling water, and how far away it is still drawn, in metres. */
const HALF = 3;
const SEEN = 330;

export interface FallPipelines { layout: GPUBindGroupLayout; sheet: GPURenderPipeline; spray: GPURenderPipeline }

export async function makeFallPipelines(device: GPUDevice, frame: GPUBindGroupLayout, world: GPUBindGroupLayout): Promise<FallPipelines> {
  const module = device.createShaderModule({ label: 'falls', code: FALLS_WGSL });
  const own = device.createBindGroupLayout({ label: 'falls', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} }] });
  const layout = device.createPipelineLayout({ label: 'falls', bindGroupLayouts: [frame, world, own] });
  const make = (vertex: string, fragment: string) => device.createRenderPipelineAsync({
    label: fragment, layout, vertex: { module, entryPoint: vertex }, multisample: { count: SCENE_SAMPLES },
    depthStencil: { ...SOLID, depthWriteEnabled: false },
    // Alpha stays as it is: the lens reads there where still water lies.
    fragment: { module, entryPoint: fragment, targets: [{ format: SCENE_FORMAT, blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }] },
  });
  const [sheet, spray] = await Promise.all([make('sheet', 'falling'), make('cloud', 'spray')]);
  return { layout: own, sheet, spray };
}

/** The waterfall of the wood: a sheet of falling water, and the spray at its foot. */
export class Falls implements Drawing {
  private readonly numbers = new Float32Array(8);
  private readonly buffer: GPUBuffer;
  private readonly group: GPUBindGroup;
  private readonly device: GPUDevice;
  private readonly pipelines: FallPipelines;
  private readonly world: GPUBindGroup;
  private isSeen = false;

  constructor(device: GPUDevice, pipelines: FallPipelines, world: GPUBindGroup) {
    this.device = device;
    this.pipelines = pipelines;
    this.world = world;
    this.buffer = device.createBuffer({ label: 'falls', size: this.numbers.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.group = device.createBindGroup({ label: 'falls', layout: pipelines.layout, entries: [{ binding: 0, resource: { buffer: this.buffer } }] });
  }

  at({ position: [x, y, z] }: Camera): void {
    const { s, d, foot, top, ahead, side } = fallOf(-z);
    this.isSeen = Math.abs(s + z) < SEEN;
    if (!this.isSeen) return;
    const { numbers } = this;
    numbers[0] = wayX(s) + d - x;
    numbers[1] = foot - y;
    numbers[2] = -s - z;
    numbers[3] = top - foot;
    // Turned with the way, like the rock behind it.
    const turn = Math.atan2(side, -ahead) - Math.atan(waySlope(s));
    numbers[4] = Math.sin(turn);
    numbers[5] = Math.cos(turn);
    numbers[6] = HALF;
    this.device.queue.writeBuffer(this.buffer, 0, numbers);
  }

  draw(pass: GPURenderPassEncoder): void {
    if (!this.isSeen) return;
    pass.setBindGroup(1, this.world);
    pass.setBindGroup(2, this.group);
    pass.setPipeline(this.pipelines.sheet);
    pass.draw(SHEET.across * SHEET.down * 6);
    pass.setPipeline(this.pipelines.spray);
    pass.draw(6, CLOUDS);
  }
}
