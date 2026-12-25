import { BONE_FLOATS, Pose, type Clip, type Place } from '../../engine/animation/skeleton.ts';
import { SCENE_FORMAT } from '../../engine/gpu/open-gpu.ts';
import { SCENE_SAMPLES, SOLID, type Drawing } from '../../engine/render/drawing.ts';
import type { Animal } from '../objects/read-animal.ts';
import { ACTOR_BONES, ANIMALS_WGSL } from './animals.wgsl.ts';
import type { PackedPart } from './packed-object.ts';

/** `READER` wants 16 bytes before the bones. The second number says that whole matrices follow. */
const HEAD_FLOATS = 4;
const ACTOR_FLOATS = ACTOR_BONES * BONE_FLOATS;

export interface AnimalPipelines { skin: GPURenderPipeline; patterned: GPURenderPipeline; hair: GPURenderPipeline; bones: GPUBindGroupLayout }

export async function makeAnimalPipelines(device: GPUDevice, frame: GPUBindGroupLayout, packed: GPUBindGroupLayout): Promise<AnimalPipelines> {
  const bones = device.createBindGroupLayout({ label: 'bones', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const layout = device.createPipelineLayout({ label: 'animals', bindGroupLayouts: [frame, packed, bones] });
  const module = device.createShaderModule({ label: 'animals', code: ANIMALS_WGSL });
  const make = (label: string, entryPoint: 'skin' | 'hair', hasPattern: boolean) => device.createRenderPipelineAsync({
    label, layout,
    vertex: { module, entryPoint: 'corner' },
    fragment: { module, entryPoint, constants: { hasPattern: Number(hasPattern) }, targets: [{ format: SCENE_FORMAT }] },
    primitive: { cullMode: entryPoint === 'hair' ? 'none' : 'back' },
    depthStencil: SOLID,
    multisample: { count: SCENE_SAMPLES, alphaToCoverageEnabled: entryPoint === 'hair' },
  });
  const [skin, patterned, hair] = await Promise.all([make('animal skin', 'skin', false), make('animal skin with a pattern', 'skin', true), make('animal hair', 'hair', false)]);
  return { skin, patterned, hair, bones };
}

/** One animal in the world. Its number is its place in the list of all bones. */
export class Actor {
  readonly parts: PackedPart[] = [];
  private readonly sole: number;
  private readonly pose: Pose;

  constructor({ rig, tracks, sole }: Pick<Animal, 'rig' | 'tracks' | 'sole'>) {
    if (rig.boneCount > ACTOR_BONES) throw new Error(`An actor has room for ${ACTOR_BONES} bones, and this one has ${rig.boneCount}.`);
    this.sole = sole;
    this.pose = new Pose(rig.skeleton, tracks);
  }

  /** `place` is where the soles stand, relative to the camera. */
  move(bones: Float32Array, number: number, clip: Clip, { phase, place }: { phase: number; place: Place }): void {
    place.y -= this.sole;
    this.pose.play(clip, phase);
    this.pose.write(bones, HEAD_FLOATS + number * ACTOR_FLOATS, place);
  }
}

/** Draws all animals. Their bones go to the card in one upload for each frame. */
export class Animals implements Drawing {
  readonly bones: Float32Array<ArrayBuffer>;
  private readonly actors: readonly Actor[];
  private readonly device: GPUDevice;
  private readonly pipelines: AnimalPipelines;
  private readonly buffer: GPUBuffer;
  private readonly group: GPUBindGroup;

  constructor(device: GPUDevice, pipelines: AnimalPipelines, actors: readonly Actor[]) {
    this.device = device;
    this.pipelines = pipelines;
    this.actors = actors;
    this.bones = new Float32Array(HEAD_FLOATS + actors.length * ACTOR_FLOATS);
    new Uint32Array(this.bones.buffer)[1] = 1;
    this.buffer = device.createBuffer({ label: 'bones', size: this.bones.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.group = device.createBindGroup({ label: 'bones', layout: pipelines.bones, entries: [{ binding: 0, resource: { buffer: this.buffer } }] });
  }

  draw(pass: GPURenderPassEncoder): void {
    const { skin, patterned, hair } = this.pipelines;
    this.device.queue.writeBuffer(this.buffer, 0, this.bones);
    pass.setBindGroup(2, this.group);
    for (let number = 0; number < this.actors.length; number++) for (const part of this.actors[number].parts) {
      pass.setPipeline(part.hair ? hair : part.patterned ? patterned : skin);
      pass.setBindGroup(1, part.group);
      if (!part.indices) { pass.draw(part.count, 1, 0, number); continue; }
      pass.setIndexBuffer(part.indices.buffer, part.indices.format);
      pass.drawIndexed(part.count, 1, 0, 0, number);
    }
  }
}
