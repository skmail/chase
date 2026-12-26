import type { Camera } from '../../engine/camera/camera.ts';
import { SCENE_FORMAT } from '../../engine/gpu/open-gpu.ts';
import { SCENE_SAMPLES, SOLID, type Drawing } from '../../engine/render/drawing.ts';
import { LEGS } from '../chase/build.ts';
import { LANDS, RUNS_FROM } from '../chase/entrance.ts';
import { POUNCE } from '../chase/entrance-times.ts';
import type { AnimalName, Chase } from '../chase/chase.ts';
import { SPEED } from '../chase/story.ts';
import type { Roster } from '../life/roster.ts';
import { dustOf, RUN } from '../life/stampede.ts';
import { CHUNK } from '../world/land.ts';
import { BURST_FLOATS, FLECKS_WGSL, MOTES, PIECES } from './flecks.wgsl.ts';

export interface FleckPipelines { thrown: GPURenderPipeline; drifting: GPURenderPipeline; bursts: GPUBindGroupLayout }

export async function makeFleckPipelines(device: GPUDevice, frame: GPUBindGroupLayout, world: GPUBindGroupLayout): Promise<FleckPipelines> {
  const bursts = device.createBindGroupLayout({ label: 'steps', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const layout = device.createPipelineLayout({ label: 'flecks', bindGroupLayouts: [frame, world, bursts] });
  const module = device.createShaderModule({ label: 'flecks', code: FLECKS_WGSL });
  const make = (entryPoint: 'thrown' | 'drifting') => device.createRenderPipelineAsync({
    label: entryPoint, layout, vertex: { module, entryPoint }, multisample: { count: SCENE_SAMPLES }, depthStencil: { ...SOLID, depthWriteEnabled: false },
    // Alpha stays as it is: the lens reads from it where water lies.
    fragment: { module, entryPoint: 'fleck', targets: [{ format: SCENE_FORMAT, blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }] },
  });
  const [thrown, drifting] = await Promise.all([make('thrown'), make('drifting')]);
  return { thrown, drifting, bursts };
}

/** Seconds in which everything that a step threw up is down again. */
const LONGEST = 1.55;
/** Steps that one frame shows: all animals, all legs. */
const MOST = 72 + 128;
/** Metres from the camera at which the dust of a herd is seen, and how strong it is. */
const HERD = { far: 75, strength: 0.95 };
/** Where the feet push off for the pounce, and where they come down after it. */
const POUNCED = [-0.3, 0.05, 0.35].flatMap((d) => [{ at: POUNCE + 0.04, s: 71.9 + d * 0.6, d, strength: 2.3 }, { at: LANDS - 0.02, s: 79.7 - d * 0.5, d: d * 1.4, strength: 2.6 }]);
const STRENGTH = { lion: 1, lioness: 0.9, gazelle: 0.55 } as const;

/** Earth, dust, leaves and water that the feet throw up, and what drifts in the air. A pure function of the chase, like the feet themselves. */
export class Flecks implements Drawing {
  private readonly device: GPUDevice;
  private readonly pipelines: FleckPipelines;
  private readonly world: GPUBindGroup;
  private readonly numbers = new Float32Array(MOST * BURST_FLOATS);
  private readonly buffer: GPUBuffer;
  private readonly group: GPUBindGroup;
  private count = 0;

  constructor(device: GPUDevice, pipelines: FleckPipelines, world: GPUBindGroup) {
    this.device = device;
    this.pipelines = pipelines;
    this.world = world;
    this.buffer = device.createBuffer({ label: 'steps', size: this.numbers.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.group = device.createBindGroup({ label: 'steps', layout: pipelines.bursts, entries: [{ binding: 0, resource: { buffer: this.buffer } }] });
  }

  at(chase: Chase, camera: Camera, herds: Roster): void {
    this.count = 0;
    this.read(chase, 'lion', camera);
    this.read(chase, 'lioness', camera);
    this.read(chase, 'gazelle', camera);
    this.readHerds(chase, camera, herds);
    this.readPounce(chase, camera);
  }

  /** The leap out of the cover tears up the ground, and the landing throws up a wall of leaves. */
  private readPounce({ seconds, lion, land }: Chase, { position }: Camera): void {
    const { numbers } = this;
    for (const [k, { at, s, d, strength }] of POUNCED.entries()) {
      const age = seconds - at;
      if (age < 0 || age > LONGEST || this.count === MOST) continue;
      const x = lion.wayAt(s) + d;
      numbers.set([x - position[0], land.height(x, s) - position[1], -s - position[2], age, 0, -1, strength, 401 + k * 13], this.count++ * BURST_FLOATS);
    }
  }

  private readHerds({ s, seconds, land }: Chase, { position }: Camera, herds: Roster): void {
    const { numbers } = this;
    for (let chunk = Math.floor((s - RUN) / CHUNK); chunk <= Math.floor((s + HERD.far) / CHUNK); chunk++) for (const member of herds.of(chunk) ?? []) {
      dustOf(member, seconds, LONGEST, (cloud) => {
        if (this.count === MOST || Math.abs(cloud.s - s) > HERD.far) return;
        const o = this.count++ * BURST_FLOATS;
        numbers[o] = cloud.x - position[0];
        numbers[o + 1] = land.height(cloud.x, cloud.s) - position[1];
        numbers[o + 2] = -cloud.s - position[2];
        numbers[o + 3] = cloud.age;
        numbers[o + 4] = 0;
        numbers[o + 5] = -1;
        numbers[o + 6] = HERD.strength;
        numbers[o + 7] = cloud.number % 509;
      });
    }
  }

  private read(chase: Chase, who: AnimalName, { position }: Camera): void {
    const { land } = chase;
    const runner = chase[who];
    const { rhythm, build, s } = runner;
    const strides = rhythm.strides(s);
    const runsFrom = who === 'lioness' ? 0 : RUNS_FROM[who];
    // Slow feet throw nothing up.
    const pace = who === 'lion' ? chase.male.pace : who === 'lioness' ? chase.female.pace : 1;
    if (pace < 0.25 || Math.abs(s - chase.s) > 40) return;
    for (const leg of LEGS) {
      const hip = leg.endsWith('Front') ? build.nose * 0.45 : -build.rump * 0.7;
      for (let number = rhythm.last(leg, strides); number >= 0 && this.count < MOST; number--) {
        const step = rhythm.step(leg, number);
        const age = (s - step.s + build.stance[leg.endsWith('Front') ? 'front' : 'hind']) / SPEED;
        if (age > LONGEST || step.s < runsFrom) break;
        const at = step.s + hip;
        const x = runner.wayAt(at) + (leg.startsWith('right') ? 1 : -1) * 0.08;
        const o = this.count++ * BURST_FLOATS;
        const { numbers } = this;
        // On a rock and at the end of a leap a foot comes down from high above.
        const falls = Math.max(rhythm.high(step.s - 1.6), runner.raised(step.s - 1.6)) - runner.raised(step.s);
        numbers[o] = x - position[0];
        numbers[o + 1] = land.height(x, at) + runner.raised(step.s) - position[1];
        numbers[o + 2] = -at - position[2];
        numbers[o + 3] = Math.max(age, 0);
        numbers[o + 4] = Math.cos(runner.yaw);
        numbers[o + 5] = -Math.sin(runner.yaw);
        numbers[o + 6] = STRENGTH[who] * pace * (1 + Math.min(Math.max(falls, 0), 0.8) * 1.4);
        numbers[o + 7] = (number * 4 + LEGS.indexOf(leg)) % 509;
      }
    }
  }

  prepare(): void { if (this.count > 0) this.device.queue.writeBuffer(this.buffer, 0, this.numbers, 0, this.count * BURST_FLOATS); }

  draw(pass: GPURenderPassEncoder): void {
    pass.setBindGroup(1, this.world);
    pass.setBindGroup(2, this.group);
    if (this.count > 0) {
      pass.setPipeline(this.pipelines.thrown);
      pass.draw(6, this.count * PIECES);
    }
    pass.setPipeline(this.pipelines.drifting);
    pass.draw(6, MOTES);
  }
}
