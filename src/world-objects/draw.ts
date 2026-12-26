/** Draws objects with plain WebGPU. `createWorld` in world.ts makes them, and says how to use both. */
import type { RawObject, RawPart } from "./kit/raw.ts";
import { MOST_RINGS, type Rings } from "./kit/rings.ts";
import type { Steps } from "./pace.ts";
import { WGSL } from "./shader.ts";

export type Move = NonNullable<RawObject["rig"]>["moves"][string];
/** What does not change with the camera. The lists of the part lie in the buffers. */
export type PartInfo = Pick<RawPart, "name" | "doubleSided" | "clear" | "flow" | "strands" | "leaves" | "tint" | "look"> & { vertices: number; indices: number };

export interface ObjectPart {
  info: PartInfo;
  vertices: GPUBuffer;
  indices: GPUBuffer;
  /** Only with movements. */
  holds: GPUBuffer | null;
  /** Its place in `pattern`. */
  spots: GPUBuffer | null;
  surface: GPUBuffer;
  color: GPUTexture;
  normal: GPUTexture;
  pattern: GPUTexture | null;
  /** Made at the first draw. */
  group: GPUBindGroup | null;
}
export interface Drawable {
  name: string;
  parts: readonly ObjectPart[];
  boneCount: number;
  bones: GPUBuffer | null;
  moves: Record<string, Move>;
}
/** What a game needs to move the bones itself, for example to mix two movements. */
export interface Skeleton {
  /** The parent of each bone, or -1, and the place where it turns, in the metres of the object at rest. A parent stands before its children. */
  skeleton: readonly { name: string; parent: number; at: readonly [number, number, number] }[];
}

/** Bones (4 bytes) and weights (4 bytes) for each vertex, then two times four numbers for each copy. Only for `movingCorner`. */
export const MOVING_LAYOUT: GPUVertexBufferLayout[] = [
  { arrayStride: 8, attributes: [{ shaderLocation: 8, offset: 0, format: "uint8x4" }, { shaderLocation: 9, offset: 4, format: "unorm8x4" }] },
  { arrayStride: 32, stepMode: "instance", attributes: [{ shaderLocation: 10, offset: 0, format: "float32x4" }, { shaderLocation: 11, offset: 16, format: "float32x4" }] },
];

/** The place in the pattern, only for `patternedCorner` and `patternedMovingCorner`. */
export const PATTERN_LAYOUT: GPUVertexBufferLayout = { arrayStride: 4, attributes: [{ shaderLocation: 12, offset: 0, format: "unorm16x2" }] };

/** 36 bytes for each vertex, then one matrix for each copy. */
export const VERTEX_LAYOUT: GPUVertexBufferLayout[] = [
  {
    arrayStride: 36,
    attributes: [
      { shaderLocation: 0, offset: 0, format: "float32x3" },
      { shaderLocation: 1, offset: 12, format: "float32x3" },
      { shaderLocation: 2, offset: 24, format: "float32x2" },
      { shaderLocation: 3, offset: 32, format: "unorm8x4" },
    ],
  },
  {
    arrayStride: 64,
    stepMode: "instance",
    attributes: [0, 1, 2, 3].map((column) => ({ shaderLocation: 4 + column, offset: column * 16, format: "float32x4" })),
  },
];

const scalers = new WeakMap<GPUDevice, Map<GPUTextureFormat, { pipeline: GPURenderPipeline; sampler: GPUSampler }>>();

/** Draws one picture over a whole other one. */
function drawOver(device: GPUDevice, encoder: GPUCommandEncoder, from: GPUTextureView, to: GPUTextureView, format: GPUTextureFormat): void {
  const known = scalers.get(device) ?? new Map<GPUTextureFormat, { pipeline: GPURenderPipeline; sampler: GPUSampler }>();
  scalers.set(device, known);
  if (!known.has(format)) {
    const module = device.createShaderModule({
      code: /* wgsl */ `
        @group(0) @binding(0) var larger: texture_2d<f32>;
        @group(0) @binding(1) var soft: sampler;
        struct Out { @builtin(position) at: vec4f, @location(0) uv: vec2f }
        @vertex fn corner(@builtin(vertex_index) i: u32) -> Out {
          let uv = vec2f(f32((i << 1) & 2), f32(i & 2));
          return Out(vec4f(uv * vec2f(2, -2) + vec2f(-1, 1), 0, 1), uv);
        }
        @fragment fn point(in: Out) -> @location(0) vec4f { return textureSample(larger, soft, in.uv); }`,
    });
    known.set(format, {
      pipeline: device.createRenderPipeline({ layout: "auto", vertex: { module }, fragment: { module, targets: [{ format }] } }),
      sampler: device.createSampler({ minFilter: "linear", magFilter: "linear" }),
    });
  }
  const { pipeline, sampler } = known.get(format)!;
  const pass = encoder.beginRenderPass({ colorAttachments: [{ view: to, loadOp: "clear", storeOp: "store" }] });
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: from }, { binding: 1, resource: sampler }] }));
  pass.draw(3);
  pass.end();
}

/** One of the smaller copies. */
const view = (of: GPUTexture, level: number) => of.createView({ baseMipLevel: level, mipLevelCount: 1 });

/** An empty picture with room for its smaller copies. */
export function emptyPicture(device: GPUDevice, size: number, format: GPUTextureFormat): GPUTexture {
  return device.createTexture({
    size: [size, size], format, mipLevelCount: Math.floor(Math.log2(size)) + 1,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
  });
}

/** The smaller copies of a picture, for far away. */
export function shrink(device: GPUDevice, encoder: GPUCommandEncoder, texture: GPUTexture): void {
  for (let level = 1; level < texture.mipLevelCount; level++) drawOver(device, encoder, view(texture, level - 1), view(texture, level), texture.format);
}

/** Rows of a picture that go to the graphics card in one step. */
const STRIP = 128;

/** Fills a picture, also from a smaller source, and then its smaller copies for far away, so it does not shimmer. */
export function* fillPicture(device: GPUDevice, texture: GPUTexture, source: ImageBitmap): Steps {
  const isSmall = source.width !== texture.width;
  const target = isSmall ? emptyPicture(device, source.width, texture.format) : texture;
  const { width, height } = source;
  // The first row of the picture is the top, and v goes up.
  for (let y = 0; y < height; y += STRIP) {
    const rows = Math.min(STRIP, height - y);
    device.queue.copyExternalImageToTexture({ source, origin: [0, y], flipY: true }, { texture: target, origin: [0, height - y - rows] }, [width, rows]);
    yield;
  }
  const encoder = device.createCommandEncoder();
  if (isSmall) drawOver(device, encoder, view(target, 0), view(texture, 0), texture.format);
  shrink(device, encoder, texture);
  device.queue.submit([encoder.finish()]);
  if (isSmall) target.destroy();
}

export function toBuffer(device: GPUDevice, data: ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer {
  const buffer = device.createBuffer({ size: Math.ceil(data.byteLength / 4) * 4, usage: usage | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, data);
  return buffer;
}

const NO_FLOW = Array.from({ length: 12 }, () => 0);
/** The struct `Surface` of the shader. */
export const surfaceNumbers = ({ tint, look, clear, leaves, strands, flow }: Omit<PartInfo, "vertices" | "indices">): number[] => [...tint, ...look, clear, leaves ? 2 : strands ? 1 : 0, ...(flow ?? NO_FLOW)];

/** One matrix for each copy: 16 numbers, column by column. */
export function createInstances(device: GPUDevice, matrices: readonly (readonly number[])[]): GPUBuffer {
  return toBuffer(device, new Float32Array(matrices.flat()), GPUBufferUsage.VERTEX);
}

/** Seconds in which one movement changes into the next. */
const FADE = 0.3;

interface Playing {
  move: Move;
  pace: number;
  start: number;
  once: boolean;
}
export interface Animator {
  buffer: GPUBuffer;
  /**
   * `from` is where the movement starts, 0 to 1. Another one for each copy, so a herd does not walk in step. With `once` it stops
   * in its last frame, for example to lie down. What ends in another stance, such as "Open", does that without being told.
   */
  play(copy: number, move: string, how?: { pace?: number; from?: number; once?: boolean }): void;
  /** Once in each frame, before the pass, with the time since the start. */
  update(seconds: number): void;
  destroy(): void;
}

/** Lets `count` copies of an object move, each in its own way. */
export function createAnimator(device: GPUDevice, { name, moves, boneCount }: Pick<Drawable, "name" | "moves" | "boneCount">, count: number): Animator {
  const names = Object.keys(moves);
  if (names.length === 0) throw new Error(`"${name}" has no movements`);
  const data = new Float32Array(count * 8);
  const buffer = device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  let clock = 0;
  const copies = Array.from({ length: count }, (): { now: Playing | null; before: Playing | null; changed: number } => ({ now: null, before: null, changed: -Infinity }));
  const write = (at: number, playing: Playing | null, weight: number) => {
    // Without a movement it stands in the first frame of the first one.
    const { move, pace, start, once } = playing ?? { move: moves[names[0]!]!, pace: 0, start: 0, once: false };
    const turns = ((clock - start) * pace) / move.seconds;
    const place = once ? Math.min(Math.max(turns, 0) * move.frames, move.frames - 1) : (turns - Math.floor(turns)) * move.frames;
    const frame = Math.floor(place) % move.frames;
    data.set([(move.first + frame) * boneCount, (move.first + ((frame + 1) % move.frames)) * boneCount, place - Math.floor(place), weight], at);
  };
  return {
    buffer,
    play(copy, move, { pace = 1, from = 0, once = moves[move]?.once === true } = {}) {
      const next = moves[move];
      const state = copies[copy];
      if (!next) throw new Error(`"${name}" has no movement "${move}". It has: ${names.join(", ")}`);
      if (!state) throw new Error(`There are ${count} copies, and ${copy} is not one of them`);
      if (!once && state.now?.move === next && state.now.pace === pace && !state.now.once) return;
      state.before = state.now;
      state.changed = state.now ? clock : -Infinity;
      state.now = { move: next, pace, start: clock - (from * next.seconds) / (pace || 1), once };
    },
    update(seconds) {
      clock = seconds;
      for (const [i, { now, before, changed }] of copies.entries()) {
        const t = Math.min((clock - changed) / FADE, 1);
        const strength = before ? t * t * (3 - 2 * t) : 1;
        write(i * 8, now, strength);
        write(i * 8 + 4, before, 1 - strength);
      }
      device.queue.writeBuffer(buffer, 0, data);
    },
    destroy: () => buffer.destroy(),
  };
}

/** The camera and the light. Light colours are linear and can be larger than 1. */
export interface View {
  viewProjection: ArrayLike<number>;
  eye: readonly number[];
  sunDirection?: readonly number[];
  sunColor?: readonly number[];
  skyColor?: readonly number[];
  groundColor?: readonly number[];
  /** The time since the start, for water that flows. Without it water stands still. */
  seconds?: number;
  /** Rings where something touched the water: `rings.touch(x, z, seconds, strength)`, and `rings.step(seconds)` in each frame. */
  rings?: Rings;
}
export interface Painter<Object = Drawable> {
  /** Everything is compiled. Before that the first draw of a new kind of part can take longer than a frame. */
  ready: Promise<void>;
  /** In each frame, before the pass. */
  look(view: View): void;
  /** Draws all copies of an object. Draw objects with glass last. Without an animator the object stands still. */
  draw(pass: GPURenderPassEncoder, object: Object, instances: GPUBuffer, animator?: Animator): void;
}

export interface PainterOptions {
  format: GPUTextureFormat;
  depthFormat?: GPUTextureFormat;
  sampleCount?: number;
}
/** How the parts of one kind of object come to the graphics card. */
export interface PartReader<Part extends { info: PartInfo }> {
  code: string;
  /** What belongs to a part, without the camera and the bones. */
  layout: GPUBindGroupLayout;
  /** The vertex shader and its buffers. */
  vertex(moves: boolean, hasPattern: boolean): Omit<GPUVertexState, "module">;
  /** The slots of the matrices and of the movements. */
  instances: number;
  animation: number;
  hasPattern(part: Part): boolean;
  isHeld(part: Part): boolean;
  /** Sets everything of a part, and draws so many copies. */
  draw(pass: GPURenderPassEncoder, part: Part, copies: number, isMoving: boolean): void;
}
/** An object as the painter sees it. */
export interface Shown<Part> {
  parts: readonly Part[];
  bones: GPUBuffer | null;
}

export function painterFor<Part extends { info: PartInfo }>(device: GPUDevice, reader: PartReader<Part>, { format, depthFormat = "depth24plus", sampleCount = 1 }: PainterOptions): Painter<Shown<Part>> {
  const module = device.createShaderModule({ code: reader.code });
  const frameLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} }] });
  const bonesLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: "read-only-storage" } }] });
  const layout = device.createPipelineLayout({ bindGroupLayouts: [frameLayout, reader.layout] });
  const movingLayout = device.createPipelineLayout({ bindGroupLayouts: [frameLayout, reader.layout, bonesLayout] });
  const skeletons = new WeakMap<GPUBuffer, GPUBindGroup>();
  const recipeFor = (doubleSided: boolean, isGlass: boolean, isHair: boolean, moves: boolean, hasPattern: boolean): GPURenderPipelineDescriptor => ({
      label: [isHair ? "hair" : isGlass ? "glass" : "solid", ...(doubleSided ? ["from both sides"] : []), ...(moves ? ["moving"] : []), ...(hasPattern ? ["with a pattern"] : [])].join(", "),
      layout: moves ? movingLayout : layout,
      vertex: { module, ...reader.vertex(moves, hasPattern) },
      fragment: {
        module, entryPoint: "point", constants: { softEdges: isHair && sampleCount > 1 ? 1 : 0, hasPattern: hasPattern ? 1 : 0 },
        // The alpha of hair only chooses the samples. It stays out of the target, or the page would shine through.
        targets: [isHair && sampleCount > 1 ? { format, blend: { color: { srcFactor: "one", dstFactor: "zero" }, alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" } } } : isGlass ? { format, blend: { color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" }, alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" } } } : { format }],
      },
      primitive: { topology: "triangle-list", cullMode: doubleSided ? "none" : "back" },
      depthStencil: { format: depthFormat, depthWriteEnabled: !isGlass, depthCompare: "less" },
      multisample: { count: sampleCount, alphaToCoverageEnabled: isHair && sampleCount > 1 },
    });
  type Kind = Parameters<typeof recipeFor>;
  const pipelines = new Map<string, GPURenderPipeline>();
  const pipelineOf = (...kind: Kind): GPURenderPipeline => {
    const key = kind.join(" ");
    const pipeline = pipelines.get(key) ?? device.createRenderPipeline(recipeFor(...kind));
    pipelines.set(key, pipeline);
    return pipeline;
  };
  const either = [false, true];
  // Hair always has two sides, and glass has no pattern.
  const kinds = either.flatMap((moves) => [
    ...either.flatMap((doubleSided) => either.map((hasPattern): Kind => [doubleSided, false, false, moves, hasPattern])),
    ...either.map((doubleSided): Kind => [doubleSided, true, false, moves, false]), [true, false, true, moves, false] satisfies Kind,
  ]);
  const ready = Promise.all(kinds.map(async (kind) => {
    const pipeline = await device.createRenderPipelineAsync(recipeFor(...kind));
    pipelines.set(kind.join(" "), pipeline);
  })).then(() => undefined);
  const frame = device.createBuffer({ size: 160 + MOST_RINGS * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const frameGroup = device.createBindGroup({ layout: frameLayout, entries: [{ binding: 0, resource: { buffer: frame } }] });

  return {
    ready,
    look({ viewProjection, eye, sunDirection = [0.62, 0.7, 0.34], sunColor = [1.05, 0.96, 0.84], skyColor = [0.5, 0.53, 0.58], groundColor = [0.24, 0.22, 0.2], seconds = 0, rings }) {
      const long = Math.hypot(...sunDirection);
      const encodes = format.endsWith("-srgb") ? 0 : 1;
      device.queue.writeBuffer(frame, 0, new Float32Array([
        ...Array.from(viewProjection), ...eye, 1, ...sunDirection.map((value) => value / long), 0, ...sunColor, 1, ...skyColor, 1, ...groundColor, 1, encodes, seconds, rings?.count ?? 0, 0,
      ]));
      if (rings && rings.count > 0) device.queue.writeBuffer(frame, 160, rings.data);
    },
    draw(pass, object, instances, animator) {
      pass.setBindGroup(0, frameGroup);
      if (animator && object.bones) {
        const skeleton = skeletons.get(object.bones) ?? device.createBindGroup({ layout: bonesLayout, entries: [{ binding: 0, resource: { buffer: object.bones } }] });
        skeletons.set(object.bones, skeleton);
        pass.setBindGroup(2, skeleton);
        pass.setVertexBuffer(reader.animation, animator.buffer);
      }
      pass.setVertexBuffer(reader.instances, instances);
      const solidFirst = object.parts.toSorted((a, b) => Math.sign(a.info.clear) - Math.sign(b.info.clear));
      for (const part of solidFirst) {
        const { doubleSided, clear, strands, indices } = part.info;
        // A tiny part can lose all its triangles in a light form.
        if (indices === 0) continue;
        const isMoving = animator !== undefined && reader.isHeld(part);
        pass.setPipeline(pipelineOf(doubleSided, clear > 0, strands, isMoving, reader.hasPattern(part)));
        reader.draw(pass, part, instances.size / 64, isMoving);
      }
    },
  };
}

/** The filter of all pictures. */
export const smoothly = (device: GPUDevice): GPUSampler =>
  device.createSampler({ addressModeU: "repeat", addressModeV: "repeat", magFilter: "linear", minFilter: "linear", mipmapFilter: "linear", maxAnisotropy: 8 });
/** Stands in the place of a pattern. Nobody reads it. */
export const blankPicture = (device: GPUDevice): GPUTexture => device.createTexture({ size: [1, 1], format: "rgba8unorm", usage: GPUTextureUsage.TEXTURE_BINDING });

export function createPainter(device: GPUDevice, options: PainterOptions): Painter {
  const surfaceLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: {} },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: {} },
    ],
  });
  const [sampler, blank] = [smoothly(device), blankPicture(device)];
  return painterFor<ObjectPart>(device, {
    code: WGSL, layout: surfaceLayout, instances: 1, animation: 3,
    vertex: (moves, hasPattern) => ({
      entryPoint: hasPattern ? (moves ? "patternedMovingCorner" : "patternedCorner") : moves ? "movingCorner" : "corner",
      // The numbers of the buffers stay the same, so there can be holes between them.
      buffers: [...VERTEX_LAYOUT, ...(moves ? MOVING_LAYOUT : hasPattern ? [null, null] : []), ...(hasPattern ? [PATTERN_LAYOUT] : [])],
    }),
    hasPattern: ({ spots }) => spots !== null,
    isHeld: ({ holds }) => holds !== null,
    draw(pass, part, copies, isMoving) {
      part.group ??= device.createBindGroup({
        layout: surfaceLayout,
        entries: [{ binding: 0, resource: { buffer: part.surface } }, { binding: 1, resource: sampler }, { binding: 2, resource: part.color.createView() }, { binding: 3, resource: part.normal.createView() }, { binding: 4, resource: (part.pattern ?? blank).createView() }],
      });
      pass.setBindGroup(1, part.group);
      pass.setVertexBuffer(0, part.vertices);
      if (isMoving) pass.setVertexBuffer(2, part.holds);
      if (part.spots) pass.setVertexBuffer(4, part.spots);
      pass.setIndexBuffer(part.indices, "uint32");
      pass.drawIndexed(part.info.indices, copies);
    },
  }, options);
}
