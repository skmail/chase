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
  /** What the group holds, to make another one with other samplers. */
  readonly resources: GPUBindingResource[];
}

/** Points along the side of the small pictures. */
const FIRST_PICTURE = 256;
/** Bindings of the sampler of the pictures. */
const PICTURE_SAMPLER = 1;
/** An object with small pictures gets its sharp ones softly: the card reads the small copies of these first, and then goes to the larger ones in so many steps for each copy. */
const STEPS = 10;
const COPIES = 3;
const MS_FOR_COPY = 900;
interface Fading { parts: PackedPart[]; start: number; step: number }
interface OnCard { levels: PackedPart[][]; owned: (GPUBuffer | GPUTexture)[] }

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
  /** The first one reads all copies of a picture, and the others leave out the large ones. */
  private readonly smoothly: readonly GPUSampler[];
  private readonly here = new Map<string, OnCard>();
  private owned: OnCard['owned'] = [];
  private readonly fading: Fading[] = [];
  private readonly once: GPUSampler;
  /** These two stand in the place of what a part does not have. Nobody reads them. */
  private readonly noList: GPUBuffer;
  private readonly noPicture: GPUTextureView;

  constructor(device: GPUDevice, layout: GPUBindGroupLayout) {
    this.device = device;
    this.layout = layout;
    this.smoothly = Array.from({ length: STEPS * COPIES + 1 }, (_, k) => device.createSampler({ label: 'smoothly', lodMinClamp: k / STEPS, addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 }));
    this.once = device.createSampler({ label: 'once', magFilter: 'linear', minFilter: 'linear' });
    this.noList = device.createBuffer({ label: 'no list', size: 16, usage: GPUBufferUsage.STORAGE });
    this.noPicture = device.createTexture({ label: 'no picture', size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING }).createView();
  }

  /** The parts of the first levels of detail, the finest first. It gives turns between the uploads, so that the loading screen keeps moving. */
  *load({ head, bytes }: BakedObject, most: number): Generator<void, PackedPart[][]> {
    const before = this.owned;
    const owned: OnCard['owned'] = this.owned = [];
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
    this.owned = before;
    this.here.set(head.id, { levels, owned });
    return levels;
  }

  /** Puts the finished form of an object in the place of the one with small pictures, in all its parts at once. */
  *renew(object: BakedObject): Generator<void, void> {
    const { levels: old, owned } = this.here.get(object.head.id)!;
    const levels = yield* this.load(object, old.length);
    const finest = Math.max(...Object.values(object.head.surfaces).map(({ first }) => first.size[0]));
    const step = Math.min(Math.max(Math.round(Math.log2(finest / FIRST_PICTURE)), 0), COPIES) * STEPS;
    for (const [level, parts] of old.entries()) for (const [k, part] of parts.entries()) Object.assign(part, levels[level][k]);
    // The scene holds the parts of before, and they have the new form now.
    this.here.get(object.head.id)!.levels = old;
    const parts = old.flat();
    this.fade(parts, step);
    this.fading.push({ parts, start: performance.now() + (step / STEPS) * MS_FOR_COPY, step });
    void this.device.queue.onSubmittedWorkDone().then(() => { for (const one of owned) one.destroy(); });
  }

  /** Nobody draws this object any more. Its name is free for another one at once. */
  release(id: string): void {
    const { levels, owned } = this.here.get(id)!;
    this.here.delete(id);
    const parts = new Set(levels.flat());
    for (let k = this.fading.length - 1; k >= 0; k--) if (this.fading[k].parts.some((part) => parts.has(part))) this.fading.splice(k, 1);
    void this.device.queue.onSubmittedWorkDone().then(() => { for (const one of owned) one.destroy(); });
  }

  /** In each picture: the next step of the objects that become sharp now. */
  sharpen(): void {
    for (let k = this.fading.length - 1; k >= 0; k--) {
      const one = this.fading[k];
      const step = Math.max(Math.ceil(((one.start - performance.now()) / MS_FOR_COPY) * STEPS), 0);
      if (step < one.step) this.fade(one.parts, one.step = step);
      if (step === 0) this.fading.splice(k, 1);
    }
  }
  private fade(parts: readonly PackedPart[], step: number): void {
    for (const part of parts) {
      part.resources[PICTURE_SAMPLER] = this.smoothly[step];
      part.group = this.group(part.resources);
    }
  }

  private group(resources: readonly GPUBindingResource[]): GPUBindGroup {
    return this.device.createBindGroup({ label: 'packed part', layout: this.layout, entries: resources.map((resource, binding) => ({ binding, resource })) });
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
      { buffer: this.buffer(label, bytes, part.part, UNIFORM) }, this.smoothly[0], first, second, palette, this.once,
      part.pattern ? this.texture(label, bytes, part.pattern) : this.noPicture, how, list(part.corners), list(part.tints), list(part.records), list(part.holds), cover,
    ];
    return {
      name: part.name, hair: part.strands, patterned: part.pattern !== null, count: part.count, corners: part.corners[1] / 16,
      indices: part.indices && { buffer: this.buffer(label, bytes, part.indices.blob, INDEX), format: part.indices.format },
      group: this.group(resources), resources,
    };
  }

  private buffer(label: string, bytes: Uint8Array<ArrayBuffer>, [start, length]: Span, usage: GPUBufferUsageFlags): GPUBuffer {
    // The card takes whole steps of four bytes, and each list in the file has room up to the next step of 16.
    const size = Math.ceil(length / 4) * 4;
    const buffer = this.device.createBuffer({ label, size, usage: usage | GPUBufferUsage.COPY_DST });
    this.owned.push(buffer);
    this.device.queue.writeBuffer(buffer, 0, bytes.subarray(start, start + size));
    return buffer;
  }

  private texture(label: string, bytes: Uint8Array<ArrayBuffer>, { format, size, mips }: BakedTexture): GPUTextureView {
    const texture = this.device.createTexture({ label, size: [...size], format, mipLevelCount: mips.length, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    this.owned.push(texture);
    for (const [mipLevel, { blob: [start, length], bytesPerRow, size: side }] of mips.entries()) {
      this.device.queue.writeTexture({ texture, mipLevel }, bytes.subarray(start, start + length), { bytesPerRow }, [...side]);
    }
    return texture.createView();
  }
}
