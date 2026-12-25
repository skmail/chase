/** Draws packed objects. `createPackedWorld` in world.ts makes them. The camera, the light, the copies and the movements are the same as in ../draw.ts. */
import { blankPicture, painterFor, smoothly, type Drawable, type Painter, type PainterOptions, type PartInfo } from "../draw.ts";
import { PACKED_WGSL } from "./reader.ts";

export interface PackedPicture {
  /** Another one comes when the texture gets sharp, and then `group` of a part is made again. */
  first: GPUTexture;
  second: GPUTexture;
  palette: GPUTexture;
  /** Only with hair or leaves. */
  cover: GPUTexture | null;
  /** How steep the relief is, and if the second picture has the real colours. */
  how: GPUBuffer;
}
export interface PackedPart {
  info: PartInfo;
  /** Tint, look, box, and what it has. */
  part: GPUBuffer;
  corners: GPUBuffer;
  tints: GPUBuffer;
  /** Only with a pattern. Then the corners are counted without an index. */
  records: GPUBuffer | null;
  indices: { buffer: GPUBuffer; format: GPUIndexFormat } | null;
  /** Only with movements. */
  holds: GPUBuffer | null;
  pattern: GPUTexture | null;
  /** Shared by parts with the same surface. */
  picture: { now: PackedPicture };
  /** Made at the first draw, and again for a sharper picture. */
  group: { with: PackedPicture; group: GPUBindGroup } | null;
}
export interface PackedDrawable extends Pick<Drawable, "name" | "boneCount" | "moves" | "bones"> {
  parts: readonly PackedPart[];
}

const COPIES: GPUVertexBufferLayout = { arrayStride: 64, stepMode: "instance", attributes: [0, 1, 2, 3].map((column) => ({ shaderLocation: column, offset: column * 16, format: "float32x4" })) };
const MOVES: GPUVertexBufferLayout = { arrayStride: 32, stepMode: "instance", attributes: [0, 1].map((k) => ({ shaderLocation: 4 + k, offset: k * 16, format: "float32x4" })) };

/** The bindings of group 1 in `READER`. */
export function packedLayout(device: GPUDevice): GPUBindGroupLayout {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const list = { visibility: VERTEX, buffer: { type: "read-only-storage" as const } };
  const picture = { visibility: FRAGMENT, texture: {} };
  return device.createBindGroupLayout({
    entries: [{ visibility: VERTEX | FRAGMENT, buffer: {} }, { visibility: FRAGMENT, sampler: {} }, picture, picture, picture, { visibility: FRAGMENT, sampler: {} }, picture, { visibility: FRAGMENT, buffer: {} }, list, list, list, list, picture]
      .map((entry, binding) => ({ binding, ...entry })),
  });
}

/** Gives the group of a part, for `packedLayout`. Ask in each frame, because a sharper picture brings a new one. */
export function packedGroups(device: GPUDevice, layout: GPUBindGroupLayout): (part: PackedPart) => GPUBindGroup {
  const [sampler, once, blank] = [smoothly(device), device.createSampler({ magFilter: "linear", minFilter: "linear" }), blankPicture(device)];
  /** Stands in the place of a list that a part does not have. Nobody reads it. */
  const nothing = device.createBuffer({ size: 16, usage: GPUBufferUsage.STORAGE });
  return (part) => {
    const { now } = part.picture;
    if (part.group?.with !== now) {
      const resources = [
        { buffer: part.part }, sampler, now.first.createView(), now.second.createView(), now.palette.createView(), once, (part.pattern ?? blank).createView(), { buffer: now.how },
        { buffer: part.corners }, { buffer: part.tints }, { buffer: part.records ?? nothing }, { buffer: part.holds ?? nothing }, (now.cover ?? blank).createView(),
      ];
      part.group = { with: now, group: device.createBindGroup({ layout, entries: resources.map((resource, binding) => ({ binding, resource })) }) };
    }
    return part.group.group;
  };
}

export function createPackedPainter(device: GPUDevice, options: PainterOptions): Painter<PackedDrawable> {
  const layout = packedLayout(device);
  const groupOf = packedGroups(device, layout);
  return painterFor<PackedPart>(device, {
    code: PACKED_WGSL, layout, instances: 0, animation: 1,
    vertex: (moves) => ({ entryPoint: moves ? "movingCorner" : "corner", buffers: moves ? [COPIES, MOVES] : [COPIES] }),
    hasPattern: ({ pattern }) => pattern !== null,
    isHeld: ({ holds }) => holds !== null,
    draw(pass, part, copies) {
      pass.setBindGroup(1, groupOf(part));
      if (!part.indices) return void pass.draw(part.info.indices, copies);
      pass.setIndexBuffer(part.indices.buffer, part.indices.format);
      pass.drawIndexed(part.info.indices, copies);
    },
  }, options);
}
