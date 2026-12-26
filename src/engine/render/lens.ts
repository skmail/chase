import type { Camera, Vec3 } from '../camera/camera.ts';
import { SCENE_FORMAT, type Gpu } from '../gpu/open-gpu.ts';
import { AIRED_WGSL, DISTANCES_WGSL, EVENED_WGSL, OUTPUT_WGSL, SHADES_WGSL, SMALLER_WGSL, STEADY_WGSL, VEIL_WGSL } from './lens.wgsl.ts';

const HALOS = 4;
const MOVERS = 3;
const FLOATS = 16 + 4 + 4 + MOVERS * 8;
/** Seconds that the film is open for one picture. */
const OPEN = 1 / 150;
/** A longer time between two pictures is a cut: nothing is drawn out over it. */
const CUT = 0.3;

/** Places in a point that are looked through, one in each picture. */
const LOOKS = 16;
/** Halton: numbers from 0 to 1 that fill the space evenly, whenever one stops. */
function spreadOut(index: number, base: number): number {
  let [sum, part] = [0, 1];
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    part /= base;
    sum += part * (i % base);
  }
  return sum;
}

type Name = 'distances' | 'shades' | 'evened' | 'aired' | 'steady' | 'smaller' | 'veil' | 'output';
export type LensPipelines = Record<Name, GPURenderPipeline>;
/** The distances need more steps than a number of 16 bits has. */
const DISTANCE: GPUTextureFormat = 'r32float';
export interface Pictures { scene: GPUTexture; depth: GPUTexture }

export async function makeLensPipelines({ device, format }: Gpu, frame: GPUBindGroupLayout): Promise<LensPipelines> {
  const uniform: GPUBindGroupLayoutEntry = { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: {} };
  const depth = (binding: number): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth', multisampled: true } });
  const distance = (binding: number): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } });
  const picture = (binding: number): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.FRAGMENT, texture: {} });
  const sampler = (binding: number): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.FRAGMENT, sampler: {} });
  const make = (label: string, code: string, { entries, into }: { entries: GPUBindGroupLayoutEntry[]; into: GPUTextureFormat }) => {
    const module = device.createShaderModule({ label, code });
    return device.createRenderPipelineAsync({
      label, layout: device.createPipelineLayout({ label, bindGroupLayouts: [frame, device.createBindGroupLayout({ label, entries })] }),
      vertex: { module, entryPoint: 'cover' }, fragment: { module, entryPoint: label, targets: [{ format: into }] },
    });
  };
  const [distances, shades, evened, aired, steady, smaller, veil, output] = await Promise.all([
    make('distances', DISTANCES_WGSL, { entries: [depth(0)], into: DISTANCE }),
    make('shades', SHADES_WGSL, { entries: [distance(0)], into: SCENE_FORMAT }),
    make('evened', EVENED_WGSL, { entries: [distance(0), picture(1)], into: SCENE_FORMAT }),
    make('aired', AIRED_WGSL, { entries: [uniform, depth(1), picture(2), picture(3), sampler(4), distance(5)], into: SCENE_FORMAT }),
    make('steady', STEADY_WGSL, { entries: [uniform, picture(1), picture(2), sampler(3)], into: SCENE_FORMAT }),
    make('smaller', SMALLER_WGSL, { entries: [picture(0), sampler(1)], into: SCENE_FORMAT }),
    make('veil', VEIL_WGSL, { entries: [picture(0), sampler(1)], into: SCENE_FORMAT }),
    make('output', OUTPUT_WGSL, { entries: [uniform, picture(1), picture(2), sampler(3)], into: format }),
  ]);
  return { distances, shades, evened, aired, steady, smaller, veil, output };
}

interface Pass { pass: GPURenderPassDescriptor; pipeline: GPURenderPipeline; group: GPUBindGroup }

/** The way of the light from the scene to the film: beams in the air, mirrors on water, blur of motion and focus, halo, and the print. */
export class Lens {
  /** Everything between these two distances is sharp, in metres. */
  near = 1;
  far = 100;
  /** The height of still water in the world. */
  water = 0;
  private readonly device: GPUDevice;
  private readonly pipelines: LensPipelines;
  private readonly numbers = new Float32Array(FLOATS);
  private readonly buffer: GPUBuffer;
  private readonly sampler: GPUSampler;
  private textures: GPUTexture[] = [];
  /** The passes of a picture, and the group of the last one. Two of each: a picture reads what the one before it wrote. */
  private ways: { passes: Pass[]; output: GPUBindGroup }[] = [];
  private turn = 0;
  /** Pictures since the last cut. */
  private count = 0;
  /** Where in a point this picture looks, in points from its middle. */
  readonly aside: [x: number, y: number] = [0, 0];
  private seconds = Number.NaN;
  private readonly eye: Vec3 = [0, 0, 0];
  private readonly projection = new Float32Array(16);
  /** Where the movers were in the last picture, in the world. */
  private readonly places: readonly Vec3[] = Array.from({ length: MOVERS }, () => [0, 0, 0]);
  private readonly now: readonly { place: Vec3; radius: number; floor: number }[] = Array.from({ length: MOVERS }, () => ({ place: [0, 0, 0], radius: 0, floor: 0 }));

  constructor(device: GPUDevice, pipelines: LensPipelines) {
    this.device = device;
    this.pipelines = pipelines;
    this.buffer = device.createBuffer({ label: 'lens', size: FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.sampler = device.createSampler({ label: 'lens', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'nearest' });
  }

  /** Something that runs with the camera and stays sharp while the land flies by. `floor`: the ground below it. */
  follow(index: number, { place, radius, floor }: { place: Readonly<Vec3>; radius: number; floor: number }): void {
    const now = this.now[index];
    for (let k = 0; k < 3; k++) now.place[k] = place[k];
    now.radius = radius;
    now.floor = floor;
  }

  /** Call when the size of the picture changes. */
  fit({ scene, depth }: Pictures): void {
    const { device, pipelines, sampler } = this;
    for (const old of this.textures) old.destroy();
    const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
    const make = (label: string, part: number, { mipLevelCount = 1, format = SCENE_FORMAT }: { mipLevelCount?: number; format?: GPUTextureFormat } = {}) => {
      const size = [Math.max(Math.ceil(scene.width / part), 1), Math.max(Math.ceil(scene.height / part), 1)];
      return device.createTexture({ label, size, format, usage, mipLevelCount: Math.min(mipLevelCount, 1 + Math.floor(Math.log2(Math.max(...size)))) });
    };
    const [distances, shades, evened, aired, halo, veil] = [make('distances', 2, { format: DISTANCE }), make('shades', 2), make('evened', 2), make('aired', 1), make('halo', 4, { mipLevelCount: HALOS }), make('veil', 4)];
    const steady = [make('steady 0', 1), make('steady 1', 1)];
    this.textures = [distances, shades, evened, aired, halo, veil, ...steady];
    this.count = 0;
    const uniform: GPUBindingResource = { buffer: this.buffer };
    const pass = (pipeline: GPURenderPipeline, view: GPUTextureView, resources: GPUBindingResource[]): Pass => ({
      pipeline, group: device.createBindGroup({ label: pipeline.label, layout: pipeline.getBindGroupLayout(1), entries: resources.map((resource, binding) => ({ binding, resource })) }),
      pass: { label: pipeline.label, colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] },
    });
    const [depths, far] = [depth.createView(), distances.createView()];
    const first = [
      pass(pipelines.distances, far, [depths]),
      pass(pipelines.shades, shades.createView(), [far]),
      pass(pipelines.evened, evened.createView(), [far, shades.createView()]),
      pass(pipelines.aired, aired.createView(), [uniform, depths, scene.createView(), evened.createView(), sampler, far]),
    ];
    this.ways = steady.map((into, turn) => {
      const passes = [...first, pass(pipelines.steady, into.createView(), [uniform, aired.createView(), steady[1 - turn].createView(), sampler])];
      for (let level = 0; level < halo.mipLevelCount; level++) {
        const larger = level === 0 ? into.createView() : halo.createView({ baseMipLevel: level - 1, mipLevelCount: 1 });
        passes.push(pass(pipelines.smaller, halo.createView({ baseMipLevel: level, mipLevelCount: 1 }), [larger, sampler]));
      }
      passes.push(pass(pipelines.veil, veil.createView(), [halo.createView(), sampler]));
      const output = device.createBindGroup({
        label: 'output', layout: pipelines.output.getBindGroupLayout(1),
        entries: [uniform, into.createView(), veil.createView(), sampler].map((resource, binding) => ({ binding, resource })),
      });
      return { passes, output };
    });
  }

  /** Before the passes of a picture. `view`: the uniform of this picture, see `Camera.writeView`. */
  write({ position }: Camera, view: Float32Array, seconds: number): void {
    const { numbers, eye } = this;
    // The same moment again gives the same picture.
    if (seconds !== this.seconds) {
      const passed = seconds - this.seconds;
      const open = passed > 0 && passed < CUT ? OPEN / passed : 0;
      this.count = open > 0 ? this.count + 1 : 0;
      numbers.set(this.projection, 0);
      for (let k = 0; k < 3; k++) numbers[16 + k] = open > 0 ? position[k] - eye[k] : 0;
      numbers[19] = open;
      for (let i = 0; i < MOVERS; i++) {
        for (let k = 0; k < 3; k++) {
          numbers[28 + i * 8 + k] = open > 0 ? this.now[i].place[k] - this.places[i][k] : 0;
          this.places[i][k] = this.now[i].place[k];
        }
      }
      for (let k = 0; k < 16; k++) this.projection[k] = view[12 + k];
      for (let k = 0; k < 3; k++) eye[k] = position[k];
      this.seconds = seconds;
    } else this.count = 0;
    this.lookAside();
    numbers[20] = this.near;
    numbers[21] = this.far;
    numbers[22] = this.water - position[1];
    for (let i = 0; i < MOVERS; i++) {
      const { place, radius, floor } = this.now[i];
      for (let k = 0; k < 3; k++) numbers[24 + i * 8 + k] = place[k] - position[k];
      numbers[27 + i * 8] = radius;
      numbers[31 + i * 8] = floor - position[1];
    }
    this.device.queue.writeBuffer(this.buffer, 0, numbers);
  }

  /** Each picture looks through another place in its points. The first one after a cut stands alone, and looks through the middle. */
  private lookAside(): void {
    const { numbers, count, aside } = this;
    this.turn = 1 - this.turn;
    numbers[23] = count > 0 ? 1 : 0;
    for (const [k, base] of [2, 3].entries()) aside[k] = count > 0 ? spreadOut((count % LOOKS) + 1, base) - 0.5 : 0;
  }

  /** From the scene picture to the screen. */
  draw(encoder: GPUCommandEncoder, frame: GPUBindGroup, screen: GPURenderPassDescriptor): void {
    const { passes, output } = this.ways[this.turn];
    for (const { pass, pipeline, group } of passes) this.cover(encoder.beginRenderPass(pass), pipeline, [frame, group]);
    this.cover(encoder.beginRenderPass(screen), this.pipelines.output, [frame, output]);
  }

  private cover(pass: GPURenderPassEncoder, pipeline: GPURenderPipeline, groups: readonly GPUBindGroup[]): void {
    pass.setPipeline(pipeline);
    for (const [k, group] of groups.entries()) pass.setBindGroup(k, group);
    pass.draw(3);
    pass.end();
  }
}
