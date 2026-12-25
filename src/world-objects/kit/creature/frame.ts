/** The head in centimetres: x ahead from the front of the eyes, y up, z to the side. A face is measured on photos in these numbers. */
import { type Animal } from "../animal/species.ts";
import { type V3, vec } from "../animal/skin.ts";

/** The axes of the head, from the line of the back. */
export class HeadFrame {
  readonly zero: V3;
  readonly ahead: V3;
  readonly over: V3;
  readonly side: V3;
  /** One centimetre of the measured cat, in metres of this one. */
  readonly cm: number;

  /** `cm` is a centimetre in parts of the withers, and `at` the place of the poll in centimetres. The axes come from one row of the head. */
  constructor({ spine, species, build, scale, keys: { poll } }: Animal, { cm, at: [px, py], row = 3 }: { cm: number; at: readonly [x: number, y: number]; row?: number }) {
    const { top, bottom, side } = spine.section(poll + 1 + row);
    const [along, high] = species.head[row]!;
    this.cm = build.headSize * scale * cm;
    this.over = top.clone().sub(bottom).normalize();
    this.side = side.clone();
    this.ahead = this.over.clone().cross(this.side);
    // The rows of the table start at the poll.
    this.zero = top.clone().addScaledVector(this.over, -(high / cm + py) * this.cm).addScaledVector(this.ahead, -((along * species.headLength) / cm + px) * this.cm);
  }

  at(x: number, y: number, z = 0): V3 {
    return this.zero.clone().addScaledVector(this.ahead, x * this.cm).addScaledVector(this.over, y * this.cm).addScaledVector(this.side, z * this.cm);
  }
  way(x: number, y: number, z = 0): V3 {
    return vec(0, 0).addScaledVector(this.ahead, x).addScaledVector(this.over, y).addScaledVector(this.side, z).normalize();
  }
  /** Where a point lies in centimetres of the head. */
  of(point: Readonly<V3>): readonly [x: number, y: number, z: number] {
    const rel = point.clone().sub(this.zero).divideScalar(this.cm);
    return [rel.dot(this.ahead), rel.dot(this.over), rel.dot(this.side)];
  }
}
