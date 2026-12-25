import type { Camera } from '../../engine/camera/camera.ts';
import { SCENE_FORMAT } from '../../engine/gpu/open-gpu.ts';
import { SCENE_SAMPLES, SOLID, type Drawing } from '../../engine/render/drawing.ts';
import type { ObjectId } from '../objects/catalogue.ts';
import { wayX } from '../world/land.ts';
import { obstacleOf, OBSTACLE_STEP } from '../world/obstacles.ts';
import type { PackedPart } from './packed-object.ts';
import { THINGS_WGSL } from './things.wgsl.ts';

/** Numbers of the `Thing` struct in WGSL. */
const FLOATS = 8;
/** Obstacles that the haze still shows: one behind the camera, and the next ones on both sides of it. */
const NEAR = [-2, -1, 0, 1, 2, 3];
/** An obstacle is a little in the ground, so that it does not float. */
const SINK = 0.06;

export interface ThingPipelines { solid: GPURenderPipeline; things: GPUBindGroupLayout }

export async function makeThingPipelines(device: GPUDevice, frame: GPUBindGroupLayout, packed: GPUBindGroupLayout): Promise<ThingPipelines> {
  const things = device.createBindGroupLayout({ label: 'things', entries: [{ binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const module = device.createShaderModule({ label: 'things', code: THINGS_WGSL });
  const solid = await device.createRenderPipelineAsync({
    label: 'solid things', layout: device.createPipelineLayout({ label: 'things', bindGroupLayouts: [frame, packed, things] }),
    vertex: { module, entryPoint: 'corner' },
    fragment: { module, entryPoint: 'solid', constants: { hasPattern: 1 }, targets: [{ format: SCENE_FORMAT }] },
    primitive: { cullMode: 'back' }, depthStencil: SOLID, multisample: { count: SCENE_SAMPLES },
  });
  return { solid, things };
}

/** What lies across the way: the gazelle leaps over it, and the lion after it. */
export class Obstacles implements Drawing {
  /** The parts of each kind that can lie there. */
  readonly parts: Partial<Record<ObjectId, PackedPart[]>> = {};
  private readonly places = new Float32Array(NEAR.length * FLOATS);
  private readonly kinds: ObjectId[] = [];
  private readonly buffer: GPUBuffer;
  private readonly group: GPUBindGroup;
  private readonly device: GPUDevice;
  private readonly pipelines: ThingPipelines;

  constructor(device: GPUDevice, pipelines: ThingPipelines) {
    this.device = device;
    this.pipelines = pipelines;
    this.buffer = device.createBuffer({ label: 'obstacles', size: this.places.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.group = device.createBindGroup({ label: 'obstacles', layout: pipelines.things, entries: [{ binding: 1, resource: { buffer: this.buffer } }] });
  }

  see({ position: [x, y, z] }: Camera): void {
    const { places, kinds } = this;
    const middle = Math.floor(-z / OBSTACLE_STEP);
    for (let i = 0; i < NEAR.length; i++) {
      const { id, s, d, scale, turn } = obstacleOf(middle + NEAR[i]);
      const o = i * FLOATS;
      places[o] = wayX(s) + d - x;
      places[o + 1] = -SINK * scale - y;
      places[o + 2] = -s - z;
      places[o + 3] = scale;
      places[o + 4] = turn;
      kinds[i] = id;
    }
  }

  draw(pass: GPURenderPassEncoder): void {
    this.device.queue.writeBuffer(this.buffer, 0, this.places);
    pass.setPipeline(this.pipelines.solid);
    pass.setBindGroup(2, this.group);
    for (let i = 0; i < this.kinds.length; i++) for (const part of this.parts[this.kinds[i]]!) {
      pass.setBindGroup(1, part.group);
      pass.draw(part.count, 1, 0, i);
    }
  }
}
