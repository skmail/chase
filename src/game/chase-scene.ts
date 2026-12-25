import type { Place } from '../engine/animation/skeleton.ts';
import type { Camera } from '../engine/camera/camera.ts';
import type { Renderer } from '../engine/render/renderer.ts';
import { Chase, type Runner } from './chase/chase.ts';
import { follow } from './chase/follow-camera.ts';
import { gaitOf } from './chase/gaits.ts';
import type { BakedObject } from './objects/baked-file.ts';
import type { Animal } from './objects/read-animal.ts';
import { Actor, Animals, makeAnimalPipelines, type AnimalPipelines } from './render/animals.ts';
import { Ground, makeGroundPipeline } from './render/ground.ts';
import { packedLayout, PackedLoader, type PackedPart } from './render/packed-object.ts';

export interface SceneFiles { lion: Animal; gazelle: Animal; land: BakedObject }
export interface ScenePipelines { packed: GPUBindGroupLayout; animals: AnimalPipelines; ground: GPURenderPipeline }

export async function makeScenePipelines(device: GPUDevice, frame: GPUBindGroupLayout): Promise<ScenePipelines> {
  const packed = packedLayout(device);
  const [animals, ground] = await Promise.all([makeAnimalPipelines(device, frame, packed), makeGroundPipeline(device, frame, packed)]);
  return { packed, animals, ground };
}

/** The objects look along +x, and the way goes along -z. */
const AHEAD = Math.PI / 2;

/** The chase as it is seen: moves both animals and the camera, and gives them to the renderer. */
export class ChaseScene {
  readonly chase: Chase;
  /** The tools can put another one here to look from another side. */
  watch: (camera: Camera, chase: Chase) => void = follow;
  private readonly lion: Actor;
  private readonly gazelle: Actor;
  private readonly animals: Animals;
  private readonly land: PackedPart[] = [];
  private readonly place: Place = { x: 0, y: 0, z: 0, yaw: AHEAD };
  private readonly step = { phase: 0, place: this.place };

  constructor(device: GPUDevice, { lion, gazelle }: SceneFiles, { animals }: ScenePipelines) {
    this.chase = new Chase({ lion: gaitOf(lion, 'Run'), gazelle: gaitOf(gazelle, 'Leap') });
    this.lion = new Actor(lion);
    this.gazelle = new Actor(gazelle);
    this.animals = new Animals(device, animals, [this.lion, this.gazelle]);
  }

  /** Load work on the main thread, in small steps. */
  *load(renderer: Renderer, device: GPUDevice, files: SceneFiles, { packed, ground }: ScenePipelines): Generator<void, void> {
    const loader = new PackedLoader(device, packed);
    yield* loader.load(files.lion, this.lion.parts);
    yield* loader.load(files.gazelle, this.gazelle.parts);
    yield* loader.load(files.land, this.land);
    renderer.add(this.animals, new Ground(ground, this.land[0]));
  }

  /** Puts everything where it is at this moment. */
  at(seconds: number, camera: Camera): void {
    const { chase } = this;
    chase.at(seconds);
    this.watch(camera, chase);
    this.move(0, this.lion, chase.lion, camera);
    this.move(1, this.gazelle, chase.gazelle, camera);
  }

  private move(number: number, actor: Actor, { gait, phase, s }: Runner, { position: [x, y, z] }: Camera): void {
    const { place, step } = this;
    place.x = -x;
    place.y = -y;
    // 64-bit numbers: the difference is exact, however long the chase runs.
    place.z = -s - z;
    step.phase = phase;
    actor.move(this.animals.bones, number, gait, step);
  }
}
