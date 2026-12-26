import type { Camera, Vec3 } from '../camera/camera.ts';
import { SCENE_FORMAT, type Gpu } from '../gpu/open-gpu.ts';
import { AIRED_WGSL, BEAMS_WGSL, CREASES_WGSL, LUMPS, OUTPUT_WGSL, SMALLER_WGSL } from './lens.wgsl.ts';

const HALOS = 4;
const MOVERS = 3;
const FLOATS = 16 + 4 + 4 + MOVERS * 8;
/** Seconds that the film is open for one picture. */
const OPEN = 1 / 150;
/** A longer time between two pictures is a cut: nothing is drawn out over it. */
const CUT = 0.3;

export interface LensPipelines { beams: GPURenderPipeline; creases: GPURenderPipeline; aired: GPURenderPipeline; smaller: GPURenderPipeline; output: GPURenderPipeline }
export interface Pictures { scene: GPUTexture; depth: GPUTexture }

export async function makeLensPipelines({ device, format }: Gpu, frame: GPUBindGroupLayout): Promise<LensPipelines> {
  const uniform: GPUBindGroupLayoutEntry = { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: {} };
  const depth: GPUBindGroupLayoutEntry = { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth', multisampled: true } };
  const picture = (binding: number): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.FRAGMENT, texture: {} });
  const sampler = (binding: number): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.FRAGMENT, sampler: {} });
  const make = (label: string, code: string, { entries, into }: { entries: GPUBindGroupLayoutEntry[]; into: GPUTextureFormat }) => {
    const module = device.createShaderModule({ label, code });
    return device.createRenderPipelineAsync({
      label, layout: device.createPipelineLayout({ label, bindGroupLayouts: [frame, device.createBindGroupLayout({ label, entries })] }),
      vertex: { module, entryPoint: 'cover' }, fragment: { module, entryPoint: label, targets: [{ format: into }] },
    });
  };
  const [beams, creases, aired, smaller, output] = await Promise.all([
    make('beams', BEAMS_WGSL, { entries: [uniform, depth, { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '3d' } }, sampler(3)], into: SCENE_FORMAT }),
    make('creases', CREASES_WGSL, { entries: [uniform, depth], into: SCENE_FORMAT }),
    make('aired', AIRED_WGSL, { entries: [uniform, depth, picture(2), picture(3), sampler(4), picture(5)], into: SCENE_FORMAT }),
    make('smaller', SMALLER_WGSL, { entries: [picture(0), sampler(1)], into: SCENE_FORMAT }),
    make('output', OUTPUT_WGSL, { entries: [uniform, picture(1), picture(2), sampler(3)], into: format }),
  ]);
  return { beams, creases, aired, smaller, output };
}

/** The corners of the noise of the mist: even numbers without order, and the same in each game. */
function makeLumps(device: GPUDevice): GPUTexture {
  const texture = device.createTexture({ label: 'mist', dimension: '3d', format: 'r8unorm', size: [LUMPS, LUMPS, LUMPS], usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const corners = new Uint8Array(LUMPS ** 3);
  let number = 0x9e3779b9;
  for (let i = 0; i < corners.length; i++) {
    number ^= number << 13; number ^= number >>> 17; number ^= number << 5;
    corners[i] = number >>> 24;
  }
  device.queue.writeTexture({ texture }, corners, { bytesPerRow: LUMPS, rowsPerImage: LUMPS }, [LUMPS, LUMPS, LUMPS]);
  return texture;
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
  private readonly mixing: GPUSampler;
  private readonly lumps: GPUTextureView;
  private textures: GPUTexture[] = [];
  private passes: Pass[] = [];
  private outputGroup: GPUBindGroup | undefined;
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
    this.mixing = device.createSampler({ label: 'mist', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
    this.lumps = makeLumps(device).createView();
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
    const make = (label: string, part: number, mipLevelCount = 1) => {
      const size = [Math.max(Math.ceil(scene.width / part), 1), Math.max(Math.ceil(scene.height / part), 1)];
      return device.createTexture({ label, size, format: SCENE_FORMAT, usage, mipLevelCount: Math.min(mipLevelCount, 1 + Math.floor(Math.log2(Math.max(...size)))) });
    };
    const [beams, creases, aired, halo] = [make('beams', 2), make('creases', 2), make('aired', 1), make('halo', 4, HALOS)];
    this.textures = [beams, creases, aired, halo];
    const uniform: GPUBindGroupEntry = { binding: 0, resource: { buffer: this.buffer } };
    const pass = (pipeline: GPURenderPipeline, view: GPUTextureView, entries: GPUBindGroupEntry[]): Pass => ({
      pipeline, group: device.createBindGroup({ label: pipeline.label, layout: pipeline.getBindGroupLayout(1), entries }),
      pass: { label: pipeline.label, colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] },
    });
    const depths = { binding: 1, resource: depth.createView() };
    this.passes = [
      pass(pipelines.beams, beams.createView(), [uniform, depths, { binding: 2, resource: this.lumps }, { binding: 3, resource: this.mixing }]),
      pass(pipelines.creases, creases.createView(), [uniform, depths]),
      pass(pipelines.aired, aired.createView(), [uniform, depths, { binding: 2, resource: scene.createView() }, { binding: 3, resource: beams.createView() }, { binding: 4, resource: sampler }, { binding: 5, resource: creases.createView() }]),
    ];
    for (let level = 0; level < halo.mipLevelCount; level++) {
      const larger = level === 0 ? aired.createView() : halo.createView({ baseMipLevel: level - 1, mipLevelCount: 1 });
      this.passes.push(pass(pipelines.smaller, halo.createView({ baseMipLevel: level, mipLevelCount: 1 }), [{ binding: 0, resource: larger }, { binding: 1, resource: sampler }]));
    }
    this.outputGroup = device.createBindGroup({
      label: 'output', layout: pipelines.output.getBindGroupLayout(1),
      entries: [uniform, { binding: 1, resource: aired.createView() }, { binding: 2, resource: halo.createView() }, { binding: 3, resource: sampler }],
    });
  }

  /** Before the passes of a picture. `view`: the uniform of this picture, see `Camera.writeView`. */
  write({ position }: Camera, view: Float32Array, seconds: number): void {
    const { numbers, eye } = this;
    // The same moment again gives the same picture.
    if (seconds !== this.seconds) {
      const passed = seconds - this.seconds;
      const open = passed > 0 && passed < CUT ? OPEN / passed : 0;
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
    }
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

  /** From the scene picture to the screen. */
  draw(encoder: GPUCommandEncoder, frame: GPUBindGroup, screen: GPURenderPassDescriptor): void {
    for (const { pass, pipeline, group } of this.passes) this.cover(encoder.beginRenderPass(pass), pipeline, [frame, group]);
    this.cover(encoder.beginRenderPass(screen), this.pipelines.output, [frame, this.outputGroup!]);
  }

  private cover(pass: GPURenderPassEncoder, pipeline: GPURenderPipeline, groups: readonly GPUBindGroup[]): void {
    pass.setPipeline(pipeline);
    for (const [k, group] of groups.entries()) pass.setBindGroup(k, group);
    pass.draw(3);
    pass.end();
  }
}
