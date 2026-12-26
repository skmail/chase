/** The mouth of a big cat that opens: the line where the skin is cut, and the bones of jaw and tongue. The inside is in mouth-inside.ts. Numbers are in the grid of the head. */
import type { Slit } from "../animal/slit.ts";
import { clamp, mix, smooth, type V3 } from "../animal/skin.ts";
import type { Bones } from "../animal/species.ts";
import type { Clay } from "../clay.ts";
import type { Hold } from "../rig.ts";
import type { BigFace, Muzzle } from "./big-cat.ts";
import type { HeadFrame } from "./frame.ts";
import { gridOf } from "./grid.ts";

/** The joint of the jaw, before and under the ear. */
const JOINT = [-22, -33] as const;
/** The line is seen from here: its angle says how far around the mouth a place is. */
export const EYE_OF_LINE = 3;

/** The head while it is made. */
export interface HeadInClay {
  clay: Clay;
  frame: HeadFrame;
  face: BigFace;
}
export interface BigMouth {
  slit: Slit;
  /** The bones that carry something on the skin of the head. */
  onHead(at: Readonly<V3>): Hold;
  head: number;
  tongue: number;
}

/** Where the lips part. It gives the animal a jaw and a tongue. */
export function bigMouth({ clay, frame, face: { lines } }: HeadInClay, { edge }: Muzzle, bones: Bones): BigMouth {
  const head = bones.head[0]![0];
  const { at, of, unit } = gridOf(frame, lines);
  const line = edge!.map((point) => of(...frame.of(point))).map(([a, b, c]) => ({ angle: Math.atan2(c, a - EYE_OF_LINE), b, a })).sort((p, q) => p.angle - q.angle);
  const ends = [line[0]!, line.at(-1)!] as const;
  const corner = { a: (ends[0].a + ends[1].a) / 2, b: (ends[0].b + ends[1].b) / 2 };
  const most = Math.min(-ends[0].angle, ends[1].angle);
  /** The height of the line at an angle, without the small steps of the skin. */
  const heightAt = (angle: number) => {
    let [sum, all] = [0, 0];
    for (const point of line) {
      const near = Math.exp(-(((point.angle - angle) / 0.09) ** 2));
      sum += point.b * near;
      all += near;
    }
    return all > 1e-9 ? sum / all : corner.b;
  };
  const share = (point: Readonly<V3>, side: -1 | 0 | 1) => {
    const [a, b, c] = of(...frame.of(point));
    const angle = Math.atan2(c, a - EYE_OF_LINE);
    // Behind the corners the cheek stretches between the jaw and the head.
    const level = a > corner.a ? heightAt(angle) : mix(JOINT[1], corner.b, clamp((a - JOINT[0]) / (corner.a - JOINT[0])));
    const soft = smooth(level + 4, level - 9, b) * smooth(-38, -14, a);
    const open = side === 0 ? 0 : smooth(most * 0.9, most * 0.6, Math.abs(angle));
    return mix(soft, side < 0 ? 1 : 0, open);
  };
  const bone = bones.list.push({ name: "jaw", parent: head, at: at(...JOINT).toArray() }) - 1;
  const tongue = bones.list.push({ name: "tongue", parent: bone, at: at(-8, corner.b - 6).toArray() }) - 1;
  return {
    head,
    tongue,
    onHead: (point) => {
      const place = of(...frame.of(point));
      const isUnder = place[0] > corner.a && place[1] < heightAt(Math.atan2(place[2], place[0] - EYE_OF_LINE));
      const own = share(point, place[0] > corner.a ? (isUnder ? -1 : 1) : 0);
      return own < 0.004 ? [[head, 1]] : own > 0.996 ? [[bone, 1]] : [[head, 1 - own], [bone, own]];
    },
    slit: {
      bone,
      share,
      settle(corner) {
        const [a, b, c] = of(...frame.of(corner.at));
        const angle = Math.atan2(c, a - EYE_OF_LINE);
        const line = heightAt(angle);
        const share = smooth(line - 7, line - 5, b) * smooth(most, most * 0.8, Math.abs(angle));
        if (share === 0) return;
        const out = frame.way(Math.cos(angle), 0, Math.sin(angle));
        // From the chin it goes out to the edge as a slanting wall, and not as a shelf.
        const chin = clay.hit(at(EYE_OF_LINE, line - 6).addScaledVector(out, 60 * unit), out.clone().negate(), 60 * unit);
        const past = clamp(corner.at.clone().sub(chin).dot(out) / unit - 1.9 * clamp((b - line + 6) / 6), 0, 14);
        corner.at.addScaledVector(out, -past * unit * share);
        corner.normal.lerp(out, share * smooth(0, 1.5, past)).normalize();
      },
      over(point) {
        const [a, b, c] = of(...frame.of(point));
        const angle = Math.atan2(c, a - EYE_OF_LINE);
        return a > corner.a - 2 && Math.abs(angle) < most ? { high: (b - heightAt(angle)) * unit, along: angle } : null;
      },
    },
  };
}
