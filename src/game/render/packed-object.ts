import type { BakedObject, BakedPart, BakedSurface, BakedTexture, Span } from '../objects/baked-file.ts';

/** A part of a finished object on the graphics card. `group` fits `packedLayout`. */
export interface PackedPart {
  name: string;
  hair: boolean;
  /** Its corners have a colour pattern of their own, such as the face of a lion. */
  patterned: boolean;
  count: number;
  corners: number;
  indices: { buffer: GPUBuffer; format: GPUIndexFormat } | null;
  group: GPUBindGroup;
}

/** The bindings of group 1, in the order of `READER` in world-objects/pack/reader.ts. */
export function packedLayout(device: GPUDevice): GPUBindGroupLayout {
  const { VERTEX, FRAGMENT, COMPUTE } = GPUShaderStage;
  const list = { visibility: VERTEX | COMPUTE, buffer: { type: 'read-only-storage' as const } };
  const picture = { visibility: FRAGMENT, texture: {} };
  const sampler = { visibility: FRAGMENT, sampler: {} };
  const numbers = { visibility: VERTEX | FRAGMENT | COMPUTE, buffer: {} };
  const kinds: Omit<GPUBindGroupLayoutEntry, 'binding'>[] = [numbers, sampler, picture, picture, picture, sampler, picture, numbers, list, list, list, list, picture];
  return device.createBindGroupLayout({ label: 'packed part', entries: kinds.map((kind, binding) => ({ binding, ...kind })) });
}

/** Brings finished objects to the graphics card. One for the whole game: all parts share its samplers and stand-ins. */
export class PackedLoader {
  private readonly device: GPUDevice;
  private readonly layout: GPUBindGroupLayout;
  private readonly smoothly: GPUSampler;
  private readonly once: GPUSampler;
  /** These two stand in the place of what a part does not have. Nobody reads them. */
  private readonly noList: GPUBuffer;
  private readonly noPicture: GPUTextureView;

  constructor(device: GPUDevice, layout: GPUBindGroupLayout) {
    this.device = device;
    this.layout = layout;
    this.smoothly = device.createSampler({ label: 'smoothly', addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 });
    this.once = device.createSampler({ label: 'once', magFilter: 'linear', minFilter: 'linear' });
    this.noList = device.createBuffer({ label: 'no list', size: 16, usage: GPUBufferUsage.STORAGE });
    this.noPicture = device.createTexture({ label: 'no picture', size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING }).createView();
  }

  /** The parts of the first levels of detail, the finest first. It gives turns between the uploads, so that the loading screen keeps moving. */
  *load({ head, bytes }: BakedObject, most: number): Generator<void, PackedPart[][]> {
    const surfaces = new Map<string, GPUBindingResource[]>();
    for (const [name, surface] of Object.entries(head.surfaces)) {
      surfaces.set(name, this.surface(`${head.id} surface`, bytes, surface));
      yield;
    }
    const levels: PackedPart[][] = [];
    for (const level of head.levels.slice(0, most)) {
      const parts: PackedPart[] = [];
      for (const part of level.parts) {
        parts.push(this.part(`${head.id} ${part.name}`, bytes, part, surfaces.get(part.surface)!));
        yield;
      }
      levels.push(parts);
    }
    return levels;
  }

  private surface(label: string, bytes: Uint8Array<ArrayBuffer>, { first, second, palette, cover, how }: BakedSurface): GPUBindingResource[] {
    return [
      this.texture(label, bytes, first), this.texture(label, bytes, second), this.texture(label, bytes, palette),
      { buffer: this.buffer(label, bytes, how, GPUBufferUsage.UNIFORM) }, cover ? this.texture(label, bytes, cover) : this.noPicture,
    ];
  }

  private part(label: string, bytes: Uint8Array<ArrayBuffer>, part: BakedPart, [first, second, palette, how, cover]: GPUBindingResource[]): PackedPart {
    const { STORAGE, UNIFORM, INDEX } = GPUBufferUsage;
    const list = (span: Span | null) => ({ buffer: span ? this.buffer(label, bytes, span, STORAGE) : this.noList });
    const resources: GPUBindingResource[] = [
      { buffer: this.buffer(label, bytes, part.part, UNIFORM) }, this.smoothly, first, second, palette, this.once,
      part.pattern ? this.texture(label, bytes, part.pattern) : this.noPicture, how, list(part.corners), list(part.tints), list(part.records), list(part.holds), cover,
    ];
    return {
      name: part.name, hair: part.strands, patterned: part.pattern !== null, count: part.count, corners: part.corners[1] / 16,
      indices: part.indices && { buffer: this.buffer(label, bytes, part.indices.blob, INDEX), format: part.indices.format },
      group: this.device.createBindGroup({ label, layout: this.layout, entries: resources.map((resource, binding) => ({ binding, resource })) }),
    };
  }

  private buffer(label: string, bytes: Uint8Array<ArrayBuffer>, [start, length]: Span, usage: GPUBufferUsageFlags): GPUBuffer {
    // The card takes whole steps of four bytes, and each list in the file has room up to the next step of 16.
    const size = Math.ceil(length / 4) * 4;
    const buffer = this.device.createBuffer({ label, size, usage: usage | GPUBufferUsage.COPY_DST });
    this.device.queue.writeBuffer(buffer, 0, bytes.subarray(start, start + size));
    return buffer;
  }

  private texture(label: string, bytes: Uint8Array<ArrayBuffer>, { format, size, mips }: BakedTexture): GPUTextureView {
    const texture = this.device.createTexture({ label, size: [...size], format, mipLevelCount: mips.length, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    for (const [mipLevel, { blob: [start, length], bytesPerRow, size: side }] of mips.entries()) {
      this.device.queue.writeTexture({ texture, mipLevel }, bytes.subarray(start, start + length), { bytesPerRow }, [...side]);
    }
    return texture.createView();
  }
}
