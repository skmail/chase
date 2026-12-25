import { JOINT } from '../engine/animation/skeleton.ts';
import type { Camera } from '../engine/camera/camera.ts';
import type { Renderer } from '../engine/render/renderer.ts';
import { Chase } from './chase/chase.ts';
import { crane } from './chase/crane.ts';
import type { Runner } from './chase/runner.ts';
import type { BakedObject } from './objects/baked-file.ts';
import type { ObjectId } from './objects/catalogue.ts';
import { Actor, Animals, makeAnimalPipelines, type AnimalPipelines } from './render/animals.ts';
import { Ground, makeGroundPipeline } from './render/ground.ts';
import { packedLayout, PackedLoader, type PackedPart } from './render/packed-object.ts';
import { makeThingPipelines, Obstacles, type ThingPipelines } from './render/things.ts';
import { wayX } from './world/land.ts';

export interface SceneFiles { lion: BakedObject; gazelle: BakedObject; land: BakedObject; obstacles: BakedObject[] }
export interface ScenePipelines { packed: GPUBindGroupLayout; animals: AnimalPipelines; ground: GPURenderPipeline; things: ThingPipelines }

export async function makeScenePipelines(device: GPUDevice, frame: GPUBindGroupLayout): Promise<ScenePipelines> {
  const packed = packedLayout(device);
  const [animals, ground, things] = await Promise.all([makeAnimalPipelines(device, frame, packed), makeGroundPipeline(device, frame, packed), makeThingPipelines(device, frame, packed)]);
  return { packed, animals, ground, things };
}

function bonesOf({ head }: BakedObject) {
  if (!head.rig) throw new Error(`${head.id} has no bones.`);
  return head.rig.skeleton;
}

/** The chase as it is seen: moves both animals and the camera, and gives them to the renderer. */
export class ChaseScene {
  readonly chase: Chase;
  /** The tools can put another one here to look from another side. */
  watch: (camera: Camera, chase: Chase) => void = crane;
  private readonly lion: Actor;
  private readonly gazelle: Actor;
  private readonly animals: Animals;
  private readonly obstacles: Obstacles;
  private readonly land: PackedPart[] = [];

  constructor(device: GPUDevice, { lion, gazelle }: SceneFiles, { animals, things }: ScenePipelines) {
    this.obstacles = new Obstacles(device, things);
    this.chase = new Chase({ lion: bonesOf(lion), gazelle: bonesOf(gazelle) }, { wayX, height: () => 0 });
    this.lion = new Actor(this.chase.lion.pose);
    this.gazelle = new Actor(this.chase.gazelle.pose);
    this.animals = new Animals(device, animals, [this.lion, this.gazelle]);
  }

  /** Load work on the main thread, in small steps. */
  *load(renderer: Renderer, device: GPUDevice, files: SceneFiles, { packed, ground }: ScenePipelines): Generator<void, void> {
    const loader = new PackedLoader(device, packed);
    yield* loader.load(files.lion, this.lion.parts);
    yield* loader.load(files.gazelle, this.gazelle.parts);
    yield* loader.load(files.land, this.land);
    for (const object of files.obstacles) {
      const parts: PackedPart[] = [];
      yield* loader.load(object, parts);
      this.obstacles.parts[object.head.id as ObjectId] = parts;
    }
    renderer.add(this.animals, this.obstacles, new Ground(ground, this.land[0]));
  }

  /** Puts everything where it is at this moment. */
  at(seconds: number, camera: Camera): void {
    const { chase } = this;
    chase.at(seconds);
    this.watch(camera, chase);
    this.obstacles.see(camera);
    this.put(0, this.lion, chase.lion, camera);
    this.put(1, this.gazelle, chase.gazelle, camera);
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
