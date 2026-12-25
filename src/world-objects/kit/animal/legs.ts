/** The four legs of an animal: joints from the pose, and cross sections with bone in front and tendon behind. */
import { heightOf } from "./body.ts";
import { clamp, type LimbSection, mix, type V3, vec } from "./skin.ts";
import type { Animal, Build, FootShape, Leg, LegShape, Species } from "./species.ts";

/** The fetlock over a toe, when the foot is tipped by an angle around it. */
export function fetlockOver(toe: V3, { toe: [x, y], pastern, angle }: FootShape, tip: number): V3 {
  return toe.clone().sub(vec(x, y).applyAxisAngle(vec(0, 0, 1), tip)).sub(down(angle + tip, pastern));
}
/** A bone of this length, at an angle from vertical. */
export const down = (angle: number, length: number) => vec(Math.sin(angle) * length, -Math.cos(angle) * length);

/** Where each foot stands in a step, as a part of its longest reach: right and left front, right and left hind. */
const STEP = [1, -0.95, -0.9, 0.75] as const;

/** The lower bone takes at least this part of the way from the fetlock to the root. */
const LEAST = 0.26;

function angles(species: Species, b: Build, { root: [x, y], joint: [forward, high], fetlock: under, foot }: LegShape, isFront: boolean, step: number, drop: number): { root: V3; upper: number; lower: number; bones: [number, number] } {
  const root = vec(x * b.bodyLength, heightOf(species, b, y));
  // On short legs the knee goes up, or no bone is left between it and the foot.
  const joint = vec(root.x + forward, Math.max(high * b.legLength, mix(foot.fetlock, root.y, LEAST)));
  const fetlock = vec(root.x + under, foot.fetlock);
  const bones: [number, number] = [root.distanceTo(joint), joint.distanceTo(fetlock)];
  const target = fetlock.clone().add(vec(step * 0.15 * b.legLength, drop));
  const way = target.clone().sub(root);
  const far = clamp(way.length(), Math.abs(bones[0] - bones[1]) + 0.02, (bones[0] + bones[1]) * 0.9995);
  const aim = Math.atan2(way.x, -way.y);
  const open = Math.acos(clamp((bones[0] ** 2 + far ** 2 - bones[1] ** 2) / (2 * bones[0] * far), -1, 1));
  // A knee bends to the front, a hock to the back.
  const upper = aim + (isFront ? open : -open);
  const knee = root.clone().add(down(upper, bones[0]));
  const rest = root.clone().add(way.setLength(far)).sub(knee);
  return { root, upper, lower: Math.atan2(rest.x, -rest.y), bones };
}

function legOf({ species, build: b, scale, drop }: Animal, index: number, exaggeration: number): Leg {
  const isFront = index < 2;
  const left = index % 2 === 0;
  const shape = isFront ? species.front : species.hind;
  const { rows, foot: { pastern, angle: slope, toe }, opening: [from, to] } = shape;
  const pose = angles(species, b, shape, isFront, STEP[index]! * b.walk, drop);
  const lift = index === 0 ? b.raiseLeg : 0;
  const upper = mix(pose.upper, 1.12, lift);
  const lower = mix(pose.lower, -0.75, lift);
  const foot = mix(slope, -1.35, lift);
  const knee = pose.root.clone().add(down(upper, pose.bones[0]));
  const fetlock = knee.clone().add(down(lower, pose.bones[1]));
  const starts = [pose.root, knee, fetlock];
  const turns = [upper, lower, foot];
  const lengths = [...pose.bones, pastern];
  const thick = b.legThickness * (1 + exaggeration * 0.3);
  // Large feet stand further apart.
  const wide = Math.max(species.stance + b.belly * 0.012, Math.max(...shape.foot.rows.map(([, , , half]) => half)) * b.footSize * thick + 0.012);
  const side = (left ? 1 : -1) * (wide + shape.aside);
  // From the root out to the knee or hock, and from there to the foot. The view from the side stays the same.
  const [out, end] = shape.spread ?? [0, 0];
  const outer = Math.sign(side);
  const zOf = (bone: number, t: number) => side * (bone === 0 ? mix(1.06, 1, t) : 1) + outer * (bone === 0 ? out * Math.sin((clamp(t) * Math.PI) / 2) : bone === 1 ? mix(out, end, t) : end);
  const acrossOf = (bone: number, t: number) => {
    const along = down(turns[bone]!, lengths[bone]!).setZ(zOf(bone, Math.min(t + 0.1, 1)) - zOf(bone, Math.min(t + 0.1, 1) - 0.1)).multiply(vec(0.1, 0.1, 1));
    const wide = vec(0, 0, 1).addScaledVector(along, -along.z / along.lengthSq());
    return wide.lengthSq() > 0.02 ? wide.normalize() : vec(0, 1, 0);
  };
  const sections = rows.map(([bone, t, front, back, half]): LimbSection => {
    const angle = turns[bone]!;
    const before = bone > 0 ? (turns[bone - 1]! + angle) / 2 : angle;
    const after = bone < 2 ? (angle + turns[bone + 1]!) / 2 : 0;
    const own = bone === 2 ? mix(angle, (foot - slope), clamp(t * 1.25)) : t > 0.75 ? mix(angle, after, (t - 0.75) * 4) : mix(before, angle, Math.min(t * 3, 1));
    // The upper leg follows the muscles of the body, the lower leg only its own bone.
    const size = bone === 0 ? mix(0.93 + b.muscle * 0.14, thick, clamp(t)) : thick;
    const at = starts[bone]!.clone().add(down(angle, lengths[bone]! * t));
    at.z = zOf(bone, t);
    return { at: at.multiplyScalar(scale), fore: vec(Math.cos(own), Math.sin(own)), side: shape.spread && bone < 2 ? acrossOf(bone, t) : vec(0, 0, 1), front: front * size * scale, back: back * size * scale, half: half * size * scale, along: bone + t };
  });
  const coronet = fetlock.clone().add(down(foot, pastern));
  coronet.z = zOf(2, 1);
  const joints = [pose.root.clone(), knee.clone(), fetlock.clone()] as const;
  joints[0].z = side * 1.06;
  joints[1].z = zOf(1, 0);
  joints[2].z = zOf(2, 0);
  for (const joint of joints) joint.multiplyScalar(scale);
  return {
    shape,
    joints,
    turns: [upper, lower, foot],
    lengths: pose.bones,
    // Fetlock, pastern and toe under it, as `angles` puts them without a step.
    neutral: vec(pose.root.x + shape.fetlock, 0).add(down(slope, pastern)).add(vec(...toe)).setY(0),
    sections,
    from,
    to,
    left,
    isFront,
    coronet: coronet.multiplyScalar(scale),
    tip: foot - slope,
  };
}

export const makeLegs = (animal: Animal, exaggeration: number): Leg[] => [0, 1, 2, 3].map((index) => legOf(animal, index, exaggeration));
