/** The trunk of an elephant: a chain of bones that hangs from the head, swings on its own, and brings the food to the mouth. */
import * as MATHS from "../../maths/index.ts";
import { strongest } from "../rig.ts";
import { clamp, mix, smooth, type V3, vec } from "../animal/skin.ts";
import type { HeadLines } from "../animal/head-lines.ts";
import type { Bones } from "../animal/species.ts";
import type { Clay, Slice } from "../clay.ts";
import { elephantGrid } from "./elephant.ts";
import type { HeadFrame } from "./frame.ts";

/** Middle, height, half the depth and half the width, from between the eyes to the tip. It hangs back a little, and its end turns ahead. */
const TRUNK = [[2, -34, 36, 58], [4, -60, 38, 58], [5, -90, 39, 54], [4, -119, 38, 50], [1, -170, 36, 44], [-9, -238, 31, 37], [-24, -300, 27, 31], [-40, -346, 23, 26], [-50, -374, 20, 22.5], [-49, -392, 17.5, 19.5], [-42, -402, 15, 17]] as const;
/** Where it bends, in parts of its length. The first one is in the head. */
const JOINTS = [0.1, 0.24, 0.38, 0.52, 0.65, 0.78, 0.89] as const;

export interface Trunk {
  /** Adds it as one part of the clay, and returns the number of that part. */
  add: (clay: Clay) => number;
  /** How far a place is along it. */
  along: (at: V3) => number;
  middle: (t: number) => V3;
  long: number;
}

/** `size` 1 reaches the ground, whatever the length of the legs is. `floor` is the height where it ends, in metres. */
export function trunkOf(frame: HeadFrame, lines: HeadLines, size: number, floor: number): Trunk {
  const grid = elephantGrid(frame, lines);
  const { at, axes: [fore, , side], unit } = grid;
  const [root, tip] = [at(0, -119).y, at(-42, -402).y - 8 * unit];
  const by = Math.max(Math.min(size, 1) * clamp((root - floor) / (root - tip), 0.3, 1.7), 0.15);
  const rows = TRUNK.map(([x, y, deep, wide]) => ({ at: y > -119 ? at(x, y) : at(4 + (x - 4) * Math.min(by, 1.2), -119 + (y + 119) * by), deep, wide }));
  const curve = new MATHS.CatmullRomCurve3(rows.map((row) => row.at), false, "centripetal");
  const count = 40;
  const points = Array.from({ length: count + 1 }, (_, i) => curve.getPoint(i / count));
  const far = [0];
  for (let i = 1; i <= count; i++) far.push(far[i - 1]! + points[i]!.distanceTo(points[i - 1]!));
  const long = far.at(-1)!;
  const middle = (t: number) => {
    const next = Math.max(far.findIndex((own) => own >= clamp(t) * long), 1);
    return points[next - 1]!.clone().lerp(points[next]!, (clamp(t) * long - far[next - 1]!) / (far[next]! - far[next - 1]!));
  };
  return {
    middle,
    long,
    along(place) {
      let [best, nearest] = [0, Infinity];
      points.forEach((own, i) => { const away = own.distanceToSquared(place); if (away < nearest) [best, nearest] = [i, away]; });
      const [a, b] = [Math.max(best - 1, 0), Math.min(best + 1, count)];
      const step = points[b]!.clone().sub(points[a]!);
      return clamp((far[a]! + clamp(place.clone().sub(points[a]!).dot(step) / step.lengthSq()) * (far[b]! - far[a]!)) / long);
    },
    add(clay) {
      const part = clay.part(10 * unit);
      const slices = points.map((own, i): Slice => {
        const way = points[Math.min(i + 1, count)]!.clone().sub(points[Math.max(i - 1, 0)]!).normalize();
        const place = (i / count) * (rows.length - 1);
        const k = Math.min(Math.floor(place), rows.length - 2);
        const [deep, wide] = [mix(rows[k]!.deep, rows[k + 1]!.deep, place - k) * unit, mix(rows[k]!.wide, rows[k + 1]!.wide, place - k) * unit];
        // Shallow rings: the close ones between them are in the drawing of the skin.
        const ring = 1 + 0.022 * Math.sin(i * 2.3) * smooth(4, 12, i);
        return { at: own, up: fore.clone().addScaledVector(way, -fore.dot(way)).normalize(), side, over: deep * ring, under: deep * ring, half: wide * ring, narrow: [0, 0.18] };
      });
      clay.run(slices);
      const [end, before] = [points[count]!, points[count - 2]!];
      const way = end.clone().sub(before).normalize();
      const up = vec(-way.y, way.x);
      const ball = (ahead: number, over: number, z: number, [a, b, c]: readonly [number, number, number], melt: number, cut = false) => clay.ball(end.clone().addScaledVector(way, ahead * unit).addScaledVector(up, over * unit).addScaledVector(side, z * unit), [a * unit, b * unit, c * unit], { axes: [way, up, side], melt: melt * unit, cut });
      // The rim of the tip, the finger over it and the one under it, and both nostrils.
      ball(5, 0, 0, [9, 15, 16.5], 5);
      ball(15, 11, 0, [11, 5, 7.5], 5);
      ball(13, -11, 0, [9, 5, 7.5], 5);
      for (const left of [1, -1]) ball(14, 0, left * 6.5, [10, 5.4, 4.6], 2, true);
      return part;
    },
  };
}

const AXIS = vec(0, 0, 1);
const names = JOINTS.map((_, i) => `trunk${i + 1}`);
/** The bones of an animal with a trunk and with ears that can fan. The skin of the trunk goes over softly into the head. */
export function trunkBones(bones: Bones, trunk: Trunk, ears: readonly [V3, V3]) {
  const head = bones.head[0]![0];
  const first = bones.list.length;
  JOINTS.forEach((t, i) => bones.list.push({ name: names[i]!, parent: i === 0 ? head : first + i - 1, at: trunk.middle(t).toArray() }));
  const ear = bones.list.length;
  ears.forEach((at, i) => bones.list.push({ name: i === 0 ? "rightEar" : "leftEar", parent: head, at: at.toArray() }));
  bones.hanging = (t, turn) => swing(t, turn, 1);
  return {
    hold(at: V3) {
      const t = trunk.along(at);
      const weights = new Float32Array(bones.list.length);
      const next = JOINTS.findIndex((_, i) => t < (i === 0 ? 0.17 : (JOINTS[i]! + (JOINTS[i + 1] ?? 1)) / 2));
      if (next === 0) {
        const part = smooth(0.03, 0.17, t);
        [weights[head], weights[first]] = [1 - part, part];
      } else {
        const last = next < 0 ? JOINTS.length - 1 : next;
        const from = last === 1 ? 0.17 : (JOINTS[last - 1]! + JOINTS[last]!) / 2;
        const part = smooth(from, (JOINTS[last]! + (JOINTS[last + 1] ?? 1)) / 2, t);
        [weights[first + last - 1], weights[first + last]] = [1 - part, part];
      }
      return strongest(weights);
    },
    ear: (left: number) => [[ear + (left > 0 ? 0 : 1), 1]] as const,
  };
}

const bent = (turn: MATHS.Quaternion, angles: readonly number[], across = 0) => {
  // Only the way in which the head looks goes on into the trunk, so it hangs straight down from every head.
  const ahead = vec(1, 0).applyQuaternion(turn);
  const yaw = new MATHS.Quaternion().setFromAxisAngle(vec(0, 1), Math.atan2(-ahead.z, ahead.x));
  return Object.fromEntries(names.map((name, i) => [name, { turn: yaw.clone().multiply(new MATHS.Quaternion().setFromEuler(new MATHS.Euler(across * (i + 1) / names.length, 0, 0))).multiply(new MATHS.Quaternion().setFromAxisAngle(AXIS, angles[i]!)) }]));
};
const fan = (turn: MATHS.Quaternion, by: number) => Object.fromEntries([1, -1].map((left) => [left > 0 ? "rightEar" : "leftEar", { turn: turn.clone().multiply(new MATHS.Quaternion().setFromAxisAngle(vec(0, 1), left * by)) }]));

/** Each part of it follows the one above it a little later. `often` is how many times it swings. */
export function swing(t: number, turn: MATHS.Quaternion, often: number) {
  const late = (i: number, k: number) => Math.sin((t * k - i * 0.045) * Math.PI * 2);
  return { ...bent(turn, names.map((_, i) => 0.03 + 0.055 * late(i, often) * ((i + 1) / 4) + 0.05 * (i / 6) ** 2), 0.05 * late(1, often)), ...fan(turn, 0.05 + 0.05 * late(0, often)) };
}

/** Out over the grass, around a tuft, and up into the mouth, which stays high. */
const REACH = [0.28, 0.36, 0.42, 0.46, 0.55, 0.72, 0.95];
const GRIP = [0.16, 0.22, 0.28, 0.4, 0.78, 1.5, 2.3];
const MOUTH = [0.34, 0.2, -0.35, -1.25, -2.15, -2.75, -3.05];
export function feed(t: number, turn: MATHS.Quaternion, bites: number) {
  const calm = smooth(0, 0.05, t) * (1 - smooth(0.95, 1, t));
  const u = (t * bites) % 1;
  const [out, grip, up] = [smooth(0.04, 0.26, u) * (1 - smooth(0.92, 1, u)), smooth(0.26, 0.42, u) * (1 - smooth(0.9, 1, u)), smooth(0.44, 0.66, u) * (1 - smooth(0.76, 0.96, u))];
  const rest = names.map((_, i) => 0.03 + 0.05 * (i / 6) ** 2);
  return { ...bent(turn, rest.map((own, i) => mix(own, mix(mix(REACH[i]!, GRIP[i]!, grip), MOUTH[i]!, up), calm * out)), 0.06 * Math.sin(t * Math.PI * 2 * bites) * (1 - up)), ...fan(turn, 0.12 + 0.12 * Math.sin(t * Math.PI * 2 * 5)) };
}
