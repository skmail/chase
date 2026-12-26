import { VIEW_FLOATS, type Camera } from '../camera/camera.ts';
import { SCENE_FORMAT, type Gpu } from '../gpu/open-gpu.ts';
import { CASCADES, SCENE_CLEAR, SCENE_DEPTH, SCENE_SAMPLES, SHADOW_DEPTH, type Drawing } from './drawing.ts';
import { LOOK_FLOATS } from './look.ts';
import { makeNoise, type Noise } from './noise.ts';
import { Lens, makeLensPipelines, type LensPipelines } from './lens.ts';
import { BOUNDED, makeBoundsPipelines, ShadowBounds } from './shadow-bounds.ts';
import { SKY_WGSL } from './sky.wgsl.ts';
import { SHADOW_SIZE, SunView } from './sun-view.ts';

/** A target that lives only inside one pass needs no memory on a card that draws in tiles. An older browser does not know the flag. */
const IN_PASS = (GPUTextureUsage as { TRANSIENT_ATTACHMENT?: number }).TRANSIENT_ATTACHMENT ?? 0;

const LIGHT_PASS: GPUComputePassDescriptor = { label: 'light' };

interface Pipelines { sky: GPURenderPipeline; lens: LensPipelines; bounds: GPUComputePipeline[] }

function makeFrameLayout(device: GPUDevice): GPUBindGroupLayout {
  const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT | GPUShaderStage.COMPUTE;
  return device.createBindGroupLayout({
    label: 'frame', entries: [
      { binding: 0, visibility, buffer: {} }, { binding: 1, visibility, buffer: {} },
      { binding: 2, visibility, texture: { sampleType: 'depth', viewDimension: '2d-array' } },
      { binding: 3, visibility, sampler: { type: 'comparison' } },
      { binding: 4, visibility, texture: { viewDimension: '3d' } }, { binding: 5, visibility, sampler: {} },
      { binding: 6, visibility, texture: { sampleType: 'unfilterable-float', viewDimension: '2d-array' } },
    ],
  });
}

async function makePipelines(gpu: Gpu, frame: GPUBindGroupLayout): Promise<Pipelines> {
  const { device } = gpu;
  const module = device.createShaderModule({ label: 'sky', code: SKY_WGSL });
  const [sky, lens, bounds] = await Promise.all([
    device.createRenderPipelineAsync({
      label: 'sky', layout: device.createPipelineLayout({ label: 'sky', bindGroupLayouts: [frame] }),
      vertex: { module, entryPoint: 'cover' }, fragment: { module, entryPoint: 'sky', targets: [{ format: SCENE_FORMAT }] },
      // After everything solid, and only where nothing covers it.
      depthStencil: { format: SCENE_DEPTH, depthWriteEnabled: false, depthCompare: 'equal' }, multisample: { count: SCENE_SAMPLES },
    }),
    makeLensPipelines(gpu, frame), makeBoundsPipelines(device, frame),
  ]);
  return { sky, lens, bounds };
}

/** The shadow pictures, and a frame group for each of them with the sun as the camera. */
class Shadows {
  readonly passes: GPURenderPassDescriptor[] = [];
  readonly groups: GPUBindGroup[] = [];
  readonly pictures: GPUTextureView;
  readonly sampler: GPUSampler;
  readonly bounds: ShadowBounds;
  readonly sun = new SunView();
  private readonly buffers: GPUBuffer[] = [];
  private readonly own: Float32Array<ArrayBuffer>[] = [];

  constructor(device: GPUDevice, layout: GPUBindGroupLayout, { look, noise, bounds }: { look: GPUBuffer; noise: Noise; bounds: readonly GPUComputePipeline[] }) {
    const { RENDER_ATTACHMENT, TEXTURE_BINDING } = GPUTextureUsage;
    const texture = device.createTexture({ label: 'shadows', size: [SHADOW_SIZE, SHADOW_SIZE, CASCADES], format: SHADOW_DEPTH, usage: RENDER_ATTACHMENT | TEXTURE_BINDING });
    // A pass cannot read the picture that it draws, so the sun gets empty ones.
    const none = device.createTexture({ label: 'no shadow bounds', size: [1, 1, BOUNDED], format: 'rg32float', usage: TEXTURE_BINDING }).createView({ dimension: '2d-array' });
    const empty = device.createTexture({ label: 'no shadow', size: [1, 1, CASCADES], format: SHADOW_DEPTH, usage: TEXTURE_BINDING }).createView({ dimension: '2d-array' });
    this.pictures = texture.createView({ dimension: '2d-array' });
    this.bounds = new ShadowBounds(device, bounds, this.pictures);
    this.sampler = device.createSampler({ label: 'shadow', compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });
    for (let c = 0; c < CASCADES; c++) {
      const buffer = device.createBuffer({ label: `sun view ${c}`, size: VIEW_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      this.buffers.push(buffer);
      this.own.push(new Float32Array(VIEW_FLOATS));
      this.groups.push(device.createBindGroup({ label: `sun view ${c}`, layout, entries: [{ binding: 0, resource: { buffer } }, { binding: 1, resource: { buffer: look } }, { binding: 2, resource: empty }, { binding: 3, resource: this.sampler }, { binding: 4, resource: noise.texture }, { binding: 5, resource: noise.sampler }, { binding: 6, resource: none }] }));
      this.passes.push({
        label: `shadow ${c}`, colorAttachments: [],
        depthStencilAttachment: { view: texture.createView({ dimension: '2d', baseArrayLayer: c, arrayLayerCount: 1 }), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
      });
    }
  }

  /** The view of each cascade is that of the camera, with the matrix of the sun in the place of the projection. */
  write(device: GPUDevice, view: Float32Array): void {
    for (let c = 0; c < CASCADES; c++) {
      const own = this.own[c];
      own.set(view);
      for (let k = 0; k < 16; k++) own[12 + k] = this.sun.matrices[c * 16 + k];
      device.queue.writeBuffer(this.buffers[c], 0, own);
    }
  }
}

/** Draws one frame: shadows, the drawings and the sky in HDR, then the way through the lens to the canvas. One encoder and one submit for each frame. */
export class Renderer {
  /** The light of this frame, see `writeLook`. The game fills it. */
  readonly look = new Float32Array(LOOK_FLOATS);
  readonly shadows: Shadows;
  readonly lens: Lens;
  private readonly canvas: HTMLCanvasElement;
  private readonly gpu: Gpu;
  /** Group 0 of each drawing. */
  readonly frameLayout: GPUBindGroupLayout;
  private readonly pipelines: Pipelines;
  private readonly drawings: Drawing[] = [];
  private readonly view = new Float32Array(VIEW_FLOATS);
  private readonly viewBuffer: GPUBuffer;
  private readonly lookBuffer: GPUBuffer;
  readonly frameGroup: GPUBindGroup;
  private sceneTexture: GPUTexture | undefined;
  private sampleTexture: GPUTexture | undefined;
  private depthTexture: GPUTexture | undefined;
  private wanted: [width: number, height: number];
  // Made once and changed in place, so that a frame allocates no descriptors.
  // The samples live only inside the pass: it keeps their average.
  private readonly sceneTarget: GPURenderPassColorAttachment = { view: undefined as unknown as GPUTextureView, clearValue: SCENE_CLEAR, loadOp: 'clear', storeOp: 'discard' };
  private readonly depthTarget: GPURenderPassDepthStencilAttachment = { view: undefined as unknown as GPUTextureView, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' };
  private readonly screenTarget: GPURenderPassColorAttachment = { view: undefined as unknown as GPUTextureView, loadOp: 'clear', storeOp: 'store' };
  private readonly scenePass: GPURenderPassDescriptor = { label: 'scene', colorAttachments: [this.sceneTarget], depthStencilAttachment: this.depthTarget };
  private readonly outputPass: GPURenderPassDescriptor = { label: 'output', colorAttachments: [this.screenTarget] };
  private readonly submission: GPUCommandBuffer[] = [];

  private constructor(canvas: HTMLCanvasElement, gpu: Gpu, frameLayout: GPUBindGroupLayout, pipelines: Pipelines) {
    this.canvas = canvas;
    this.gpu = gpu;
    this.frameLayout = frameLayout;
    this.pipelines = pipelines;
    const { device } = gpu;
    const usage = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST;
    this.viewBuffer = device.createBuffer({ label: 'view', size: VIEW_FLOATS * 4, usage });
    this.lookBuffer = device.createBuffer({ label: 'look', size: LOOK_FLOATS * 4, usage });
    const noise = makeNoise(device);
    this.shadows = new Shadows(device, frameLayout, { look: this.lookBuffer, noise, bounds: pipelines.bounds });
    this.lens = new Lens(device, pipelines.lens);
    this.frameGroup = device.createBindGroup({
      label: 'frame', layout: frameLayout,
      entries: [{ binding: 0, resource: { buffer: this.viewBuffer } }, { binding: 1, resource: { buffer: this.lookBuffer } }, { binding: 2, resource: this.shadows.pictures }, { binding: 3, resource: this.shadows.sampler }, { binding: 4, resource: noise.texture }, { binding: 5, resource: noise.sampler }, { binding: 6, resource: this.shadows.bounds.picture }],
    });
    this.wanted = [Math.round(canvas.clientWidth * devicePixelRatio), Math.round(canvas.clientHeight * devicePixelRatio)];
    this.followSize();
  }

  static async create(canvas: HTMLCanvasElement, gpu: Gpu): Promise<Renderer> {
    const layout = makeFrameLayout(gpu.device);
    return new Renderer(canvas, gpu, layout, await makePipelines(gpu, layout));
  }

  /** Width of the next picture for each height. */
  get aspect(): number { return this.wanted[0] / Math.max(this.wanted[1], 1); }

  /** Drawings come in the order in which they were added. Add what covers much of the picture first. */
  add(...drawings: Drawing[]): void {
    this.drawings.push(...drawings);
  }

  draw(camera: Camera, seconds: number): void {
    const { device, context } = this.gpu;
    this.fitSize();
    this.writeFrame(camera, seconds);
    const encoder = device.createCommandEncoder({ label: 'frame' });
    for (const drawing of this.drawings) drawing.prepare?.(encoder);
    for (let c = 0; c < CASCADES; c++) {
      const shadow = encoder.beginRenderPass(this.shadows.passes[c]);
      shadow.setBindGroup(0, this.shadows.groups[c]);
      for (const drawing of this.drawings) drawing.cast?.(shadow, c);
      shadow.end();
    }
    this.shadows.bounds.measure(encoder, this.shadows.groups[0]);
    const light = encoder.beginComputePass(LIGHT_PASS);
    light.setBindGroup(0, this.frameGroup);
    for (const drawing of this.drawings) drawing.light?.(light);
    light.end();
    const scene = encoder.beginRenderPass(this.scenePass);
    scene.setBindGroup(0, this.frameGroup);
    for (const drawing of this.drawings) drawing.draw(scene);
    scene.setPipeline(this.pipelines.sky);
    scene.draw(3);
    scene.end();

    this.screenTarget.view = context.getCurrentTexture().createView();
    this.lens.draw(encoder, this.frameGroup, this.outputPass);

    this.submission[0] = encoder.finish();
    device.queue.submit(this.submission);
  }

  private writeFrame(camera: Camera, seconds: number): void {
    const { view, look, shadows, gpu: { device } } = this;
    camera.writeView(view, this.canvas.width / this.canvas.height, seconds);
    shadows.sun.aim(camera, look);
    view.set(shadows.sun.matrices, 32);
    device.queue.writeBuffer(this.lookBuffer, 0, look);
    shadows.write(device, view);
    this.lens.write(camera, view, seconds);
    // The picture looks through another part of its points each time, see STEADY_WGSL. Only the projection moves: rays and shadows stay.
    const { aside } = this.lens;
    for (let k = 0; k < 3; k++) {
      view[12 + k * 4] += (aside[0] * 2 / this.canvas.width) * view[15 + k * 4];
      view[13 + k * 4] += (aside[1] * 2 / this.canvas.height) * view[15 + k * 4];
    }
    device.queue.writeBuffer(this.viewBuffer, 0, view);
  }

  /** The browser reports the exact pixels of the canvas. Rounded CSS sizes can be one pixel off, which blurs the whole picture. Safari knows only the CSS size, and there the pixels of a phone are a whole multiple of it. */
  private followSize(): void {
    const isExact = 'devicePixelContentBoxSize' in ResizeObserverEntry.prototype;
    new ResizeObserver(([entry]) => {
      const [box] = isExact ? entry.devicePixelContentBoxSize : entry.contentBoxSize;
      const scale = isExact ? 1 : devicePixelRatio;
      this.wanted = [Math.round(box.inlineSize * scale), Math.round(box.blockSize * scale)];
    }).observe(this.canvas, { box: isExact ? 'device-pixel-content-box' : 'content-box' });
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
    for (const old of [this.sceneTexture, this.sampleTexture, this.depthTexture]) old?.destroy();
    const { RENDER_ATTACHMENT, TEXTURE_BINDING } = GPUTextureUsage;
    this.sceneTexture = device.createTexture({ label: 'scene picture', size: [width, height], format: SCENE_FORMAT, usage: RENDER_ATTACHMENT | TEXTURE_BINDING });
    this.sampleTexture = device.createTexture({ label: 'scene samples', size: [width, height], format: SCENE_FORMAT, sampleCount: SCENE_SAMPLES, usage: RENDER_ATTACHMENT | IN_PASS });
    this.depthTexture = device.createTexture({ label: 'scene depth', size: [width, height], format: SCENE_DEPTH, sampleCount: SCENE_SAMPLES, usage: RENDER_ATTACHMENT | TEXTURE_BINDING });
    const picture = this.sceneTexture.createView();
    this.sceneTarget.view = this.sampleTexture.createView();
    this.sceneTarget.resolveTarget = picture;
    this.depthTarget.view = this.depthTexture.createView();
    this.lens.fit({ scene: this.sceneTexture, depth: this.depthTexture });
  }
}
