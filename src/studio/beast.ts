import type { Drawing } from '../engine/render/drawing.ts';
import type { LifePipelines } from '../game/life/life.ts';
import { BEAST_FLOATS } from '../game/life/life.wgsl.ts';
import type { BakedObject } from '../game/objects/baked-file.ts';
import type { PackedPart } from '../game/render/packed-object.ts';
import type { Walk } from './walk.ts';

/** What `READER` wants before the bones. The second number says that whole matrices follow. */
const HEAD = new Uint32Array([0, 1, 0, 0]);
const styleOf = ({ hair, patterned }: PackedPart) => (hair ? 'hair' : patterned ? 'patterned' : 'skin');

/** One animal that lives beside the way of the chase, drawn as there. */
export class Beast implements Drawing {
  private readonly device: GPUDevice;
  private readonly pipelines: LifePipelines;
  private readonly world: GPUBindGroup;
  private readonly parts: readonly PackedPart[];
  private readonly bones: number;
  private readonly numbers = new Float32Array(BEAST_FLOATS);
  private readonly buffers: [matrices: GPUBuffer, numbers: GPUBuffer];
  private readonly group: GPUBindGroup;

  constructor(device: GPUDevice, pipelines: LifePipelines, { world, file: { head, bytes }, parts }: { world: GPUBindGroup; file: BakedObject; parts: readonly PackedPart[] }) {
    this.device = device;
    this.pipelines = pipelines;
    this.world = world;
    this.parts = parts;
    const { matrices: [start, length], boneCount } = head.rig!;
    this.bones = boneCount;
    const make = (size: number) => device.createBuffer({ label: `${head.id} in the studio`, size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.buffers = [make(HEAD.byteLength + length), make(this.numbers.byteLength)];
    device.queue.writeBuffer(this.buffers[0], 0, HEAD);
    device.queue.writeBuffer(this.buffers[0], HEAD.byteLength, bytes.subarray(start, start + length));
    this.group = device.createBindGroup({ label: head.id, layout: pipelines.bones, entries: this.buffers.map((buffer, binding) => ({ binding, resource: { buffer } })) });
  }

  /** `place`: metres relative to the camera. */
  at(walk: Walk, place: readonly [x: number, y: number, z: number]): void {
    const { numbers } = this;
    numbers.set(place);
    numbers[3] = 1;
    numbers[4] = Math.cos(walk.angle);
    numbers[5] = Math.sin(walk.angle);
    this.frame(8, walk, walk.now, walk.turns);
    this.frame(12, walk, walk.before, walk.turnsBefore);
    numbers[11] = walk.weight;
    numbers[15] = 1 - walk.weight;
  }
  private frame(o: number, walk: Walk, name: string, turns: number): void {
    const { first, frames } = walk.move(name);
    const place = (turns - Math.floor(turns)) * frames;
    const frame = Math.floor(place) % frames;
    this.numbers[o] = (first + frame) * this.bones;
    this.numbers[o + 1] = (first + ((frame + 1) % frames)) * this.bones;
    this.numbers[o + 2] = place - Math.floor(place);
  }

  prepare(): void { this.device.queue.writeBuffer(this.buffers[1], 0, this.numbers); }
  cast(pass: GPURenderPassEncoder): void { this.show(pass, this.pipelines.cast); }
  draw(pass: GPURenderPassEncoder): void { this.show(pass, this.pipelines.draw); }
  private show(pass: GPURenderPassEncoder, pipelines: LifePipelines['draw']): void {
    pass.setBindGroup(2, this.group);
    pass.setBindGroup(3, this.world);
    for (const part of this.parts) {
      pass.setPipeline(pipelines[styleOf(part)]);
      pass.setBindGroup(1, part.group);
      if (!part.indices) { pass.draw(part.count); continue; }
      pass.setIndexBuffer(part.indices.buffer, part.indices.format);
      pass.drawIndexed(part.count);
    }
  }
  destroy(): void { for (const one of this.buffers) one.destroy(); }
}
