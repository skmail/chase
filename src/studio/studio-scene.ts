import type { Camera } from '../engine/camera/camera.ts';
import type { Drawing } from '../engine/render/drawing.ts';
import { HAZE, HORIZON, MIST, SUN_HAZE, writeLook } from '../engine/render/look.ts';
import type { Renderer } from '../engine/render/renderer.ts';
import { ChunkRing } from '../game/land/chunk-ring.ts';
import { makeGroundPictures } from '../game/land/ground-pictures.ts';
import { LandView, worldLayout } from '../game/land/land-view.ts';
import { makeThingPipelines, Things, type ThingPipelines } from '../game/land/things.ts';
import { makeLifePipelines, type LifePipelines } from '../game/life/life.ts';
import { lightAt, LOOKS } from '../game/look.ts';
import type { BakedObject } from '../game/objects/baked-file.ts';
import { makeAnimalPipelines, type AnimalPipelines } from '../game/render/animals.ts';
import { packedLayout, PackedLoader, type PackedPart } from '../game/render/packed-object.ts';
import { MOST_THINGS, type Chunk } from '../game/world/chunk-job.ts';
import { wayX } from '../game/world/land.ts';
import { Beast } from './beast.ts';
import type { Exhibit } from './exhibits.ts';
import { Floor, makeFloorPipeline } from './floor.ts';
import type { Orbit } from './orbit.ts';
import { RunnerView } from './runner.ts';
import { Walk } from './walk.ts';

const RUNNERS: ReadonlySet<string> = new Set(['lion', 'lioness', 'cub', 'gazelle']);
/** The key light comes over the left shoulder of the camera when an object is seen for the first time. */
const SUN = { yaw: Math.PI - 0.15, pitch: 0.74 } as const;
/** A long lens: things keep their proportions. */
const LENS = 0.46;
/** Air around an object, in parts of its size. */
const ROOM = 1.3;
/** The floor melts into the air behind the object: metres of clear air for each metre to the camera, at least so many, and the part of the mist that stays. */
const AIR = { each: 6, least: 26, mist: 0.12 } as const;
export interface StudioPipelines { packed: GPUBindGroupLayout; world: GPUBindGroupLayout; animals: AnimalPipelines; things: ThingPipelines; life: LifePipelines; floor: GPURenderPipeline }
/** Only what one object needs: no ground, no water and no dust. */
export async function makeStudioPipelines(device: GPUDevice, frame: GPUBindGroupLayout): Promise<StudioPipelines> {
  const layouts = { frame, packed: packedLayout(device), world: worldLayout(device) };
  const [animals, things, life, floor] = await Promise.all([makeAnimalPipelines(device, layouts), makeThingPipelines(device, layouts), makeLifePipelines(device, layouts), makeFloorPipeline(device, frame)]);
  return { packed: layouts.packed, world: layouts.world, animals, things, life, floor };
}

interface Shown { exhibit: Exhibit; size: readonly [wide: number, high: number]; walk: Walk | null; view: Beast | RunnerView | null }
/** Draws the animal that is shown now. */
class Place implements Drawing {
  shown: Shown | null = null;
  prepare(): void { this.shown?.view?.prepare(); }
  light(pass: GPUComputePassEncoder): void { const view = this.shown?.view; if (view instanceof RunnerView) view.light(pass); }
  cast(pass: GPURenderPassEncoder): void { this.shown?.view?.cast(pass); }
  draw(pass: GPURenderPassEncoder): void { this.shown?.view?.draw(pass); }
}

/** One object of the game on a plain floor, in the light of its own world. */
export class StudioScene {
  private readonly device: GPUDevice;
  private readonly renderer: Renderer;
  private readonly pipelines: StudioPipelines;
  private readonly orbit: Orbit;
  private readonly loader: PackedLoader;
  private readonly ring: ChunkRing;
  private readonly land: LandView;
  private readonly things: Things;
  private readonly place = new Place();
  private last = 0;

  constructor(given: { device: GPUDevice; renderer: Renderer; pipelines: StudioPipelines; orbit: Orbit; makeLand: (chunk: number) => Promise<Chunk> }) {
    const { device, renderer, pipelines, orbit, makeLand } = given;
    this.device = device;
    this.renderer = renderer;
    this.pipelines = pipelines;
    this.orbit = orbit;
    this.loader = new PackedLoader(device, pipelines.packed);
    this.ring = new ChunkRing(makeLand);
    this.land = new LandView(device, pipelines.world, { ring: this.ring, pictures: makeGroundPictures(device, 1), mostThings: MOST_THINGS });
    this.things = new Things(device, pipelines.things, { land: this.land, frame: renderer.frameGroup, loaded: [] });
    renderer.add(this.place, this.things, new Floor(pipelines.floor));
  }

  get isShown(): boolean { return this.place.shown !== null; }
  get walk(): Walk | null { return this.place.shown?.walk ?? null; }

  private load(object: BakedObject): PackedPart[] {
    const work = this.loader.load(object, 1);
    for (;;) {
      const step = work.next();
      if (step.done) return step.value[0];
    }
  }

  /** Asks for the place of an object. */
  prepare(exhibit: Exhibit): Promise<void> { return this.ring.fill(exhibit.s); }

  /** Another object takes the place, or the same one with other settings: then the camera and the move go on. */
  show(exhibit: Exhibit, file: BakedObject): void {
    const { place, device, pipelines, land: { group: world } } = this;
    const old = place.shown;
    if (old) {
      this.loader.release(old.exhibit.id);
      const { view } = old;
      if (view) void device.queue.onSubmittedWorkDone().then(() => { view.destroy(); });
    }
    const { min, max, rig } = file.head;
    const parts = this.load(file);
    const isSame = old?.exhibit === exhibit;
    let [walk, view]: [Shown['walk'], Shown['view']] = [null, null];
    if (rig) {
      const isRunner = RUNNERS.has(exhibit.id);
      walk = new Walk(rig.moves, isRunner && exhibit.id !== 'gazelle');
      if (isSame && old.walk) walk.goOn(old.walk);
      view = isRunner ? new RunnerView(device, pipelines.animals, { world, file, parts }) : new Beast(device, pipelines.life, { world, file, parts });
    }
    this.things.only(rig ? null : { object: file, levels: [exhibit.id === 'litter' ? parts.filter(({ name }) => !name.startsWith('ground')) : parts] });
    const wide = Math.max(max[0] - min[0], max[2] - min[2]);
    place.shown = { exhibit, size: [wide, max[1]], walk, view };
    if (!isSame) this.orbit.reset(this.fit());
  }

  /** The same object with its sharp pictures. */
  sharpen(file: BakedObject): void {
    const work = this.loader.renew(file);
    while (!work.next().done);
    if (!this.place.shown?.view) this.things.recount();
  }

  /** Metres from which all of the object is seen. */
  private fit(): number {
    const { size: [wide, high], walk } = this.place.shown!;
    const tall = Math.tan(LENS / 2);
    // A bird opens its wings.
    const grown = walk?.isFlying ? 2.1 : 1;
    return (Math.max(high / 2 / tall, (wide * grown) / 2 / (tall * Math.min(this.renderer.aspect, 1.6))) + wide * 0.35) * ROOM;
  }

  /** The light and the air of its own world. `high`: metres of the camera over the floor. */
  private shine({ s }: Exhibit, high: number, away: number): void {
    const { look } = this.renderer;
    writeLook(look, LOOKS, lightAt(s), { sun: SUN, floor: -high });
    look[HAZE] = Math.max(AIR.least, away * AIR.each);
    look[MIST] *= AIR.mist;
    // The haze around the sun would lay its yellow over the whole view.
    for (let c = 0; c < 3; c++) look[SUN_HAZE + c] += (look[HORIZON + c] - look[SUN_HAZE + c]) * 0.65;
  }

  at(seconds: number, camera: Camera): void {
    const { place: { shown }, renderer: { lens }, land, ring, orbit } = this;
    const passed = Math.min(Math.max(seconds - this.last, 0), 0.1);
    this.last = seconds;
    if (!shown) return;
    const { exhibit, size: [wide, high], walk, view } = shown;
    walk?.step(passed);
    const [x, y, z] = [wayX(exhibit.s) + (walk?.x ?? 0), walk?.up ?? 0, -exhibit.s + (walk?.z ?? 0)];
    camera.fov = LENS;
    const middle = [x, (walk?.lift ?? 0) + high / 2, z] as const;
    const away = orbit.aim(camera, passed, { middle, turned: walk?.angle ?? 0, fit: this.fit() });
    ring.follow(exhibit.s);
    while (land.bring());
    this.loader.sharpen();
    const { position } = camera;
    view?.at(walk!, [x - position[0], y - position[1], z - position[2]], seconds);
    land.see(camera, seconds);
    this.shine(exhibit, position[1], away);
    const radius = Math.max(wide, high) * 0.62;
    lens.follow(0, { place: middle, radius: radius * 1.4, floor: 0 });
    lens.near = Math.max(away - radius * 1.5, 0.05);
    lens.far = away + radius * 2.5;
    lens.water = -1000;
  }
}
