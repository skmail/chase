/** The kit makes the ears, the skull and the trunk of one measured elephant. These catch its rings and slices before they are built, so each of them can take another form. */
import type { Hold } from "../../../kit/rig.ts";
import { Clay, type Slice } from "../../../kit/clay.ts";
import type { V3 } from "../../../kit/animal.ts";
import { Skin } from "../../../kit/shape.ts";

export interface Sheet {
  rings: V3[][];
  hold: Hold;
}
export class CaughtSkin extends Skin {
  readonly sheets: Sheet[] = [];

  override loft(rings: Parameters<Skin["loft"]>[0]): void {
    this.sheets.push({ rings: rings.map((ring) => ring.map((at) => at.clone())), hold: this.follow?.(rings[0]![0]!) ?? [] });
  }
}

type Ball = Parameters<Clay["ball"]>;
type Melt = NonNullable<Parameters<Clay["run"]>[1]>;
export class CaughtClay extends Clay {
  readonly runs: { slices: readonly Slice[]; melt: Melt }[] = [];
  readonly balls: { at: V3; half: Ball[1]; look: NonNullable<Ball[2]> }[] = [];
  melt = 0;

  override part(melt: number): number {
    this.melt = melt;
    return 0;
  }
  override run(slices: readonly Slice[], melt: Melt = {}): this {
    this.runs.push({ slices, melt });
    return this;
  }
  override ball(at: Ball[0], half: Ball[1], look: Ball[2] = {}): this {
    this.balls.push({ at: at.clone(), half, look });
    return this;
  }
}
