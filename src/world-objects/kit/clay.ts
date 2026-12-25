/**
 * Clay: a form of soft masses that flow into each other. Skull, cheek, thigh and toe are masses; eyelids, nostrils and lips are cut into
 * them. The result is one closed skin with even faces, and finer ones where you ask for them. It knows nothing of animals.
 */
import { Vector3 } from "../maths/index.ts";
import { Ball, type Mass, type Melt, Run, type Slice } from "./clay/masses.ts";
import { type ClaySkin, type Field, type Focus, skinOf } from "./clay/mesh.ts";

export type { ClaySkin, Focus } from "./clay/mesh.ts";
export type { Slice } from "./clay/masses.ts";

type V3 = Readonly<Vector3>;
const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)] as const;

interface Part {
  melt: number;
  masses: Mass[];
}
interface Room {
  parts: { index: number; melt: number; masses: Mass[] }[];
}

const melted = (a: number, b: number, over: number): number => {
  const near = over - Math.abs(a - b);
  return near > 0 ? Math.min(a, b) - (near * near) / (4 * over) : Math.min(a, b);
};

export class Clay implements Field {
  private readonly parts: Part[] = [{ melt: 0, masses: [] }];
  private readonly isEven: boolean;

  /** `isEven` is for forms with thick ends, as a snout, see masses.ts. */
  constructor(isEven = false) {
    this.isEven = isEven;
  }

  /** What follows is one part, like a leg. It melts with the first part, and never with another one, so legs side by side stay apart. */
  part(melt: number): number {
    return this.parts.push({ melt, masses: [] }) - 1;
  }

  /** Starts with all that another form has now. */
  copy(other: Clay): this {
    this.parts.splice(0, this.parts.length, ...other.parts.map(({ melt, masses }) => ({ melt, masses: [...masses] })));
    return this;
  }

  /** A stretched ball. Its axes are x, y and z when you give none. */
  ball(at: V3, half: readonly [number, number, number], { axes = AXES, ...melt }: Melt & { axes?: readonly [V3, V3, V3] } = {}): this {
    this.parts.at(-1)!.masses.push(new Ball(at, axes, half, melt));
    return this;
  }

  /** A long form through slices. */
  run(slices: readonly Slice[], melt: Melt = {}): this {
    this.parts.at(-1)!.masses.push(Run.through(slices, { isEven: this.isEven, ...melt }));
    return this;
  }

  box(): readonly [number[], number[]] {
    const all = this.parts.flatMap(({ masses }) => masses.filter(({ cut }) => !cut));
    const most = (d: number, pick: "low" | "high") => (pick === "low" ? Math.min(...all.map(({ low }) => low[d]!)) : Math.max(...all.map(({ high }) => high[d]!)));
    return [[0, 1, 2].map((d) => most(d, "low")), [0, 1, 2].map((d) => most(d, "high"))];
  }

  /** Only what can matter in a room of this size around a point. `within` is a larger room around it, when there is one. */
  room(x: number, y: number, z: number, reach: number, within?: Room): Room {
    const all = within?.parts ?? this.parts.map((part, index) => ({ ...part, index }));
    return {
      parts: all.flatMap(({ index, melt, masses }) => {
        const own = masses.flatMap((mass) => mass.near(x, y, z, reach + 1.7 * (mass.melt + melt)) ?? []);
        return own.some(({ cut }) => !cut) ? [{ index, melt, masses: own }] : [];
      }),
    };
  }

  /** How far a point is from the skin, and in `owner` the part that it belongs to. */
  far({ parts }: Room, x: number, y: number, z: number, owner?: { part: number }): number {
    let first = Infinity;
    let best = Infinity;
    let least = Infinity;
    for (let p = 0; p < parts.length; p++) {
      const { index, melt, masses } = parts[p]!;
      let own = Infinity;
      for (let m = 0; m < masses.length; m++) {
        const mass = masses[m]!;
        const next = mass.far(x, y, z);
        own = mass.cut ? -melted(-own, next, Math.max(mass.melt, 1e-9)) : own === Infinity ? next : melted(own, next, Math.max(mass.melt, 1e-9));
      }
      if (index === 0) first = best = own;
      else best = Math.min(best, first === Infinity ? own : melted(first, own, melt));
      if (owner && own < least) {
        least = own;
        owner.part = index;
      }
    }
    return best;
  }

  /** The first part alone: a trunk without its sleeves, for what lies on it. */
  trunk(): Clay {
    const alone = new Clay();
    alone.parts.splice(0, alone.parts.length, ...this.parts.slice(0, 1));
    return alone;
  }

  /** Where a line from a point meets the skin from outside. `way` has length 1. */
  hit(from: V3, way: V3, reach: number): Vector3 {
    const at = new Vector3().copy(from);
    const room = this.room(from.x + (way.x * reach) / 2, from.y + (way.y * reach) / 2, from.z + (way.z * reach) / 2, reach);
    let gone = 0;
    for (let i = 0; i < 60 && gone < reach; i++) {
      const far = this.far(room, at.x, at.y, at.z);
      if (Math.abs(far) < reach * 1e-5) break;
      gone += Math.min(far, reach * 0.3) * 0.8;
      at.copy(from).addScaledVector(way, gone);
    }
    return at;
  }

  /** Where a line from inside comes out. `way` has length 1. */
  leave(from: V3, way: V3, reach: number): Vector3 {
    const at = new Vector3().copy(from);
    const room = this.room(from.x + (way.x * reach) / 2, from.y + (way.y * reach) / 2, from.z + (way.z * reach) / 2, reach);
    for (let i = 0, gone = 0; i < 60 && gone < reach; i++) {
      const far = this.far(room, at.x, at.y, at.z);
      if (far > -reach * 1e-4) break;
      gone += Math.max(-far * 0.8, reach * 1e-4);
      at.copy(from).addScaledVector(way, gone);
    }
    return at;
  }

  /** The way out of the form at a place on its skin. `near` is a small distance. */
  outAt({ x, y, z }: V3, near: number): Vector3 {
    const room = this.room(x, y, z, near * 2);
    const far = (a: number, b: number, c: number) => this.far(room, x + a * near, y + b * near, z + c * near);
    return new Vector3(far(1, 0, 0) - far(-1, 0, 0), far(0, 1, 0) - far(0, -1, 0), far(0, 0, 1) - far(0, 0, -1)).normalize();
  }

  /** `size` is the length of an edge, and `fine` makes edges shorter at a place. An opening that is smaller than `size` needs a `focus`. From about `most` faces on, none gets smaller. */
  skin(size: number, fine?: (x: number, y: number, z: number) => number, focus?: Focus, most?: number): ClaySkin {
    return skinOf(this, size, fine, focus, most);
  }
}
