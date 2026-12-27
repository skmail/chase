import { JOINT, Pose } from '../engine/animation/skeleton.ts';
import type { Drawing } from '../engine/render/drawing.ts';
import { calmMood, setMood } from '../game/chase/attention.ts';
import type { BakedObject } from '../game/objects/baked-file.ts';
import { Actor, Animals, type AnimalPipelines } from '../game/render/animals.ts';
import { faceIn, poseFace, writeFace, type Face } from '../game/render/face.ts';
import type { PackedPart } from '../game/render/packed-object.ts';
import { Standing } from '../game/render/standing.ts';
import { STAND, type Walk } from './walk.ts';

/** The faces of the grown lions, see `faceIn`. */
const FACES: Record<string, { size: number; mane: number }> = { lion: { size: 1, mane: 1 }, lioness: { size: 0.84, mane: 0 } };
/** The seconds of the entrance in which the lion watches the herd: it blinks, breathes and turns its ears. Here they come again and again. */
const WATCHES = { from: -5.8, long: 4.2 } as const;

/** One of the runners of the chase, with its fur and its face. */
export class RunnerView implements Drawing {
  private readonly pose: Pose;
  private readonly actor: Actor;
  private readonly animals: Animals;
  private readonly moves: Standing;
  private readonly face: Face | null;
  private readonly mood = calmMood();
  private readonly late = { aside: 0, up: 0, phase: 0, runs: 0, fallen: 0 };

  constructor(device: GPUDevice, pipelines: AnimalPipelines, { world, file, parts }: { world: GPUBindGroup; file: BakedObject; parts: PackedPart[] }) {
    const face = FACES[file.head.id];
    this.pose = new Pose(file.head.rig!.skeleton);
    this.actor = new Actor(this.pose, face !== undefined);
    this.actor.parts = parts;
    this.face = face ? faceIn(this.pose, face) : null;
    this.moves = new Standing(file);
    this.animals = new Animals(device, pipelines, [this.actor]);
    this.animals.world = world;
    this.animals.dress(0);
  }

  at(walk: Walk, place: readonly [x: number, y: number, z: number], seconds: number): void {
    const { pose, actor, animals: { bones }, face, mood, late } = this;
    pose.bend(pose.ground, walk.angle, 0, 0);
    pose.joints.set(place, pose.ground * JOINT + 4);
    actor.far = Math.hypot(...place);
    const runs = (walk.now === STAND ? 0 : walk.weight) + (walk.before === STAND ? 0 : 1 - walk.weight);
    if (face) {
      const watched = WATCHES.from + (seconds % WATCHES.long);
      setMood(mood, { seconds: runs < 0.5 ? watched : seconds, runs, phase: walk.turns, gap: 9, weary: 0 });
      late.phase = walk.turns % 1;
      late.runs = runs * 0.6;
      poseFace(pose, face, mood);
      writeFace(bones, 0, { face, mood, late });
    }
    actor.write(bones, 0);
    if (walk.now === STAND) this.mix(walk, walk.before, walk.turnsBefore, 1 - walk.weight);
    else {
      this.mix(walk, walk.before, walk.turnsBefore, 1);
      this.mix(walk, walk.now, walk.turns, walk.weight);
    }
  }
  private mix(walk: Walk, move: string, turns: number, share: number): void {
    if (move !== STAND) this.moves.mix(this.animals.bones, { pose: this.pose, actor: 0 }, { move, seconds: turns * walk.move(move).seconds, share });
  }

  prepare(): void { this.animals.prepare(); }
  light(pass: GPUComputePassEncoder): void { this.animals.light(pass); }
  cast(pass: GPURenderPassEncoder): void { this.animals.cast(pass); }
  draw(pass: GPURenderPassEncoder): void { this.animals.draw(pass); }
  destroy(): void { this.animals.destroy(); }
}
