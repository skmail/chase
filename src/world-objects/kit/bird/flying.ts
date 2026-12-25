/** Movements in the air. The time of a wing beat follows from the size of the bird: 2.7 beats a second for an eagle, over 6 for a pigeon. */
import { mix, smooth, vec } from "../animal/skin.ts";
import { type Clip, clipOf } from "../rig.ts";
import type { BirdBones } from "./bones.ts";
import { poseOf, rising, type Stance } from "./moves.ts";
import type { Bird } from "./species.ts";

type Move = (bones: BirdBones) => (bird: Bird) => Clip;
const TURN = Math.PI * 2;
export const beatOf = ({ scale }: Bird): number => scale / 1.24;
const pitchOf = (bird: Bird) => bird.species.wing.flies?.pitch ?? 0;

/** Level in the air: the trunk lies, the neck goes ahead, the head stays upright and the feet are under the tail. */
function aloft(bird: Bird, { level = 1, high = 1.3 }: { level?: number; high?: number } = {}): Stance {
  const tilt = -pitchOf(bird) * 0.92 * level;
  return { shift: rising(bird).add(vec(0, high * bird.scale)), tilt, nod: -tilt * 0.92, bend: bird.bend + 0.12 * level, open: 1, tucked: 1 };
}
/** One beat: down in a little more than half of the time, and up with the wing drawn in. */
function beat(p: number, { up, down }: { up: number; down: number }) {
  const s = p < 0.54 ? p / 0.54 / 2 : 0.5 + (p - 0.54) / 0.46 / 2;
  const [wave, speed] = [Math.cos(s * TURN), Math.sin(s * TURN)];
  return { raise: mix(-down, up, 0.5 + 0.5 * wave), open: 1 - 0.34 * Math.max(-speed, 0), bent: speed > 0 ? 0.34 * speed : 0.2 * speed, lift: -wave };
}

export const flutter: Move = (bones) => (bird) =>
  clipOf(bones.list, { seconds: beatOf(bird), frames: 24, speed: 14 * Math.sqrt(bird.scale / 0.47) }, (t) => {
    const { lift, ...wing } = beat(t, { up: 0.85, down: 0.6 });
    const air = aloft(bird);
    return poseOf(bird, bones, { ...air, ...wing, shift: air.shift!.add(vec(0, 0.035 * lift * bird.scale)), tail: 0.05 * lift });
  });

/** Straight on still wings, with small corrections. */
export const glide: Move = (bones) => (bird) =>
  clipOf(bones.list, { seconds: 5, frames: 60, speed: 15 * Math.sqrt(bird.scale / 0.47) }, (t) => {
    const sway = 0.6 * Math.sin(t * TURN) + 0.4 * Math.sin(t * TURN * 2 + 1);
    return poseOf(bird, bones, { ...aloft(bird), open: 0.86 + 0.03 * sway, raise: 0.08 + 0.02 * sway, bent: 0.13 + 0.03 * Math.sin(t * TURN * 3), bank: 0.05 * sway, tail: 0.05 * Math.sin(t * TURN * 2) });
  });

/** Round in rising air: the wings are wide and a little up, the bird leans into the turn and looks down. */
export const soar: Move = (bones) => (bird) =>
  clipOf(bones.list, { seconds: 8, frames: 72, speed: 10 * Math.sqrt(bird.scale / 0.47) }, (t) => {
    const small = Math.sin(t * TURN * 3) * 0.5 + Math.sin(t * TURN * 5 + 2) * 0.3;
    return poseOf(bird, bones, { ...aloft(bird), open: 1, raise: 0.17 + 0.02 * small, bent: 0.22 + 0.03 * small, bank: 0.24 + 0.05 * small, look: 0.45 * Math.sin(t * TURN), tail: -0.06 + 0.04 * small });
  });

/** Bends its legs, jumps, beats itself up, comes down with the wings high, and folds them. */
export const takeOff: Move = (bones) => (bird) => {
  const time = beatOf(bird);
  const beats = 9;
  const seconds = time * beats + 1.5;
  const [from, to] = [0.55 / seconds, (0.55 + time * beats) / seconds];
  return clipOf(bones.list, { seconds, leaps: true, frames: Math.min(Math.round(seconds * 26), 150) }, (t) => {
    const crouch = smooth(0.02, from * 0.75, t) * smooth(from * 1.12, from * 0.85, t) + 0.7 * smooth(to - 0.01, to + 0.03, t) * smooth(to + 0.14, to + 0.05, t);
    const wide = smooth(from * 0.6, from * 1.05, t) * smooth(to + 0.13, to + 0.02, t);
    const s = Math.min(Math.max((t - from) / (to - from), 0), 1);
    const air = smooth(0, 0.42, s) * smooth(1, 0.55, s);
    const { lift, ...wing } = beat((s * beats) % 1, { up: 0.95, down: 0.42 * Math.min(air * 2, 1) });
    const fly = aloft(bird, { level: 0.45 * air + 0.14 * crouch, high: 0 });
    const high = bird.scale * (1.3 * air - 0.02 * crouch + 0.03 * lift * air);
    return poseOf(bird, bones, { ...fly, shift: rising(bird).add(vec(0, high)), open: mix(bones.open, wing.open, wide), raise: wing.raise * wide, bent: wing.bent * wide, tail: 0.6 * Math.max(wide, crouch) * (1 - air) - 0.3 * smooth(0.35, 0.9, air), tucked: smooth(0.12, 0.6, air) });
  });
};
