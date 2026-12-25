import { JOINT } from '../engine/animation/skeleton.ts';
import type { Camera } from '../engine/camera/camera.ts';
import type { Renderer } from '../engine/render/renderer.ts';
import { writeLook } from '../engine/render/look.ts';
import { Chase } from './chase/chase.ts';
import { chaseCar } from './chase/chase-car.ts';
import type { Runner } from './chase/runner.ts';
import { ChunkRing } from './land/chunk-ring.ts';
import { drawGroundPictures, GROUND_KINDS, makeFlatPipeline } from './land/ground-pictures.ts';
import { Ground, makeGroundPipelines, type GroundPipelines } from './land/ground.ts';
import { LandView, worldLayout } from './land/land-view.ts';
import { makeThingPipelines, Things, type LoadedThing, type ThingPipelines } from './land/things.ts';
import { LEVELS } from './land/things.wgsl.ts';
import { LOOKS } from './look.ts';
import type { BakedObject } from './objects/baked-file.ts';
import type { ObjectId } from './objects/catalogue.ts';
import { Actor, Animals, makeAnimalPipelines, type AnimalPipelines } from './render/animals.ts';
import { packedLayout, PackedLoader, type PackedPart } from './render/packed-object.ts';
import { MOST_THINGS, type Chunk } from './world/chunk-job.ts';
import { WALL_KINDS } from './world/canyon.ts';
import { heightAt, wayX } from './world/land.ts';
import { OBSTACLE_KINDS } from './world/obstacles.ts';
import { PLANTINGS } from './world/planting.ts';
import { ROUND, sharesAt } from './world/worlds.ts';

/** What stands in the worlds of the chase. */
const STANDING: readonly ObjectId[] = [...new Set([...OBSTACLE_KINDS, ...WALL_KINDS, ...PLANTINGS.filter(({ world }) => ROUND.includes(world)).map(({ id }) => id)])];
export const SCENE_OBJECTS: readonly ObjectId[] = ['lion', 'gazelle', ...GROUND_KINDS, ...STANDING];

export type SceneFiles = ReadonlyMap<ObjectId, BakedObject>;
export interface ScenePipelines { packed: GPUBindGroupLayout; world: GPUBindGroupLayout; animals: AnimalPipelines; flat: GPURenderPipeline; ground: GroundPipelines; things: ThingPipelines }
export interface SceneParts { device: GPUDevice; renderer: Renderer; files: SceneFiles; pipelines: ScenePipelines; makeLand: (chunk: number) => Promise<Chunk> }

export async function makeScenePipelines(device: GPUDevice, frame: GPUBindGroupLayout): Promise<ScenePipelines> {
  const packed = packedLayout(device);
  const world = worldLayout(device);
  const [animals, flat, ground, things] = await Promise.all([
    makeAnimalPipelines(device, { frame, packed, world }), makeFlatPipeline(device, frame, packed), makeGroundPipelines(device, frame, world), makeThingPipelines(device, { frame, packed, world }),
  ]);
  return { packed, world, animals, flat, ground, things };
}

function bonesOf({ head }: BakedObject) {
  if (!head.rig) throw new Error(`${head.id} has no bones.`);
  return head.rig.skeleton;
}

/** The chase as it is seen: moves both animals, the land and the camera, and gives them to the renderer. */
export class ChaseScene {
  readonly chase: Chase;
  /** The tools can put another one here to look from another side. */
  watch: (camera: Camera, chase: Chase) => void = chaseCar;
  private readonly given: SceneParts;
  private readonly lion: Actor;
  private readonly gazelle: Actor;
  private readonly animals: Animals;
  private readonly ring: ChunkRing;
  private land: LandView | undefined;

  constructor(given: SceneParts) {
    const { device, pipelines, makeLand } = given;
    this.given = given;
    this.chase = new Chase({ lion: bonesOf(this.file('lion')), gazelle: bonesOf(this.file('gazelle')) }, { wayX, height: heightAt });
    this.lion = new Actor(this.chase.lion.pose);
    this.gazelle = new Actor(this.chase.gazelle.pose);
    this.animals = new Animals(device, pipelines.animals, [this.lion, this.gazelle]);
    this.ring = new ChunkRing(makeLand);
  }

  private file(id: ObjectId): BakedObject {
    const file = this.given.files.get(id);
    if (!file) throw new Error(`${id} is not in SCENE_OBJECTS.`);
    return file;
  }

  /** Load work on the main thread, in small steps. */
  *load(): Generator<void, void> {
    const { device, renderer, pipelines } = this.given;
    const loader = new PackedLoader(device, pipelines.packed);
    [this.lion.parts] = yield* loader.load(this.file('lion'), 1);
    [this.gazelle.parts] = yield* loader.load(this.file('gazelle'), 1);
    const kinds: PackedPart[] = [];
    for (const id of GROUND_KINDS) kinds.push((yield* loader.load(this.file(id), 1))[0][0]);
    const pictures = drawGroundPictures(device, pipelines.flat, renderer.frameGroup, kinds);
    yield;
    const loaded: LoadedThing[] = [];
    for (const id of STANDING) {
      const levels = yield* loader.load(this.file(id), LEVELS);
      // The litter comes on a plate of ground with stones. Only its leaves lie on our land.
      loaded.push({ object: this.file(id), levels: id === 'litter' ? levels.map((parts) => parts.filter(({ name }) => !name.startsWith('ground'))) : levels });
    }
    this.land = new LandView(device, pipelines.world, { ring: this.ring, pictures, mostThings: MOST_THINGS });
    this.animals.world = this.land.group;
    const things = new Things(device, pipelines.things, { land: this.land, frame: renderer.frameGroup, loaded });
    renderer.add(this.animals, things, new Ground(device, pipelines.ground, this.land));
  }

  /** Load work, and for a jump in time: all land that is seen at this moment. */
  async landAt(seconds: number): Promise<void> {
    this.chase.at(seconds);
    await this.ring.fill(this.chase.s);
    while (this.land?.bring());
  }

  /** Puts everything where it is at this moment. */
  at(seconds: number, camera: Camera, look: Float32Array): void {
    const { chase, ring, land } = this;
    chase.at(seconds);
    ring.follow(chase.s);
    land!.bring();
    this.watch(camera, chase);
    this.put(0, this.lion, chase.lion, camera);
    this.put(1, this.gazelle, chase.gazelle, camera);
    land!.see(camera, chase, seconds);
    writeLook(look, LOOKS, sharesAt(chase.s), heightAt(wayX(chase.s), chase.s) - camera.position[1]);
  }

  private put(number: number, actor: Actor, { pose, x, y, s }: Runner, { position }: Camera): void {
    const place = pose.ground * JOINT + 4;
    pose.joints[place] = x - position[0];
    pose.joints[place + 1] = y - position[1];
    // 64-bit numbers: the difference is exact, however long the chase runs.
    pose.joints[place + 2] = -s - position[2];
    actor.write(this.animals.bones, number);
  }
}
