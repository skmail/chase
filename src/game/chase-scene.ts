import { JOINT } from '../engine/animation/skeleton.ts';
import type { Camera } from '../engine/camera/camera.ts';
import type { Renderer } from '../engine/render/renderer.ts';
import { EXPOSURE, writeLook, HAZE, MIST, HASTE, PREY, RUSH, TUNNEL } from '../engine/render/look.ts';
import { Chase, type HuntingLion } from './chase/chase.ts';
import { chaseCar } from './chase/chase-car.ts';
import { START } from './chase/entrance-times.ts';
import { hasteAt, rushAt, tunnelAt } from './chase/heart.ts';
import { clearAt, entranceCamera, focusAt, irisAt, looksUpAt, mistAt, standingAt } from './chase/entrance.ts';
import { calmMood, lateAside, lateUp, setMood } from './chase/attention.ts';
import type { Runner } from './chase/runner.ts';
import { ChunkRing } from './land/chunk-ring.ts';
import { drawGroundPictures, GROUND_KINDS, makeFlatPipeline, makeGroundPictures, type GroundPictures } from './land/ground-pictures.ts';
import { Falls, makeFallPipelines, type FallPipelines } from './land/falls.ts';
import { Ground, makeGroundPipelines, type GroundPipelines } from './land/ground.ts';
import { LandView, worldLayout } from './land/land-view.ts';
import { makeThingPipelines, Things, type LoadedThing, type ThingPipelines } from './land/things.ts';
import { LEVELS } from './land/things.wgsl.ts';
import { Life, LIFE_LEVELS, LIFE_OBJECTS, makeLifePipelines, type LifePipelines } from './life/life.ts';
import { lightAt, LOOKS, sunAt } from './look.ts';
import { LIGHT_OF, OVERTURE, overtureCamera } from './overture.ts';
import type { BakedObject } from './objects/baked-file.ts';
import type { ObjectId } from './objects/catalogue.ts';
import { Actor, Animals, makeAnimalPipelines, type AnimalPipelines } from './render/animals.ts';
import { faceIn, poseFace, writeFace, type Face } from './render/face.ts';
import { Standing } from './render/standing.ts';
import { Flecks, makeFleckPipelines, type FleckPipelines } from './render/flecks.ts';
import { packedLayout, PackedLoader, type PackedPart } from './render/packed-object.ts';
import { MOST_THINGS, type Chunk } from './world/chunk-job.ts';
import { WALL_KINDS } from './world/canyon.ts';
import { heightAt, wayX } from './world/land.ts';
import { mirrorAt } from './world/forms.ts';
import { PERCH_KINDS } from './world/perches.ts';
import { OBSTACLE_KINDS } from './world/obstacles.ts';
import { PLANTINGS } from './world/planting.ts';
import { FILM_NEEDS, needsOf } from './world/needs.ts';
import { openDoor, ROUND, setStays, WAITS } from './world/worlds.ts';

/** What stands in the worlds of the chase. */
const STANDING: readonly ObjectId[] = [...new Set([...OBSTACLE_KINDS, ...PERCH_KINDS, ...WALL_KINDS, ...PLANTINGS.filter(({ world }) => ROUND.includes(world)).map(({ id }) => id)])];
export const SCENE_OBJECTS: readonly ObjectId[] = ['lion', 'lioness', 'gazelle', 'cub', ...GROUND_KINDS, ...STANDING, ...LIFE_OBJECTS];
/** Metres after the land that is there already at which a new world may begin: rivers, herds and slopes look so far ahead. */
const LOOKS_AHEAD = 260;
/** Milliseconds of a picture that the objects of a new world may take on their way to the card. */
const BRINGS = 2;

export type SceneFiles = Map<ObjectId, BakedObject>;
export interface ScenePipelines { packed: GPUBindGroupLayout; world: GPUBindGroupLayout; animals: AnimalPipelines; flat: GPURenderPipeline; ground: GroundPipelines; things: ThingPipelines; flecks: FleckPipelines; falls: FallPipelines; life: LifePipelines }
export interface SceneParts { device: GPUDevice; renderer: Renderer; files: SceneFiles; pipelines: ScenePipelines; makeLand: (chunk: number) => Promise<Chunk> }

export async function makeScenePipelines(device: GPUDevice, frame: GPUBindGroupLayout): Promise<ScenePipelines> {
  const packed = packedLayout(device);
  const world = worldLayout(device);
  const [animals, flat, ground, things, life, flecks, falls] = await Promise.all([
    makeAnimalPipelines(device, { frame, packed, world }), makeFlatPipeline(device, frame, packed), makeGroundPipelines(device, frame, world), makeThingPipelines(device, { frame, packed, world }), makeLifePipelines(device, { frame, packed, world }),
    makeFleckPipelines(device, frame, world), makeFallPipelines(device, frame, world),
  ]);
  return { packed, world, animals, flat, ground, things, life, flecks, falls };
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
  private lioness!: Actor;
  private cub!: Actor;
  private readonly animals: Animals;
  private readonly faces: { lion: Face; lioness: Face };
  /** The runners of the chase, by their number. */
  private readonly actors: Actor[];
  private readonly mood = calmMood();
  private readonly late = { aside: 0, up: 0, phase: 0, runs: 0, fallen: 0 };
  /** The gazelle while it grazes. */
  private readonly grazing: Standing;
  private readonly ring: ChunkRing;
  private land: LandView | undefined;
  private life: Life | undefined;
  private flecks: Flecks | undefined;
  private falls: Falls | undefined;
  private things: Things | undefined;
  private readonly loader: PackedLoader;
  private pictures: GroundPictures | undefined;
  /** Sharp ground, by the number of its layer. It would jump in the picture, so it waits for the dark before the film. */
  private readonly soils = new Map<number, PackedPart>();
  /** The worlds that are finished, on their way to the card. */
  private readonly coming: Generator<void, void>[] = [];
  /** Pieces of land that came before the life was loaded. */
  private readonly early: Chunk[] = [];

  constructor(given: SceneParts) {
    const { device, pipelines, makeLand } = given;
    this.given = given;
    this.loader = new PackedLoader(device, pipelines.packed);
    // A world that is not built yet lets the one before it last.
    setStays(ROUND.slice(1).map((world) => (needsOf(world).every((id) => given.files.has(id)) ? 0 : WAITS)));
    const bones = bonesOf(this.file('lion'));
    this.chase = new Chase({ lion: bones, lioness: bones, gazelle: bonesOf(this.file('gazelle')), cub: bones }, { wayX, height: heightAt });
    this.lion = new Actor(this.chase.lion.pose, true);
    this.gazelle = new Actor(this.chase.gazelle.pose, false);
    this.faces = { lion: faceIn(this.chase.lion.pose, { size: 1, mane: 1 }), lioness: faceIn(this.chase.lioness.pose, { size: 0.84, mane: 0 }) };
    this.grazing = new Standing(this.file('gazelle'));
    this.actors = [this.lion, this.gazelle];
    this.meet();
    this.animals = new Animals(device, pipelines.animals, this.actors);
    this.ring = new ChunkRing(async (number) => {
      const chunk = await makeLand(number);
      if (this.life) this.life.learn(chunk);
      else this.early.push(chunk);
      return chunk;
    });
  }

  private file(id: ObjectId): BakedObject {
    const file = this.given.files.get(id);
    if (!file) throw new Error(`${id} is not in SCENE_OBJECTS.`);
    return file;
  }

  /** The lioness and the cub get their places, and their own bones when these are there. */
  private meet(): void {
    const { chase, given: { files } } = this;
    if (files.has('lioness') && files.has('cub')) chase.meet({ lioness: bonesOf(this.file('lioness')), cub: bonesOf(this.file('cub')) });
    this.lioness = this.actors[2] = new Actor(chase.lioness.pose, true);
    this.cub = this.actors[3] = new Actor(chase.cub.pose, false);
    this.faces.lioness = faceIn(chase.lioness.pose, { size: 0.84, mane: 0 });
  }

  /** The card has it now, so only its head stays in the memory of the page. */
  private forget(id: ObjectId): void { this.given.files.set(id, { head: this.file(id).head, bytes: new Uint8Array() }); }

  /** Load work on the main thread, in small steps. */
  *load(): Generator<void, void> {
    const { loader, given: { device, renderer, pipelines, files } } = this;
    [this.lion.parts] = yield* loader.load(this.file('lion'), 1);
    [this.gazelle.parts] = yield* loader.load(this.file('gazelle'), 1);
    if (files.has('lioness')) yield* this.bringFamily();
    const pictures = this.pictures = makeGroundPictures(device);
    yield* this.bringSoils([...files.keys()]);
    this.layGround();
    yield;
    const loaded = yield* this.bring(STANDING.filter((id) => files.has(id)), LEVELS);
    this.land = new LandView(device, pipelines.world, { ring: this.ring, pictures, mostThings: MOST_THINGS });
    this.animals.world = this.land.group;
    this.animals.dress(0);
    if (files.has('lioness')) this.animals.dress(2);
    this.things = new Things(device, pipelines.things, { land: this.land, frame: renderer.frameGroup, loaded });
    const beasts = yield* this.bring(LIFE_OBJECTS.filter((id) => files.has(id)), LIFE_LEVELS);
    for (const id of files.keys()) this.forget(id);
    this.life = new Life(device, pipelines.life, { world: this.land.group, loaded: beasts });
    for (const chunk of this.early.splice(0)) this.life.learn(chunk);
    this.flecks = new Flecks(device, pipelines.flecks, this.land.group);
    this.falls = new Falls(device, pipelines.falls, this.land.group);
    renderer.add(this.animals, this.things, new Ground(device, pipelines.ground, this.land), this.life, this.falls, this.flecks);
  }

  private *bringFamily(): Generator<void, void> {
    [this.lioness.parts] = yield* this.loader.load(this.file('lioness'), 1);
    [this.cub.parts] = yield* this.loader.load(this.file('cub'), 1);
  }
  private *bringSoils(ids: readonly ObjectId[]): Generator<void, void> {
    for (const [layer, id] of GROUND_KINDS.entries()) if (ids.includes(id)) this.soils.set(layer, (yield* this.loader.load(this.file(id), 1))[0][0]);
  }

  private *bring(ids: readonly ObjectId[], most: number): Generator<void, LoadedThing[]> {
    const loaded: LoadedThing[] = [];
    for (const id of ids) {
      const levels = yield* this.loader.load(this.file(id), most);
      // The litter comes on a plate of ground with stones. Only its leaves lie on our land.
      loaded.push({ object: this.file(id), levels: id === 'litter' ? levels.map((parts) => parts.filter(({ name }) => !name.startsWith('ground'))) : levels });
    }
    return loaded;
  }

  /** All that the glade did not need: the family of the lion, and the rest of the first world. Call it in the dark. */
  complete(made: ReadonlyMap<ObjectId, BakedObject>): void {
    for (const [id, object] of made) this.given.files.set(id, object);
    this.meet();
    const ids = [...made.keys()];
    for (const work of [this.bringFamily(), this.bringSoils(ids), this.opening(0, ids)]) while (!work.next().done);
    this.animals.dress(2);
  }
  /** During play: the objects of a world are finished. It comes in the order of the round. */
  open(world: number, made: ReadonlyMap<ObjectId, BakedObject>): void {
    for (const [id, object] of made) this.given.files.set(id, object);
    this.coming.push(this.opening(world, [...made.keys()]));
  }
  private *opening(world: number, ids: readonly ObjectId[]): Generator<void, void> {
    const things = yield* this.bring(ids.filter((id) => STANDING.includes(id)), LEVELS);
    const beasts = yield* this.bring(ids.filter((id) => LIFE_OBJECTS.includes(id)), LIFE_LEVELS);
    this.things!.add(things);
    this.life!.add(beasts);
    for (const id of ids) this.forget(id);
    if (world > 0) openDoor(world - 1, this.ring.end + LOOKS_AHEAD);
  }
  /** During play: the same object with its sharp pictures. */
  sharpen(object: BakedObject): void { this.coming.push(this.sharpening(object)); }
  private *sharpening(object: BakedObject): Generator<void, void> {
    const layer = GROUND_KINDS.indexOf(object.head.id as (typeof GROUND_KINDS)[number]);
    if (layer >= 0) {
      this.soils.set(layer, (yield* this.loader.load(object, 1))[0][0]);
      // The other worlds are not open yet, so nobody sees their ground.
      if (!FILM_NEEDS.includes(GROUND_KINDS[layer])) this.layGround();
      return;
    }
    yield* this.loader.renew(object);
    this.things!.recount();
  }
  /** All sharp things that came are on the card, and the ground too. Call it in the dark. */
  finishSharpening(): void {
    for (const one of this.coming.splice(0)) while (!one.next().done);
    this.layGround();
  }
  private layGround(): void {
    const { soils, given: { device, renderer, pipelines } } = this;
    drawGroundPictures(device, { pipeline: pipelines.flat, frame: renderer.frameGroup, pictures: this.pictures! }, soils);
    soils.clear();
  }
  private bringWorlds(): void {
    const until = performance.now() + BRINGS;
    while (this.coming.length > 0 && performance.now() < until) if (this.coming[0].next().done) this.coming.shift();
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
    if (this.coming.length > 0) this.bringWorlds();
    this.loader.sharpen();
    chase.at(seconds);
    ring.follow(chase.s);
    land!.bring();
    this.watch(camera, chase);
    const isOverture = seconds < START;
    if (isOverture) overtureCamera(camera, seconds - OVERTURE, chase.land);
    else if (this.watch === chaseCar) entranceCamera(camera, chase);
    this.feel(0, chase.male, this.faces.lion);
    this.feel(2, chase.female, this.faces.lioness);
    this.put(0, this.lion, chase.lion, camera);
    this.put(1, this.gazelle, chase.gazelle, camera);
    this.put(2, this.lioness, chase.lioness, camera);
    this.put(3, this.cub, chase.cub, camera);
    this.graze();
    this.life!.at(chase.seconds, camera);
    this.flecks!.at(chase, camera, this.life!.roster);
    this.falls!.at(camera);
    this.focus(camera, isOverture);
    land!.see(camera, chase.seconds, { chase, herds: this.life!.roster });
    writeLook(look, LOOKS, lightAt(chase.s), { sun: sunAt(chase.s), floor: heightAt(wayX(chase.s), chase.s) - camera.position[1] });
    const light = isOverture ? LIGHT_OF : chase.seconds;
    look[EXPOSURE] *= irisAt(light);
    look[MIST] *= mistAt(light);
    look[HAZE] *= clearAt(light);
    look[TUNNEL] = tunnelAt(chase.seconds);
    const { gazelle: { x, y, s } } = chase;
    look[PREY] = x - camera.position[0];
    look[PREY + 1] = y + 0.75 - camera.position[1];
    look[PREY + 2] = -s - camera.position[2];
    look[RUSH] = rushAt(chase.seconds);
    look[HASTE] = hasteAt(chase.seconds);
  }

  private graze(): void {
    const { seconds, gazelle: { pose } } = this.chase;
    const [stands, looksUp] = [standingAt(seconds), looksUpAt(seconds)];
    if (stands <= 0) return;
    const { bones } = this.animals;
    // First the bones go over into the grazing, and from there into the look around.
    this.grazing.mix(bones, { pose, actor: 1 }, { move: 'Graze', seconds: seconds + 60, share: stands });
    this.grazing.mix(bones, { pose, actor: 1 }, { move: 'Look around', seconds: seconds + 60, share: stands * looksUp });
  }

  /** The lens holds the hunter and the gazelle sharp, also when they are far apart. */
  private focus({ position }: Camera, isOverture: boolean): void {
    const { chase: { hunter, lion, lioness, gazelle, cub }, given: { renderer: { lens } } } = this;
    let [near, far] = [Infinity, 0];
    for (const { x, y, s } of isOverture ? [gazelle] : [hunter.run, gazelle]) {
      const away = Math.hypot(x - position[0], y - position[1], -s - position[2]);
      near = Math.min(near, away);
      far = Math.max(far, away);
    }
    for (const [k, { x, y, s, build }] of [lion, gazelle, lioness, cub].entries()) lens.follow(k, { place: [x, y + 0.6, -s], radius: build.nose + 0.75, floor: y });
    lens.near = Math.max(near - 1.6, 0.5) * 0.8;
    // At the start only the lion is sharp, and then the focus goes over to the herd.
    const herd = isOverture ? 1 : focusAt(this.chase.seconds);
    lens.far = (near + 1.6) * (1 - herd) + (far + 6) * herd;
    lens.water = mirrorAt(-position[2]);
  }

  /** The face of one of the lions. */
  private feel(actor: number, { run, creeps, weary, pace }: HuntingLion, face: Face): void {
    const { seconds, gap } = this.chase;
    const { mood, late } = this;
    setMood(mood, { seconds, runs: 1 - creeps, phase: run.phase, gap, weary });
    late.aside = lateAside(seconds) * creeps + run.lateAt(run.s) * (1 - creeps) * 0.6;
    late.up = lateUp(seconds) * creeps;
    late.phase = run.phase;
    late.runs = pace * (1 - creeps * 0.6);
    late.fallen = run.fallenAt(run.s);
    poseFace(run.pose, face, mood);
    writeFace(this.animals.bones, actor, { face, mood, late });
  }

  private put(number: number, actor: Actor, { pose, x, y, s }: Runner, { position }: Camera): void {
    const place = pose.ground * JOINT + 4;
    pose.joints[place] = x - position[0];
    pose.joints[place + 1] = y - position[1];
    // 64-bit numbers: the difference is exact, however long the chase runs.
    pose.joints[place + 2] = -s - position[2];
    actor.far = Math.hypot(pose.joints[place], pose.joints[place + 1], pose.joints[place + 2]);
    actor.write(this.animals.bones, number);
  }
}
