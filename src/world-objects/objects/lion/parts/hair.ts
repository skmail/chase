/** The hair of a lion beside its mane: tuft, belly, elbows and whiskers, and the bone that lets the mane hang behind the head. */
import { type Animal, type Bones, clamp, type Leg, mix, smooth, tress, type V3, vec } from "../../../kit/animal.ts";
import type { Clay } from "../../../kit/clay.ts";
import { addWhisker, type HeadFrame, type ManeLook } from "../../../kit/creature.ts";
import type { Hold } from "../../../kit/rig.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { Euler, Quaternion } from "../../../maths/index.ts";

interface Strands { size: number; strands: boolean; detail: number }
/** One lock that hangs from the skin and bends down. */
function hang(hair: Skin, { root, way, out, long, wide, tint }: { root: V3; way: V3; out: V3; long: number; wide: number; tint: Tint }, { size, strands }: Strands, rng: Rng): void {
  const bends = strands ? 4 : 2;
  const path = Array.from({ length: bends + 1 }, (_, i) => {
    const t = i / bends;
    return root.clone().addScaledVector(way, long * t).addScaledVector(out, long * 0.12 * Math.sin(t * Math.PI)).setY(root.y + way.y * long * t - long * 0.12 * t * t);
  });
  const light = rng.range(0.8, 1.2);
  tress(hair, path, path.map(() => out), { width: wide * rng.range(0.8, 1.2), thick: wide * 0.18, roll: rng.range(-0.2, 0.2), tint: [tint[0] * light, tint[1] * light, tint[2] * light], mottle: 1, size, strands }, rng);
}

/** The brush at the end of the tail, thick in its middle and pointed at its end. */
export function addTuft(hair: Skin, scale: number, middle: (t: number) => V3, { much, thick, tint, hold, ...how }: { much: number; thick: number; tint: Tint; hold: (at: V3) => Hold } & Strands, rng: Rng): void {
  if (much < 0.04) return;
  hair.follow = hold;
  const rows = how.strands ? 6 : 2;
  for (let r = 0; r < rows; r++) {
    const t = how.strands ? mix(0.86, 0.99, r / (rows - 1)) : mix(0.7, 0.84, r / (rows - 1));
    const [at, next] = [middle(t), middle(Math.min(t + 0.01, 1))];
    const along = next.clone().sub(r === rows - 1 ? middle(0.97) : at).normalize();
    const side = Math.abs(along.y) > 0.95 ? vec(0, 0, 1) : vec(-along.z, 0, along.x).normalize();
    const up = side.clone().cross(along);
    const around = how.strands ? 11 : 4;
    for (let i = 0; i < around; i++) {
      const own = rng.fork(`tuft ${r} ${i}`);
      const angle = ((i + 0.5 * (r % 2) + own.range(-0.2, 0.2)) / around) * Math.PI * 2;
      const out = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));
      hang(hair, { root: at.clone().addScaledVector(out, how.strands ? thick * 0.4 : 0), way: along.clone().addScaledVector(out, 0.32).normalize(), out, long: mix(0.05, 0.15, much) * scale * own.range(0.75, 1.1), wide: (how.strands ? 0.026 : 0.05) * scale, tint }, how, own);
    }
  }
}

/** Locks along the line of the belly from the breast to the loins, and behind the elbows. */
export function addFringe(hair: Skin, clay: Clay, { animal, legs, bones }: { animal: Animal; legs: readonly Leg[]; bones: Bones }, { belly, elbows, tint, ...how }: { belly: number; elbows: number; tint: Tint } & Strands, rng: Rng): void {
  const { scale, spine, drop, keys: { withers } } = animal;
  hair.follow = (at) => bones.onBody(at);
  const least = (drop + 0.3) * scale;
  const wide = (how.strands ? 0.036 : 0.07) * scale;
  const steps = belly < 0.04 ? 0 : how.strands ? 24 : 7;
  for (let i = 0; i < steps; i++) for (const row of how.strands ? [-1.5, -0.5, 0.5, 1.5] : [0]) {
    const own = rng.fork(`belly ${i} ${row}`);
    const t = mix(0.2, 1, (i + own.range(0, 0.8)) / steps);
    const { bottom } = spine.section(mix(withers - 0.2, withers * 0.4, t));
    const from = bottom.clone().add(vec(0, -0.3 * scale, row * 0.024 * scale + own.range(-0.008, 0.008) * scale));
    const root = clay.hit(from, vec(0, 1, 0), 0.6 * scale);
    const long = Math.min(0.105 * belly * scale * own.range(0.7, 1.15) * smooth(1, 0.7, t), root.y - least);
    if (long < 0.03 * scale) continue;
    hang(hair, { root: root.add(vec(0, 0.012 * scale, 0)), way: vec(-0.5, -0.8, row * 0.12).normalize(), out: vec(-0.85, 0.5, 0).normalize(), long, wide, tint }, how, own);
  }
  if (elbows < 0.04) return;
  legs.forEach((leg, n) => {
    if (!leg.isFront) return;
    const [, joint] = leg.joints;
    for (let i = 0; i < (how.strands ? 9 : 3); i++) {
      const own = rng.fork(`elbow ${n} ${i}`);
      const at = leg.joints[0].clone().lerp(joint, mix(0.05, 0.45, own.range(0, 1)));
      const root = clay.hit(at.clone().add(vec(-0.4 * scale, 0, own.range(-0.012, 0.012) * scale)), vec(1, 0, 0), 0.5 * scale);
      if (Math.abs(root.x - at.x) > 0.16 * scale) continue;
      const bone = bones.onBody(at);
      hair.follow = () => bone;
      hang(hair, { root: root.add(vec(0.012 * scale, 0, 0)), way: vec(-0.95, -0.12, 0).normalize(), out: vec(-0.12, 0.95, 0).normalize(), long: 0.07 * elbows * scale * own.range(0.7, 1.1), wide: wide * 0.8, tint }, how, own);
    }
  });
}

/** Four rows of long white hairs on each pad, stiff and a little bent. */
export function addWhiskers(skin: Skin, clay: Clay, frame: HeadFrame, { long, at, unit, detail }: { long: number; at: (x: number, y: number, z: number) => V3; unit: number; detail: number }, rng: Rng): void {
  if (long < 0.05 || detail < 0.5) return;
  for (const left of [1, -1]) for (let i = 0; i < 16; i++) {
    const own = rng.fork(`whisker ${left} ${i}`);
    const [column, row] = [Math.floor(i / 4), i % 4];
    const root = clay.hit(at(22 - column * 4.2 - row * 0.9, -26.5 - row * 3.1, left * 60), frame.side.clone().multiplyScalar(-left), 70 * unit);
    addWhisker(skin, own, { root, way: frame.way(-0.35 - column * 0.1 + own.range(-0.1, 0.1), 0.18 - row * 0.16 + own.range(-0.05, 0.05), left), over: frame.over }, [long * own.range(24, 38) * unit, 0.2 * unit, 0.18]);
  }
}

/** One more bone at the nape. The ends of the locks follow it, so they swing a little later than the head. */
export function addManeBone(bones: Bones, nape: V3, amount: number): NonNullable<ManeLook["flow"]> {
  const head = bones.head[0]![0];
  const own = bones.list.length;
  bones.list.push({ name: "mane", parent: head, at: nape.toArray() });
  bones.hanging = (t, turn) => {
    const late = (often: number, by: number) => Math.sin((t * often - by) * Math.PI * 2);
    return { mane: { turn: turn.clone().multiply(new Quaternion().setFromEuler(new Euler(0.055 * amount * late(1, 0.1), 0.03 * amount * late(2, 0.25), 0.05 * amount * late(2, 0.05)))) } };
  };
  return (held: Hold, t: number): Hold => {
    const onHead = held.reduce((sum, [bone, weight]) => sum + (bone === head ? weight : 0), 0);
    const share = clamp(t) ** 1.6 * 0.9 * onHead;
    if (share < 0.01) return held;
    const kept = held.slice(0, 3);
    const sum = kept.reduce((all, [, weight]) => all + weight, 0);
    return [...kept.map(([bone, weight]) => [bone, (weight / sum) * (1 - share)] as const), [own, share]];
  };
}
