import type { Camera } from '../camera/camera.ts';
import { SCENE_FORMAT, type Gpu } from '../gpu/open-gpu.ts';
import { LOOK_FLOATS, packLook, type Look } from './look.ts';
import { OUTPUT_WGSL } from './output.wgsl.ts';
import { SKY_WGSL } from './sky.wgsl.ts';

const VIEW_FLOATS = 12;

interface Pipelines { sky: GPURenderPipeline; output: GPURenderPipeline }
interface Layouts { frame: GPUBindGroupLayout; scene: GPUBindGroupLayout }

function makeLayouts(device: GPUDevice): Layouts {
  const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  return {
    frame: device.createBindGroupLayout({ label: 'frame', entries: [{ binding: 0, visibility, buffer: {} }, { binding: 1, visibility, buffer: {} }] }),
    scene: device.createBindGroupLayout({ label: 'scene picture', entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } }] }),
  };
}

async function makePipelines({ device, format }: Gpu, { frame, scene }: Layouts): Promise<Pipelines> {
  const make = (label: string, code: string, target: GPUTextureFormat, bindGroupLayouts: GPUBindGroupLayout[]) => {
    const module = device.createShaderModule({ label, code });
    return device.createRenderPipelineAsync({
      label,
      layout: device.createPipelineLayout({ label, bindGroupLayouts }),
      vertex: { module, entryPoint: 'cover' },
      fragment: { module, entryPoint: label, targets: [{ format: target }] },
    });
  };
  const [sky, output] = await Promise.all([make('sky', SKY_WGSL, SCENE_FORMAT, [frame]), make('output', OUTPUT_WGSL, format, [frame, scene])]);
  return { sky, output };
}

/** Draws one frame: the scene in HDR, then the output pass to the canvas. One encoder, one submit and one upload for each frame. */
export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly gpu: Gpu;
  private readonly layouts: Layouts;
  private readonly pipelines: Pipelines;
  private readonly rays = new Float32Array(VIEW_FLOATS);
  private readonly viewBuffer: GPUBuffer;
  private readonly lookBuffer: GPUBuffer;
  private readonly frameGroup: GPUBindGroup;
  private sceneTexture: GPUTexture | undefined;
  private sceneGroup: GPUBindGroup | undefined;
  private wanted: [width: number, height: number];
  // Made once and changed in place, so that a frame allocates no descriptors.
  private readonly sceneTarget: GPURenderPassColorAttachment = { view: undefined as unknown as GPUTextureView, loadOp: 'clear', storeOp: 'store' };
  private readonly screenTarget: GPURenderPassColorAttachment = { view: undefined as unknown as GPUTextureView, loadOp: 'clear', storeOp: 'store' };
  private readonly scenePass: GPURenderPassDescriptor = { label: 'scene', colorAttachments: [this.sceneTarget] };
  private readonly outputPass: GPURenderPassDescriptor = { label: 'output', colorAttachments: [this.screenTarget] };
  private readonly submission: GPUCommandBuffer[] = [];

  private constructor(canvas: HTMLCanvasElement, gpu: Gpu, layouts: Layouts, pipelines: Pipelines) {
    this.canvas = canvas;
    this.gpu = gpu;
    this.layouts = layouts;
    this.pipelines = pipelines;
    const { device } = gpu;
    const usage = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST;
    this.viewBuffer = device.createBuffer({ label: 'view', size: VIEW_FLOATS * 4, usage });
    this.lookBuffer = device.createBuffer({ label: 'look', size: LOOK_FLOATS * 4, usage });
    this.frameGroup = device.createBindGroup({ label: 'frame', layout: layouts.frame, entries: [{ binding: 0, resource: { buffer: this.viewBuffer } }, { binding: 1, resource: { buffer: this.lookBuffer } }] });
    this.wanted = [Math.round(canvas.clientWidth * devicePixelRatio), Math.round(canvas.clientHeight * devicePixelRatio)];
    this.followSize();
  }

  static async create(canvas: HTMLCanvasElement, gpu: Gpu): Promise<Renderer> {
    const layouts = makeLayouts(gpu.device);
    return new Renderer(canvas, gpu, layouts, await makePipelines(gpu, layouts));
  }

  setLook(look: Look): void {
    this.gpu.device.queue.writeBuffer(this.lookBuffer, 0, packLook(look));
  }

  draw(camera: Camera): void {
    const { device, context } = this.gpu;
    this.fitSize();
    camera.writeRays(this.rays, this.canvas.width / this.canvas.height);
    device.queue.writeBuffer(this.viewBuffer, 0, this.rays);

    const encoder = device.createCommandEncoder({ label: 'frame' });
    const scene = encoder.beginRenderPass(this.scenePass);
    scene.setBindGroup(0, this.frameGroup);
    scene.setPipeline(this.pipelines.sky);
    scene.draw(3);
    scene.end();

    this.screenTarget.view = context.getCurrentTexture().createView();
    const output = encoder.beginRenderPass(this.outputPass);
    output.setBindGroup(0, this.frameGroup);
    output.setBindGroup(1, this.sceneGroup!);
    output.setPipeline(this.pipelines.output);
    output.draw(3);
    output.end();

    this.submission[0] = encoder.finish();
    device.queue.submit(this.submission);
  }

  /** The browser reports the exact pixels of the canvas. Rounded CSS sizes can be one pixel off, which blurs the whole picture. */
  private followSize(): void {
    new ResizeObserver(([entry]) => {
      const box = entry.devicePixelContentBoxSize[0];
      this.wanted = [box.inlineSize, box.blockSize];
    }).observe(this.canvas, { box: 'device-pixel-content-box' });
  }

  /** Makes the targets again, only when the size of the canvas changed. */
  private fitSize(): void {
    const { device } = this.gpu;
    const limit = device.limits.maxTextureDimension2D;
    const width = Math.min(Math.max(this.wanted[0], 1), limit);
    const height = Math.min(Math.max(this.wanted[1], 1), limit);
    if (this.sceneTexture?.width === width && this.sceneTexture.height === height) return;
    this.canvas.width = width;
    this.canvas.height = height;
    this.sceneTexture?.destroy();
    this.sceneTexture = device.createTexture({ label: 'scene picture', size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    this.sceneTarget.view = this.sceneTexture.createView();
    this.sceneGroup = device.createBindGroup({ label: 'scene picture', layout: this.layouts.scene, entries: [{ binding: 0, resource: this.sceneTarget.view }] });
  }
}
