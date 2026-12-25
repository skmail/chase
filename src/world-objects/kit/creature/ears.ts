/** The ears: an open cone of thin skin with a round tip. */
import * as MATHS from "../../maths/index.ts";
import type { Skin, Tint } from "../shape.ts";
import { clamp, curve, mix, smooth, type V3 } from "../animal/skin.ts";
import type { HeadFrame } from "./frame.ts";
import { blend } from "./paint.ts";

type Point3 = readonly [x: number, y: number, z: number];

export interface EarShape {
  /** From root to tip in centimetres, and how wide it is: 1 fills the place between the two ends of its root. */
  length: number;
  width: number;
  /** The inner end of the root, high and in front, and the outer end, low and behind: x, y, z in centimetres. */
  root: readonly [inner: Point3, outer: Point3];
  /** Half the width at equal steps along the ear, from its root to its round tip. */
  outline: readonly number[];
  /** How far the opening looks to the side, in radians. */
  turn: number;
  /** How far they lie apart and tip outwards, in radians. */
  lean: number;
  /** How far they lie back: 0.1 stands, 0.6 is half way down to the neck. */
  back?: number;
  /** 1 folds the tip over to the front. */
  fold: number;
  /** An ear that falls over instead: how far it turns, in radians (3 hangs straight down), and between which places along it. */
  falls?: { turn: number; from: number; to: number };
}
export interface Ear {
  left: number;
  /** `t` from root to tip, `a` from the inner edge (-1) to the outer one (1), and how far over the inner side, in centimetres. */
  at: (t: number, a: number, over: number) => V3;
}

function wideAt(outline: readonly number[], t: number): number {
  const last = outline.length - 1;
  const at = clamp(t) * last;
  const i = Math.min(Math.floor(at), last - 1);
  const of = (n: number) => outline[Math.min(Math.max(n, 0), last)]!;
  // The tip is round.
  return i === last - 1 ? of(i) * Math.sqrt(1 - (at - i) ** 2) + 0.02 : curve(of(i - 1), of(i), of(i + 1), of(i + 2), at - i);
}

/** The middle line of an ear that falls over: how far up and how far to its open side, for each place along it. */
function fallingPath({ turn, from, to }: NonNullable<EarShape["falls"]>): (t: number) => readonly [rise: number, tip: number] {
  const steps = 40;
  const line: (readonly [number, number])[] = [[0, 0]];
  for (let i = 0; i < steps; i++) {
    const angle = turn * smooth(from, to, (i + 0.5) / steps);
    const [rise, tip] = line[i]!;
    line.push([rise + Math.cos(angle) / steps, tip + Math.sin(angle) / steps]);
  }
  return (t) => {
    if (t <= 0) return [t, 0];
    const i = Math.min(Math.floor(t * steps), steps - 1);
    const [a, b] = [line[i]!, line[i + 1]!];
    return [mix(a[0], b[0], t * steps - i), mix(a[1], b[1], t * steps - i)];
  };
}

export function earPair(frame: HeadFrame, { length, width, root, outline, turn, lean, back = 0.1, fold, falls }: EarShape): readonly [Ear, Ear] {
  const path = falls && fallingPath(falls);
  const ear = (left: number): Ear => {
    const [inner, outer] = root.map(([x, y, z]) => frame.at(x, y, left * z)) as [V3, V3];
    const middle = inner.clone().add(outer).multiplyScalar(0.5);
    const across = outer.clone().sub(inner);
    const half = across.length() / 2;
    across.normalize();
    const face = frame.way(Math.cos(turn), back, left * Math.sin(turn));
    face.addScaledVector(across, -face.dot(across)).normalize();
    const up = across.clone().cross(face).multiplyScalar(left);
    if (up.dot(frame.over) < 0) up.negate();
    up.multiplyScalar(Math.cos(lean)).addScaledVector(across, Math.sin(lean)).normalize();
    const long = length * frame.cm;
    return {
      left,
      at(t, a, over) {
        const bend = fold * 2.2 * clamp((t - 0.45) / 0.35) ** 1.5;
        const [rise, tip] = path ? path(t) : [Math.min(t, 0.45) + Math.max(t - 0.45, 0) * Math.cos(bend * 0.6), Math.max(t - 0.45, 0) * Math.sin(bend * 0.6)];
        // The hollow side turns with the ear, and ends towards the head.
        const turned = falls ? falls.turn * smooth(falls.from, falls.to, t) : 0;
        const open = turned > 0 ? face.clone().multiplyScalar(Math.cos(turned)).addScaledVector(up, -Math.sin(turned)) : face;
        const wide = wideAt(outline, t) * half * mix(1, width, 0.8);
        // Deep and nearly closed at the root, flat at the tip.
        const reach = mix(1.75, 1.05, clamp(t * 1.6));
        const deep = wide * mix(1.05, 0.5, clamp(t * 1.4)) + 0.05 * frame.cm;
        const angle = a * reach;
        const flat = Math.sin(reach) >= Math.sin(Math.min(reach, Math.PI / 2)) ? Math.sin(Math.min(reach, Math.PI / 2)) : 1;
        const point = middle.clone()
          .addScaledVector(up, rise * long)
          .addScaledVector(across, (Math.sin(angle) / flat) * (wide - over * frame.cm) - 0.2 * t * half)
          .addScaledVector(open, -Math.cos(angle) * (deep - over * frame.cm) + deep * 0.35)
          .addScaledVector(face, tip * long + 0.1 * t * long);
        return point;
      },
    };
  };
  return [ear(1), ear(-1)];
}

const middleOf = (ring: readonly V3[]) => ring.reduce((sum, p) => sum.add(p), new MATHS.Vector3()).divideScalar(ring.length);
/** The ear of the other side is a mirror picture, and there the rings turn the wrong way round. */
function outward(rings: V3[][]): V3[][] {
  const [first, next] = [rings[1]!, rings[2]!];
  const [from, to] = [middleOf(first), middleOf(next)];
  const normal = new MATHS.Vector3();
  first.forEach((p, i) => normal.add(p.clone().sub(from).cross(first[(i + 1) % first.length]!.clone().sub(from))));
  return normal.dot(to.sub(from)) < 0 ? rings.map((ring) => ring.toReversed()) : rings;
}

/** Two sheets of skin with a round edge between them. The inner one is bare and pink in its depth. `thick` is in centimetres: over 0.5 it is the full round rim of a bear. `root` is the colour behind the ear where it leaves the head, when `fur` is another one. */
export function addOpenEars(coat: Skin, ears: readonly Ear[], { fur, inside, root, tip, thick = 0.14, detail }: { fur: Tint; inside: Tint; root?: Tint; /** Another colour at the end, from a place along the ear. */ tip?: { tint: Tint; from: number }; thick?: number; detail: number }): void {
  const [rows, columns] = [Math.max(Math.round(20 * detail), 6), Math.max(Math.round(18 * detail), 6)];
  const full = smooth(0.2, 0.6, thick);
  for (const { at } of ears) {
    const tints = new Map<V3, Tint>();
    const rings = Array.from({ length: rows + 1 }, (_, i) => {
      const t = mix(-0.12, 1, i / rows);
      const outer = Array.from({ length: columns + 1 }, (_, j) => {
        const p = at(t, -1 + (2 * j) / columns, 0);
        if (root) tints.set(p, blend(root, fur, smooth(0.12, 0.42, t)));
        return p;
      });
      const inner = Array.from({ length: columns + 1 }, (_, j) => {
        const a = 0.97 - (1.94 * j) / columns;
        // A thick ear stays thick as far as its tip, and closes there in a round edge.
        const p = at(Math.min(t, 0.975), a, thick * Math.sqrt(Math.max(1 - Math.abs(a) ** mix(6, 2.6, full), 0.05)) * mix(1 - 0.6 * clamp(t), Math.sqrt(1 - Math.min(clamp(t), 0.985) ** 5), full));
        const edge = clamp((Math.abs(a) - mix(0.7, 0.35, full)) / mix(0.25, 0.4, full)) * mix(0.8, 1, full) + clamp((t - mix(0.8, 0.5, full)) / mix(0.2, 0.35, full)) * mix(0.4, 1, full);
        const deep = 1 - 0.55 * clamp((0.35 - t) / 0.4) * (1 - Math.abs(a));
        const share = Math.min(edge, 1);
        tints.set(p, [mix(inside[0] * deep, fur[0], share), mix(inside[1] * deep, fur[1], share), mix(inside[2] * deep, fur[2], share)]);
        return p;
      });
      if (tip) for (const p of [...outer, ...inner]) tints.set(p, blend(tints.get(p) ?? fur, tip.tint, smooth(tip.from - 0.04, tip.from + 0.06, t)));
      return [...outer, ...inner];
    });
    coat.loft(outward(rings), { crease: 75, ends: [true, true], tint: (p) => tints.get(p as V3) ?? fur });
  }
}
