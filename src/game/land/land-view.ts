import type { Camera } from '../../engine/camera/camera.ts';
import type { Chase } from '../chase/chase.ts';
import { LEGS } from '../chase/build.ts';
import type { Runner } from '../chase/runner.ts';
import { JOINT } from '../../engine/animation/skeleton.ts';
import type { Chunk } from '../world/chunk-job.ts';
import { ROWS, SHADE_ROWS, SHADE_WIDTH, THING_FLOATS } from '../world/chunk-job.ts';
import { CHUNK, COLUMNS, wayX } from '../world/land.ts';
import { flowAt } from '../world/forms.ts';
import { sharesAt } from '../world/worlds.ts';
import { ChunkRing } from './chunk-ring.ts';
import type { GroundPictures } from './ground-pictures.ts';
import type { Roster } from '../life/roster.ts';
import { laneAt, RUN } from '../life/stampede.ts';
import { BODIES, BODY, MAP_ROWS, SLOTS, TRAIL, TREADERS } from './world.wgsl.ts';

const WIDE = COLUMNS + 1;
const TRAILS = 4 + SLOTS * 4 + BODIES * 4;
const TREAD = TRAILS + TRAIL * 4;
const WORLD_FLOATS = TREAD + TREADERS * 4;
/** Metres from the camera within which a herd bends the plants, and the radius of one of its animals. */
const HERD = { far: 32, wide: 0.24 };
/** Balls of the trunk of an animal: the bone, and the radius in metres. The feet follow after them. */
const TRUNK = { lion: [['pelvis', 0.3], ['chest', 0.33]], lioness: [['pelvis', 0.27], ['chest', 0.29]], gazelle: [['pelvis', 0.19], ['chest', 0.19]], cub: [['pelvis', 0.11], ['chest', 0.12]] } as const;
const FOOT = { lion: 0.1, lioness: 0.09, gazelle: 0.045, cub: 0.045 } as const;

export function worldLayout(device: GPUDevice): GPUBindGroupLayout {
  const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT | GPUShaderStage.COMPUTE;
  const layers = { visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '2d-array' as const } };
  return device.createBindGroupLayout({
    label: 'world', entries: [
      { binding: 0, visibility, buffer: {} },
      { binding: 1, visibility, texture: { sampleType: 'unfilterable-float' } }, { binding: 2, visibility, texture: { sampleType: 'unfilterable-float' } },
      { binding: 3, visibility, texture: {} }, { binding: 4, ...layers }, { binding: 5, ...layers }, { binding: 6, visibility, sampler: {} }, { binding: 7, visibility, texture: {} },
    ],
  });
}

/** The land on the graphics card: brings finished pieces into the maps, and tells the shaders where the camera and the animals are. */
export class LandView {
  readonly ring: ChunkRing;
  readonly group: GPUBindGroup;
  /** All things of all slots. */
  readonly things: GPUBuffer;
  readonly numbers = new Float32Array(WORLD_FLOATS);
  private readonly buffer: GPUBuffer;
  private readonly device: GPUDevice;
  private readonly landMap: GPUTexture;
  private readonly wayMap: GPUTexture;
  private readonly shadeMap: GPUTexture;
  private readonly glowMap: GPUTexture;
  private readonly flow: [number, number] = [0, 0];
  private readonly wayRows = new Float32Array(CHUNK * 8);

  constructor(device: GPUDevice, layout: GPUBindGroupLayout, options: { ring: ChunkRing; pictures: GroundPictures; mostThings: number }) {
    const { ring, pictures: { colors, slopes }, mostThings } = options;
    const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST;
    this.device = device;
    this.ring = ring;
    // Nobody ran here yet: all tracks are far away.
    this.numbers.fill(1e4, TRAILS, TREAD);
    this.landMap = device.createTexture({ label: 'land map', size: [WIDE, MAP_ROWS], format: 'rgba32float', usage });
    this.wayMap = device.createTexture({ label: 'way map', size: [2, MAP_ROWS], format: 'rgba32float', usage });
    this.shadeMap = device.createTexture({ label: 'shade map', size: [SHADE_WIDTH, MAP_ROWS * 2], format: 'r8unorm', usage });
    this.glowMap = device.createTexture({ label: 'glow map', size: [SHADE_WIDTH, MAP_ROWS * 2], format: 'rgba8unorm', usage });
    this.buffer = device.createBuffer({ label: 'world', size: this.numbers.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.things = device.createBuffer({ label: 'things', size: SLOTS * mostThings * THING_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const evenly = device.createSampler({ label: 'evenly', addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 });
    const pictures = [this.landMap, this.wayMap, this.shadeMap].map((texture) => texture.createView());
    this.group = device.createBindGroup({
      label: 'world', layout,
      entries: [{ buffer: this.buffer }, ...pictures, colors.createView({ dimension: '2d-array' }), slopes.createView({ dimension: '2d-array' }), evenly, this.glowMap.createView()].map((resource, binding) => ({ binding, resource })),
    });
  }

  /** Brings one finished piece of land to the card. false when none was ready. */
  bring(): boolean {
    const made = this.ring.take();
    if (made) this.upload(made);
    return made !== null;
  }

  private upload({ chunk, land, shade, glow, things }: Chunk): void {
    const { device: { queue }, wayRows } = this;
    const slot = ChunkRing.slotOf(chunk);
    const y = slot * CHUNK;
    // The last row of a piece is the first one of the next piece, so it stays out.
    queue.writeTexture({ texture: this.landMap, origin: [0, y] }, land, { bytesPerRow: WIDE * 16 }, [WIDE, ROWS - 1]);
    queue.writeTexture({ texture: this.shadeMap, origin: [0, y * 2] }, shade, { bytesPerRow: SHADE_WIDTH }, [SHADE_WIDTH, SHADE_ROWS]);
    queue.writeTexture({ texture: this.glowMap, origin: [0, y * 2] }, glow, { bytesPerRow: SHADE_WIDTH * 4 }, [SHADE_WIDTH, SHADE_ROWS]);
    for (let row = 0; row < CHUNK; row++) {
      const s = chunk * CHUNK + row;
      wayRows[row * 8] = wayX(s);
      const shares = sharesAt(s);
      for (let k = 0; k < shares.length; k++) wayRows[row * 8 + 1 + k] = shares[k];
      wayRows.set(flowAt(s, this.flow), row * 8 + 6);
    }
    queue.writeTexture({ texture: this.wayMap, origin: [0, y] }, wayRows, { bytesPerRow: 32 }, [2, CHUNK]);
    queue.writeBuffer(this.things, (slot * this.things.size) / SLOTS, things);
  }

  /** The numbers of this frame. `runs`: who bends the plants and takes light from the ground. */
  see({ position: [x, y, z] }: Camera, seconds: number, runs?: { chase: Chase; herds: Roster }): void {
    const { numbers, ring } = this;
    // 64-bit numbers: the rest within the maps is exact, however long the chase runs.
    const s = -z;
    numbers[0] = s - Math.floor(s / MAP_ROWS) * MAP_ROWS;
    numbers[1] = x;
    numbers[2] = y;
    numbers[3] = seconds - Math.floor(seconds / 1024) * 1024;
    for (let slot = 0; slot < SLOTS; slot++) {
      const chunk = ring.held[slot];
      const o = 4 + slot * 4;
      const isThere = !Number.isNaN(chunk);
      numbers[o] = isThere ? chunk * CHUNK - s : 0;
      numbers[o + 1] = slot * CHUNK;
      numbers[o + 2] = ring.counts[slot];
      numbers[o + 3] = isThere ? 1 : 0;
    }
    if (runs) this.putRunners(runs.chase, z);
    if (runs) this.putHerds(s, seconds, runs.herds);
    this.device.queue.writeBuffer(this.buffer, 0, numbers);
  }

  private putRunners({ lion, lioness, gazelle, cub }: Chase, z: number): void {
    this.putBodies(0, 'lion', lion, z);
    this.putBodies(BODY, 'gazelle', gazelle, z);
    this.putBodies(BODY * 2, 'lioness', lioness, z);
    this.putBodies(BODY * 3, 'cub', cub, z);
    this.putTrail(0, lion);
    this.putTrail(1, gazelle);
    this.putTrail(2, lioness);
    this.putTrail(3, cub);
  }

  /** Metres along the way from the camera to the nearest end of a piece of land. */
  farTo(slot: number): number {
    const begin = this.numbers[4 + slot * 4];
    return Math.max(begin, -begin - CHUNK, 0);
  }

  private putTrail(which: number, runner: Runner): void {
    const { numbers } = this;
    for (let k = 0; k < TRAIL; k++) numbers[TRAILS + which * TRAIL + k] = runner.wayAt(runner.s - k) - numbers[1];
  }

  private putHerds(s: number, seconds: number, herds: Roster): void {
    const { numbers } = this;
    let o = TREAD;
    for (let chunk = Math.floor((s - RUN) / CHUNK); chunk <= Math.floor((s + HERD.far) / CHUNK); chunk++) for (const member of herds.of(chunk) ?? []) {
      if (!member.lane || o === WORLD_FLOATS) continue;
      const at = laneAt(member, seconds);
      if (Math.abs(at.s - s) > HERD.far) continue;
      numbers[o++] = at.x - numbers[1];
      numbers[o++] = 0;
      numbers[o++] = s - at.s;
      numbers[o++] = HERD.wide * member.size;
    }
    numbers.fill(0, o);
  }

  private putBodies(first: number, who: keyof typeof TRUNK, runner: Runner, z: number): void {
    const { numbers } = this;
    let o = 4 + SLOTS * 4 + first * 4;
    const { pose } = runner;
    const place = pose.ground * JOINT + 4;
    for (const [name, radius] of TRUNK[who]) {
      const joint = pose.find(name) * JOINT + 4;
      // Along the way: the body looks along its yaw.
      const [ahead, high, side] = [pose.solved[joint], pose.solved[joint + 1], pose.solved[joint + 2]];
      const [c, n] = [Math.cos(runner.yaw), Math.sin(runner.yaw)];
      numbers[o++] = pose.joints[place] + c * ahead + n * side;
      numbers[o++] = pose.joints[place + 1] + high - radius * 0.7;
      numbers[o++] = pose.joints[place + 2] - n * ahead + c * side;
      numbers[o++] = radius;
    }
    for (const leg of LEGS) {
      const foot = runner.feet[leg];
      numbers[o++] = foot.x - numbers[1];
      numbers[o++] = foot.y + FOOT[who] * 0.8 - numbers[2];
      numbers[o++] = -foot.s - z;
      numbers[o++] = FOOT[who];
    }
  }
}
