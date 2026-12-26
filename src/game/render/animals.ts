import { BONE_FLOATS, type Pose } from '../../engine/animation/skeleton.ts';
import { SCENE_FORMAT } from '../../engine/gpu/open-gpu.ts';
import { COVERED, CASTER, SCENE_SAMPLES, SOLID, type Drawing } from '../../engine/render/drawing.ts';
import { ANIMALS_WGSL } from './animals.wgsl.ts';
import { ACTOR_BONES, FACE_BONE } from './hair.wgsl.ts';
import { FUR_ENDS, layersAt } from './fur.wgsl.ts';
import { MOUTH } from './mouth.wgsl.ts';
import type { PackedPart } from './packed-object.ts';

/** `READER` wants 16 bytes before the bones. The second number says that whole matrices follow. */
const HEAD_FLOATS = 4;
const ACTOR_FLOATS = ACTOR_BONES * BONE_FLOATS;

/** Where the bones of an actor begin in the list. */
export const actorStart = (actor: number): number => HEAD_FLOATS + actor * ACTOR_FLOATS;

export interface AnimalPipelines { skin: GPURenderPipeline; patterned: GPURenderPipeline; eye: GPURenderPipeline; fur: GPURenderPipeline; mouth: GPURenderPipeline; hair: GPURenderPipeline; skinShadow: GPURenderPipeline; hairShadow: GPURenderPipeline; bones: GPUBindGroupLayout }

export async function makeAnimalPipelines(device: GPUDevice, { frame, packed, world }: Record<'frame' | 'packed' | 'world', GPUBindGroupLayout>): Promise<AnimalPipelines> {
  const bones = device.createBindGroupLayout({ label: 'bones', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const layout = device.createPipelineLayout({ label: 'animals', bindGroupLayouts: [frame, packed, bones, world] });
  const module = device.createShaderModule({ label: 'animals', code: ANIMALS_WGSL });
  const make = (label: string, entryPoint: 'skin' | 'eye' | 'hair', hasPattern: boolean) => device.createRenderPipelineAsync({
    label, layout,
    vertex: { module, entryPoint: entryPoint === 'eye' ? 'eyeCorner' : 'corner' },
    fragment: { module, entryPoint, constants: { hasPattern: Number(hasPattern) }, targets: [entryPoint === 'hair' ? COVERED : { format: SCENE_FORMAT }] },
    primitive: { cullMode: entryPoint === 'hair' ? 'none' : 'back' },
    depthStencil: SOLID,
    multisample: { count: SCENE_SAMPLES, alphaToCoverageEnabled: entryPoint === 'hair' },
  });
  const fur = device.createRenderPipelineAsync({
    label: 'animal short fur', layout, vertex: { module, entryPoint: 'furCorner' },
    fragment: { module, entryPoint: 'fur', constants: { hasPattern: 0 }, targets: [COVERED] },
    primitive: { cullMode: 'back' }, depthStencil: SOLID, multisample: { count: SCENE_SAMPLES, alphaToCoverageEnabled: true },
  });
  const mouth = device.createRenderPipelineAsync({
    label: 'inside of a mouth', layout, vertex: { module, entryPoint: 'insideCorner' }, fragment: { module, entryPoint: 'inside', targets: [{ format: SCENE_FORMAT }] },
    primitive: { cullMode: 'none' }, depthStencil: SOLID, multisample: { count: SCENE_SAMPLES },
  });
  const cast = (label: string, isHair: boolean) => device.createRenderPipelineAsync({
    label, layout, vertex: { module, entryPoint: 'corner' }, ...(isHair && { fragment: { module, entryPoint: 'hairShadow', targets: [] } }),
    primitive: { cullMode: isHair ? 'none' : 'back' }, depthStencil: CASTER,
  });
  const [skinShadow, hairShadow, skin, patterned, eye, hair] = await Promise.all([cast('animal skin shadow', false), cast('animal hair shadow', true), make('animal skin', 'skin', false), make('animal skin with a pattern', 'skin', true), make('animal eye', 'eye', false), make('animal hair', 'hair', false)]);
  return { fur: await fur, mouth: await mouth, skin, patterned, eye, hair, skinShadow, hairShadow, bones };
}

/** One animal in the world. Its number is its place in the list of all bones. */
export class Actor {
  parts: PackedPart[] = [];
  /** Only an animal with a face has short fur and a mouth. */
  private readonly hasFace: boolean;
  private readonly pose: Pose;

  constructor(pose: Pose, hasFace: boolean) {
    this.hasFace = hasFace;
    if (pose.bones.length > FACE_BONE) throw new Error(`An actor has room for ${FACE_BONE} bones, and this one has ${pose.bones.length}.`);
    this.pose = pose;
  }

  get coat(): PackedPart | undefined { return this.hasFace ? this.parts.find(({ name }) => name === 'coat') : undefined; }

  /** Metres from the camera. */
  far = 0;
  /** Layers of its short fur, 0 where that is not seen any more: beyond FUR_ENDS all layers are clear. */
  get layers(): number { return this.far > FUR_ENDS ? 0 : layersAt(this.far); }
  write(bones: Float32Array, number: number): void {
    const start = actorStart(number);
    this.pose.write(bones, start);
    // The place after the numbers of the face, see `writeFace`.
    if (this.hasFace) bones[start + FACE_BONE * 12 + 20] = this.layers;
  }
}

/** Draws all animals. Their bones go to the card in one upload for each frame. */
export class Animals implements Drawing {
  readonly bones: Float32Array<ArrayBuffer>;
  /** Group 3: the land with its light. */
  world: GPUBindGroup | undefined;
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

  prepare(): void { this.device.queue.writeBuffer(this.buffer, 0, this.bones); }

  cast(pass: GPURenderPassEncoder): void {
    const { skinShadow, hairShadow } = this.pipelines;
    this.bind(pass);
    this.show(pass, { skin: skinShadow, patterned: skinShadow, eye: skinShadow, hair: hairShadow });
  }

  draw(pass: GPURenderPassEncoder): void {
    this.bind(pass);
    // The fur comes before the skin below it, which is then painted only where it is seen.
    for (let number = 0; number < this.actors.length; number++) {
      const { coat, layers } = this.actors[number];
      if (!coat || layers === 0) continue;
      pass.setBindGroup(1, coat.group);
      pass.setPipeline(this.pipelines.mouth);
      pass.draw(MOUTH.corners, MOUTH.pieces, 0, number * 64);
      pass.setPipeline(this.pipelines.fur);
      if (!coat.indices) { pass.draw(coat.count, Math.ceil(layers), 0, number * 64); continue; }
      pass.setIndexBuffer(coat.indices.buffer, coat.indices.format);
      pass.drawIndexed(coat.count, Math.ceil(layers), 0, 0, number * 64);
    }
    this.show(pass, this.pipelines);
  }

  private bind(pass: GPURenderPassEncoder): void {
    pass.setBindGroup(2, this.group);
    pass.setBindGroup(3, this.world!);
  }

  private show(pass: GPURenderPassEncoder, { skin, patterned, eye, hair }: Pick<AnimalPipelines, 'skin' | 'patterned' | 'eye' | 'hair'>): void {
    for (let number = 0; number < this.actors.length; number++) for (const part of this.actors[number].parts) {
      pass.setPipeline(part.hair ? hair : part.patterned ? patterned : part.name === 'eye' ? eye : skin);
      pass.setBindGroup(1, part.group);
      if (!part.indices) { pass.draw(part.count, 1, 0, number); continue; }
      pass.setIndexBuffer(part.indices.buffer, part.indices.format);
      pass.drawIndexed(part.count, 1, 0, 0, number);
    }
  }
}
