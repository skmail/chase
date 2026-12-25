import { BONE_FLOATS } from '../../engine/animation/skeleton.ts';
import type { BakedMove, BakedRig } from './baked-file.ts';

/** Below this the feet are true enough: a part of the speed of the movement. */
const FINE = 0.01;
/** A foot stands while its joint goes back at one height: so many metres up or down from frame to frame are the noise of the numbers. */
const LEVEL = 0.0002;

interface Leg { upper: number; lower: number; foot: number }
type Spot = [x: number, y: number];

/** Turns a bone in the plane of the way: the point `from` of the body goes to `to`, and the bone turns around it. */
function turnBone(m: Float32Array, o: number, angle: number, [from, to]: readonly [Spot, Spot]): void {
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  for (let k = 0; k < 4; k++) {
    const x = m[o + k] - (k === 3 ? from[0] : 0);
    const y = m[o + 4 + k] - (k === 3 ? from[1] : 0);
    m[o + k] = c * x - s * y + (k === 3 ? to[0] : 0);
    m[o + 4 + k] = s * x + c * y + (k === 3 ? to[1] : 0);
  }
}

const angleOf = (a: Spot, b: Spot) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const between = (a: Spot, b: Spot) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/**
 * Worker job. In some movements of the library one pair of feet goes over the ground faster than the animal, so it slides. This makes the
 * way of such a foot shorter or longer around its resting place, and bends hip and knee to follow it. The hoof keeps its angle.
 */
export function makeFeetTrue({ skeleton, moves, boneCount }: BakedRig, matrices: Float32Array): void {
  const offset = (frame: number, bone: number) => (frame * boneCount + bone) * BONE_FLOATS;
  const jointAt = (frame: number, bone: number): Spot => {
    const [o, { at }] = [offset(frame, bone), skeleton[bone]];
    const row = (r: number) => matrices[o + r] * at[0] + matrices[o + r + 1] * at[1] + matrices[o + r + 2] * at[2] + matrices[o + r + 3];
    return [row(0), row(4)];
  };

  const bend = (frame: number, { upper, lower, foot }: Leg, share: number) => {
    const [hip, knee, ankle] = [jointAt(frame, upper), jointAt(frame, lower), jointAt(frame, foot)];
    const goal: Spot = [skeleton[foot].at[0] + (ankle[0] - skeleton[foot].at[0]) * share, ankle[1]];
    const [thigh, shin] = [between(hip, knee), between(knee, ankle)];
    const far = Math.min(between(hip, goal), (thigh + shin) * 0.9999);
    const open = Math.acos((thigh * thigh + far * far - shin * shin) / (2 * thigh * far));
    // The knee stays on the side where it is.
    const side = Math.sign((knee[0] - hip[0]) * (ankle[1] - hip[1]) - (knee[1] - hip[1]) * (ankle[0] - hip[0]));
    const way = angleOf(hip, goal) - side * open;
    const newKnee: Spot = [hip[0] + Math.cos(way) * thigh, hip[1] + Math.sin(way) * thigh];
    turnBone(matrices, offset(frame, upper), way - angleOf(hip, knee), [hip, hip]);
    turnBone(matrices, offset(frame, lower), angleOf(newKnee, goal) - angleOf(knee, ankle), [knee, newKnee]);
    turnBone(matrices, offset(frame, foot), 0, [ankle, goal]);
  };

  /** Speed of a standing foot against the body. */
  const footSpeed = ({ first, frames, seconds }: BakedMove, foot: number): number => {
    const places = Array.from({ length: frames }, (_, f) => jointAt(first + f, foot));
    const steps = places.flatMap(([x, y], f) => {
      const next = places[(f + 1) % frames];
      return Math.abs(next[1] - y) < LEVEL && next[0] < x ? [x - next[0]] : [];
    }).sort((a, b) => a - b);
    if (steps.length === 0) throw new Error(`${skeleton[foot].name} never stands.`);
    return (steps[steps.length >> 1] * frames) / seconds;
  };

  const legs = skeleton.flatMap(({ name }, foot): Leg[] => (name.endsWith('Foot') ? [{ upper: skeleton[skeleton[foot].parent].parent, lower: skeleton[foot].parent, foot }] : []));
  for (const move of Object.values(moves)) for (const leg of legs) {
    const share = move.speed / footSpeed(move, leg.foot);
    if (Math.abs(share - 1) < FINE) continue;
    for (let f = 0; f < move.frames; f++) bend(move.first + f, leg, share);
  }
}
