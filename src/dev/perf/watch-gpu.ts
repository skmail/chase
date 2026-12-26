import type { FrameProfiler } from '../../engine/perf/frame-profiler.ts';

/** Bytes for each pixel. A format that is missing here stops the watch with its name, so that the list never lies. */
const PIXEL_BYTES: Partial<Record<GPUTextureFormat, number>> = {
  rgba16float: 8, rgba32float: 16, r32float: 4, rg32float: 8, r8unorm: 1, bgra8unorm: 4, rgba8unorm: 4, 'rgba8unorm-srgb': 4, depth32float: 4,
  'bc4-r-unorm': 0.5, 'bc5-rg-unorm': 1, 'bc7-rgba-unorm': 1, 'bc7-rgba-unorm-srgb': 1,
  'eac-r11unorm': 0.5, 'eac-rg11unorm': 1, 'astc-4x4-unorm': 1, 'astc-4x4-unorm-srgb': 1,
};
const { TRANSIENT_ATTACHMENT = 0 } = GPUTextureUsage as { TRANSIENT_ATTACHMENT?: number };

function bytesOf({ label, size, format, usage, mipLevelCount = 1, sampleCount = 1 }: GPUTextureDescriptor): number {
  const [width, height = 1, layers = 1] = Symbol.iterator in size ? [...size] : [size.width, size.height, size.depthOrArrayLayers];
  const pixel = PIXEL_BYTES[format];
  if (!pixel) throw new Error(`Texture '${label}': add ${format} to PIXEL_BYTES in src/dev/perf/watch-gpu.ts.`);
  // It lives in the tiles of the card.
  if (usage & TRANSIENT_ATTACHMENT) return 0;
  // A packed picture has blocks of 4 x 4 pixels, also in its smallest copies.
  const step = /^(bc|eac|astc)/.test(format) ? 4 : 1;
  const side = (length: number, level: number) => Math.ceil(Math.max(1, length >> level) / step) * step;
  let pixels = 0;
  for (let level = 0; level < mipLevelCount; level++) pixels += side(width, level) * side(height, level);
  return pixels * layers * pixel * sampleCount;
}

/**
 * Development only. Wraps the device before the first use: it lists GPU memory by label, and tells the profiler of compiles, uploads,
 * new memory and the time of the GPU. An object without a label is an error, because no report could name it.
 */
export class GpuWatch {
  private readonly held = new Map<string, { bytes: number; count: number }>();
  private readonly device: GPUDevice;
  private readonly profiler: FrameProfiler;
  private heap = 0;

  constructor(device: GPUDevice, profiler: FrameProfiler) {
    this.device = device;
    this.profiler = profiler;
    this.watchMemory();
    this.watchCompiles();
    this.watchQueue();
  }

  /** GPU memory by label, largest first. */
  text(): string {
    const rows = [...this.held].filter(([, { count }]) => count > 0).sort((a, b) => b[1].bytes - a[1].bytes);
    const total = rows.reduce((sum, [, { bytes }]) => sum + bytes, 0);
    return [`GPU memory: ${(total / 2 ** 20).toFixed(1)} MB`, ...rows.map(([label, { bytes, count }]) => `  ${(bytes / 2 ** 20).toFixed(2)} MB  ${label}${count > 1 ? ` x${count}` : ''}`)].join('\n');
  }

  private hold(kind: string, label: string | undefined, bytes: number, thing: GPUBuffer | GPUTexture): void {
    if (!label) throw new Error(`A GPU ${kind} has no label.`);
    const row = this.held.get(label) ?? { bytes: 0, count: 0 };
    this.held.set(label, row);
    row.bytes += bytes;
    row.count++;
    this.profiler.count('createdKB', bytes / 1024, label);
    const destroy = thing.destroy.bind(thing);
    let alive = true;
    thing.destroy = (): void => {
      if (alive) { row.bytes -= bytes; row.count--; }
      alive = false;
      destroy();
    };
  }

  private watchMemory(): void {
    const { device } = this;
    const createBuffer = device.createBuffer.bind(device);
    device.createBuffer = (of) => {
      const buffer = createBuffer(of);
      this.hold('buffer', of.label, of.size, buffer);
      return buffer;
    };
    const createTexture = device.createTexture.bind(device);
    device.createTexture = (of) => {
      const texture = createTexture(of);
      this.hold('texture', of.label, bytesOf(of), texture);
      return texture;
    };
  }

  /** Only the calls that block count as compiles: the asynchronous ones do not stall a frame. */
  private watchCompiles(): void {
    const { device, profiler } = this;
    const render = device.createRenderPipeline.bind(device);
    device.createRenderPipeline = (of) => { profiler.count('compiles', 1, of.label ?? 'no label'); return render(of); };
    const compute = device.createComputePipeline.bind(device);
    device.createComputePipeline = (of) => { profiler.count('compiles', 1, of.label ?? 'no label'); return compute(of); };
  }

  private watchQueue(): void {
    const { queue } = this.device;
    const { profiler } = this;
    const writeBuffer = queue.writeBuffer.bind(queue);
    queue.writeBuffer = (buffer, offset, data, from, size) => {
      profiler.count('uploadKB', data.byteLength / 1024);
      return writeBuffer(buffer, offset, data, from, size);
    };
    const submit = queue.submit.bind(queue);
    queue.submit = (commands) => {
      const sent = performance.now();
      const result = submit(commands);
      void queue.onSubmittedWorkDone().then(() => profiler.count('gpuMs', performance.now() - sent));
      this.watchHeap();
      return result;
    };
  }

  /** Only Chromium tells the size of the heap. */
  private watchHeap(): void {
    const now = (performance as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
    if (now < this.heap) this.profiler.count('freedHeapKB', (this.heap - now) / 1024);
    this.heap = now;
  }
}
