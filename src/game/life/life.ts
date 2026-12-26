import type { Camera } from '../../engine/camera/camera.ts';
import { VIEW_FLOATS } from '../../engine/camera/camera.ts';
import { SCENE_FORMAT } from '../../engine/gpu/open-gpu.ts';
import { COVERED, CASTER, SCENE_SAMPLES, SOLID, type Drawing } from '../../engine/render/drawing.ts';
import type { LoadedThing } from '../land/things.ts';
import type { ObjectId } from '../objects/catalogue.ts';
import type { PackedPart } from '../render/packed-object.ts';
import type { Chunk } from '../world/chunk-job.ts';
import { CHUNK, heightAt, waterAt } from '../world/land.ts';
import { smooth } from '../world/noise.ts';
import { State, stateOf, type Member, type Moves } from './herds.ts';
import { SPECIES } from './kinds.ts';
import { BEAST_FLOATS, LIFE_WGSL } from './life.wgsl.ts';
import { Roster } from './roster.ts';

/** What the scene must load for the life beside the way. */
export const LIFE_OBJECTS: readonly ObjectId[] = SPECIES.map(({ id }) => id);
export const LIFE_LEVELS = 3;

/** Animals that one frame can show, in the picture and in the shadows. */
const MOST = 512;
/** The picture has one list for each species and level, and the shadows have the same. */
const LISTS = SPECIES.length * LIFE_LEVELS;
/** Metres of the way behind and before the camera in which they live. At the far end they grow out of the haze. */
const BEHIND = 60;
/** Metres that a herd runs from its place at most. */
const RUNS = 140;
const AHEAD = 230;
const SHADOW = 75;
/** Metres for each metre of height at which the second and the third level begin. */
const NEAR = [13, 34] as const;
/** Wider than each screen, so that nobody is missing at the edge. */
const ASPECT = 2.6;

/** What `READER` wants before the bones. The second number says that whole matrices follow. */
const HEAD = new Uint32Array([0, 1, 0, 0]);

type Style = 'skin' | 'patterned' | 'hair';
export interface LifePipelines { draw: Record<Style, GPURenderPipeline>; cast: Record<Style, GPURenderPipeline>; bones: GPUBindGroupLayout }

export async function makeLifePipelines(device: GPUDevice, { frame, packed, world }: Record<'frame' | 'packed' | 'world', GPUBindGroupLayout>): Promise<LifePipelines> {
  const buffer = { type: 'read-only-storage' as const };
  const bones = device.createBindGroupLayout({ label: 'life', entries: [0, 1].map((binding) => ({ binding, visibility: GPUShaderStage.VERTEX, buffer })) });
  const layout = device.createPipelineLayout({ label: 'life', bindGroupLayouts: [frame, packed, bones, world] });
  const module = device.createShaderModule({ label: 'life', code: LIFE_WGSL });
  const vertex = { module, entryPoint: 'corner' };
  const make = (style: Style) => device.createRenderPipelineAsync({
    label: `life ${style}`, layout, vertex,
    fragment: { module, entryPoint: style === 'hair' ? 'hair' : 'skin', constants: { hasPattern: Number(style === 'patterned') }, targets: [style === 'hair' ? COVERED : { format: SCENE_FORMAT }] },
    // A feather is one thin sheet, so both sides are drawn.
    primitive: { cullMode: 'none' }, depthStencil: SOLID, multisample: { count: SCENE_SAMPLES, alphaToCoverageEnabled: style === 'hair' },
  });
  const cast = (isHair: boolean) => device.createRenderPipelineAsync({
    label: `life shadow${isHair ? ' of hair' : ''}`, layout, vertex, ...(isHair && { fragment: { module, entryPoint: 'hairShadow', targets: [] } }), primitive: { cullMode: 'none' }, depthStencil: CASTER,
  });
  const [skin, patterned, hair, solid, strands] = await Promise.all([make('skin'), make('patterned'), make('hair'), cast(false), cast(true)]);
  return { draw: { skin, patterned, hair }, cast: { skin: solid, patterned: solid, hair: strands }, bones };
}

interface Loaded { parts: PackedPart[][]; group: GPUBindGroup; moves: Moves; bones: number; high: number }

const styleOf = ({ hair, patterned }: PackedPart): Style => (hair ? 'hair' : patterned ? 'patterned' : 'skin');

/** Draws all animals beside the way as instances. The moves lie on the card once for each species, and an animal is only 16 numbers. */
export class Life implements Drawing {
  readonly roster = new Roster();
  /** Triangles of the last frame, in the picture and in one shadow. */
  readonly triangles = [0, 0];
  private readonly device: GPUDevice;
  private readonly pipelines: LifePipelines;
  private readonly world: GPUBindGroup;
  /** By the number of the species. A species that is not here yet has no place. */
  private readonly kinds: Loaded[] = [];
  private readonly buffer: GPUBuffer;
  private readonly state = new State();
  /** Of the animal that is written now: its place relative to the camera, and its size. */
  private readonly place = new Float32Array(4);
  private readonly view = new Float32Array(VIEW_FLOATS);
  /** All that is seen, before it is sorted into its lists. */
  private readonly found = new Float32Array(MOST * BEAST_FLOATS);
  private readonly lists = new Uint8Array(MOST);
  private readonly sorted = new Float32Array(MOST * BEAST_FLOATS);
  private readonly counts = new Uint32Array(LISTS * 2);
  private readonly starts = new Uint32Array(LISTS * 2);
  private readonly filled = new Uint32Array(LISTS * 2);
  private count = 0;

  constructor(device: GPUDevice, pipelines: LifePipelines, options: { world: GPUBindGroup; loaded: readonly LoadedThing[] }) {
    this.device = device;
    this.pipelines = pipelines;
    this.world = options.world;
    const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    this.buffer = device.createBuffer({ label: 'life', size: this.sorted.byteLength, usage });
    for (const species of SPECIES.keys()) this.roster.comes(species, Infinity);
    this.add(options.loaded);
  }

  /** New species, also during play: then they live only in the land that comes after, so none of them stands there at once. */
  add(loaded: readonly LoadedThing[]): void {
    const { device, pipelines } = this;
    const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    for (const { object: { head, bytes }, levels } of loaded) {
      const { rig } = head;
      if (!rig) throw new Error(`${head.id} has no bones.`);
      const [start, length] = rig.matrices;
      const matrices = device.createBuffer({ label: `moves of ${head.id}`, size: HEAD.byteLength + length, usage });
      device.queue.writeBuffer(matrices, 0, HEAD);
      device.queue.writeBuffer(matrices, HEAD.byteLength, bytes.subarray(start, start + length));
      const group = device.createBindGroup({ label: `life ${head.id}`, layout: pipelines.bones, entries: [matrices, this.buffer].map((buffer, binding) => ({ binding, resource: { buffer } })) });
      const species = LIFE_OBJECTS.indexOf(head.id as ObjectId);
      this.roster.comes(species, this.roster.end);
      this.kinds[species] = { parts: levels, group, moves: rig.moves, bones: rig.boneCount, high: Math.max(head.max[1], 0.55) };
    }
  }

  learn(chunk: Chunk): void { this.roster.learn(chunk); }

  /** Puts all animals where they are at this moment. */
  at(seconds: number, camera: Camera): void {
    camera.writeView(this.view, ASPECT, seconds);
    this.count = 0;
    this.counts.fill(0);
    const s = -camera.position[2];
    for (let chunk = Math.floor((s - BEHIND - RUNS) / CHUNK); chunk * CHUNK < s + AHEAD; chunk++) {
      const members = this.roster.of(chunk);
      if (members) for (const member of members) this.put(member, seconds, camera);
    }
    this.sort();
  }

  private put(member: Member, seconds: number, { position }: Camera): void {
    const { state, place } = this;
    const kind = this.kinds[member.species];
    stateOf(member, kind.moves, seconds, state);
    const x = state.x - position[0];
    const z = -state.s - position[2];
    const far = Math.hypot(x, z);
    const size = member.size * smooth(AHEAD, AHEAD - 40, far);
    if (size <= 0) return;
    const high = kind.high * member.size;
    const ground = state.isAtHome || member.on !== 'ground' ? member.y : heightAt(state.x, state.s);
    // A bird that leaves the water flies over the banks.
    const y = (member.on === 'water' ? waterAt(state.x, state.s) : ground) + state.up - position[1];
    const isSeen = this.isSeen(x, y + high / 2, z, high * 1.6);
    const hasShadow = far < SHADOW;
    if (!isSeen && !hasShadow) return;
    const level = far < NEAR[0] * high ? 0 : far < NEAR[1] * high ? 1 : 2;
    if (member.kind.climb === 0 && member.on === 'ground') this.lean(member);
    place[0] = x;
    place[1] = y;
    place[2] = z;
    place[3] = size;
    if (isSeen) this.write(member.species * LIFE_LEVELS + level, kind);
    if (hasShadow) this.write(LISTS + member.species * LIFE_LEVELS + Math.max(level, 1), kind);
  }

  /** Four feet stand on a slope, so the body goes along with it. */
  private lean({ kind: { body } }: Member): void {
    const { state } = this;
    const [c, n] = [Math.cos(state.angle) * body * 1.6, Math.sin(state.angle) * body * 1.6];
    state.pitch = (heightAt(state.x + c, state.s + n) - heightAt(state.x - c, state.s - n)) / (body * 3.2);
  }

  private isSeen(x: number, y: number, z: number, radius: number): boolean {
    const { view } = this;
    const w = view[15] * x + view[19] * y + view[23] * z + view[27];
    const across = view[12] * x + view[16] * y + view[20] * z + view[24];
    return w > -radius && Math.abs(across) < w + radius * 3;
  }

  private write(list: number, { moves, bones }: Loaded): void {
    if (this.count === MOST) return;
    const { found, state, place } = this;
    const o = this.count * BEAST_FLOATS;
    found.set(place, o);
    found[o + 4] = Math.cos(state.angle);
    found[o + 5] = Math.sin(state.angle);
    found[o + 6] = state.pitch;
    found[o + 7] = state.roll;
    this.frame(o + 8, moves[state.now], state.nowTurns, bones);
    this.frame(o + 12, moves[state.before], state.beforeTurns, bones);
    found[o + 11] = state.weight;
    found[o + 15] = 1 - state.weight;
    this.lists[this.count++] = list;
    this.counts[list]++;
  }

  private frame(o: number, { first, frames }: Moves[string], turns: number, bones: number): void {
    const place = (turns - Math.floor(turns)) * frames;
    const frame = Math.floor(place) % frames;
    this.found[o] = (first + frame) * bones;
    this.found[o + 1] = (first + ((frame + 1) % frames)) * bones;
    this.found[o + 2] = place - Math.floor(place);
  }

  private sort(): void {
    const { counts, starts, filled, found, sorted, lists } = this;
    let start = 0;
    for (let list = 0; list < counts.length; list++) {
      starts[list] = filled[list] = start;
      start += counts[list];
    }
    for (let i = 0; i < this.count; i++) {
      const to = filled[lists[i]]++ * BEAST_FLOATS;
      for (let k = 0; k < BEAST_FLOATS; k++) sorted[to + k] = found[i * BEAST_FLOATS + k];
    }
  }

  prepare(): void { if (this.count > 0) this.device.queue.writeBuffer(this.buffer, 0, this.sorted, 0, this.count * BEAST_FLOATS); }
  cast(pass: GPURenderPassEncoder): void { this.show(pass, this.pipelines.cast, 1); }
  draw(pass: GPURenderPassEncoder): void { this.show(pass, this.pipelines.draw, 0); }

  private show(pass: GPURenderPassEncoder, pipelines: Record<Style, GPURenderPipeline>, view: 0 | 1): void {
    pass.setBindGroup(3, this.world);
    let triangles = 0;
    for (let list = 0; list < LISTS; list++) {
      const count = this.counts[view * LISTS + list];
      if (count === 0) continue;
      const first = this.starts[view * LISTS + list];
      const { parts, group } = this.kinds[Math.floor(list / LIFE_LEVELS)];
      pass.setBindGroup(2, group);
      for (const part of parts[list % LIFE_LEVELS]) {
        pass.setPipeline(pipelines[styleOf(part)]);
        pass.setBindGroup(1, part.group);
        triangles += (part.count / 3) * count;
        if (!part.indices) { pass.draw(part.count, count, 0, first); continue; }
        pass.setIndexBuffer(part.indices.buffer, part.indices.format);
        pass.drawIndexed(part.count, count, 0, 0, first);
      }
    }
    this.triangles[view] = triangles;
  }
}
