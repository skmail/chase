/**
 * What the areas of an object are for its styles. A generator builds the realistic object and may mark an area: `skin.mark = mark("band")`.
 * Each style knows what to do with each role, see `form` in styles.ts. Bodies without a mark get their role from what can be measured.
 */
import type { Part } from "./mesh.ts";

export const ROLES = ["main", "opening", "edge", "band", "thin", "detail", "ornament", "soft", "face", "sign"] as const;
export type Role = (typeof ROLES)[number];
/** What one kind of style takes for an area, when the rule for its role is not good enough. */
export interface Change {
  /** Not there at all. */
  out?: true;
  /** A plain form with so many sides around its axis and so many steps along it. */
  sides?: number;
  steps?: number;
  /** So many times as thick. */
  thick?: number;
  /** At least so many cells thick, for voxels and bricks. */
  cells?: number;
}
export const FAMILIES = ["lowpoly", "voxel", "cartoon", "toy"] as const;
export type Family = (typeof FAMILIES)[number];
export interface Mark extends Partial<Record<Family, Change>> {
  role: Role;
  /** No style leaves it out. */
  keep?: true;
}
export const mark = (role: Role, more: Omit<Mark, "role"> = {}): Mark => ({ role, ...more });

/** The marks of a part, triangle by triangle. 0 is none, and n is the mark n - 1. */
export interface Marks {
  list: Mark[];
  of: Uint8Array | Uint16Array;
}
type Three = [number, number, number];
/** Triangles that hang together. */
export interface Body {
  /** Where each of its triangles begins in the positions. */
  faces: number[];
  low: Three;
  high: Three;
  middle: Three;
  /** The long direction, the next one, and the flat one, with half the length along each. */
  axes: [Three, Three, Three];
  half: Three;
  isRing: boolean;
  mark: Mark;
}
/** What stays of a body when the mesh becomes simpler. */
export type Area = Pick<Body, "low" | "high" | "mark">;

const GRID = 2 ** 16;
/** The triangles of a part that touch each other, as lists of where they begin. */
export function islandsOf(position: Float32Array, size: number): number[][] {
  const parents = new Uint32Array(position.length / 9).map((_, i) => i);
  const rootOf = (i: number): number => {
    let at = i;
    while (parents[at] !== at) at = parents[at] = parents[parents[at]!]!;
    return at;
  };
  const known = new Map<number, number>();
  const step = GRID / 2 / size / 2;
  const snap = (value: number) => Math.min(Math.max(Math.round(value * step) + GRID / 2, 0), GRID * 2 - 1);
  for (let i = 0; i < position.length; i += 3) {
    const key = (snap(position[i]!) * GRID * 2 + snap(position[i + 1]!)) * GRID * 2 + snap(position[i + 2]!);
    const face = Math.floor(i / 9);
    const other = known.get(key);
    if (other === undefined) known.set(key, face);
    else parents[rootOf(face)] = rootOf(other);
  }
  const found = new Map<number, number[]>();
  for (let face = 0; face < parents.length; face++) {
    const root = rootOf(face);
    const list = found.get(root);
    if (list) list.push(face * 9);
    else found.set(root, [face * 9]);
  }
  return [...found.values()];
}

const dot = (a: Three, b: Three) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Three): Three => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};
const cross = (a: Three, b: Three): Three => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The direction in which the points lie widest, and not along `not`. */
function widest(spread: number[], not: Three | null): Three {
  let best: Three = [0, 1, 0];
  let most = -1;
  for (const start of [[0.1, 1, 0.05], [1, 0.05, 0.1], [0.05, 0.1, 1]] as Three[]) {
    let at = start;
    for (let i = 0; i < 24; i++) {
      if (not) {
        const along = dot(at, not);
        at = at.map((x, k) => x - not[k]! * along) as Three;
      }
      at = unit([0, 1, 2].map((r) => spread[r * 3]! * at[0] + spread[r * 3 + 1]! * at[1] + spread[r * 3 + 2]! * at[2]) as Three);
    }
    const reach = dot(at, [0, 1, 2].map((r) => spread[r * 3]! * at[0] + spread[r * 3 + 1]! * at[1] + spread[r * 3 + 2]! * at[2]) as Three);
    if (reach > most * 1.02) [best, most] = [at, reach];
  }
  return Math.hypot(...best) < 0.5 ? (not && Math.abs(not[0]) < 0.9 ? unit(cross(not, [1, 0, 0])) : [0, 0, 1]) : best;
}

type Shape = Omit<Body, "faces" | "mark">;
/** Axes, size and kind of some triangles. */
export function shapeOf(position: Float32Array, faces: readonly number[]): Shape {
  const [low, high]: [Three, Three] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  // A large body tells its form with some of its corners.
  const step = Math.max(1, Math.floor(faces.length / 400));
  for (const i of faces) for (let c = 0; c < 9; c++) {
    const k = c % 3;
    low[k] = Math.min(low[k]!, position[i + c]!);
    high[k] = Math.max(high[k]!, position[i + c]!);
  }
  const middle = low.map((x, k) => (x + high[k]!) / 2) as Three;
  const spread = Array.from({ length: 9 }, () => 0);
  const each = (use: (p: Three) => void) => {
    for (let f = 0; f < faces.length; f += step) for (let c = 0; c < 9; c += 3) use([0, 1, 2].map((k) => position[faces[f]! + c + k]! - middle[k]!) as Three);
  };
  each((p) => { for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) spread[r * 3 + c]! += p[r]! * p[c]!; });
  const first = widest(spread, null);
  const second = widest(spread, first);
  const axes: Body["axes"] = [first, second, unit(cross(first, second))];
  const half: Three = [0, 0, 0];
  let nearest = Infinity;
  each((p) => {
    axes.forEach((axis, k) => (half[k] = Math.max(half[k]!, Math.abs(dot(p, axis)))));
    nearest = Math.min(nearest, Math.hypot(dot(p, first), dot(p, second)));
  });
  const isRing = half[1] > half[0] * 0.8 && nearest > half[0] * 0.55 && half[2] < half[0] * 0.8;
  return { low, high, middle, axes, half, isRing };
}

const SOFT = /cloth|fur|leaf|leaves|foliage|moss|grass|cushion|pillow|wool|feather|petal|fabric|canvas|thatch|hair|flesh/i;
const FACE = /eye|nose|mouth|teeth|tongue/i;
const OPENING = /glass|window|pane|shutter|door/i;
/** The role of a body that nobody marked. `same` is how many like it there are. */
export function guessRole({ half, isRing }: Shape, size: number, name: string, same: number): Role {
  const [long, wide, thin] = [...half].sort((a, b) => b - a).map((h) => (h * 2) / size) as Three;
  if (FACE.test(name)) return "face";
  if (long < 0.035 || (long < 0.07 && same >= 4)) return "detail";
  if (OPENING.test(name)) return "opening";
  if (SOFT.test(name)) return "soft";
  if (isRing && thin < long * 0.45) return "band";
  if (wide < 0.045 && long > wide * 4) return "thin";
  if (thin < 0.02 && wide < 0.09 && long > wide * 3) return "band";
  return "main";
}

/** All bodies of a part with their roles. `areas` come from the same part before it became simpler. */
export function bodiesOf(part: Pick<Part, "position" | "marks" | "areas" | "material">, size: number): Body[] {
  const { position, marks, areas, material } = part;
  const shapes = islandsOf(position, size).map((faces) => ({ faces, ...shapeOf(position, faces) }));
  const kindOf = ({ faces, half }: (typeof shapes)[number]) => `${faces.length} ${half.map((h) => Math.round((h / size) * 200)).join()}`;
  const kinds = new Map<string, number>();
  for (const one of shapes) kinds.set(kindOf(one), (kinds.get(kindOf(one)) ?? 0) + 1);
  return shapes.map((one) => {
    const marked = marks ? marks.of[one.faces[one.faces.length >> 1]! / 9]! : 0;
    const known = marked > 0 ? marks!.list[marked - 1]! : areas && nearestArea(areas, one, size);
    return { ...one, mark: known ?? { role: guessRole(one, size, material.name, kinds.get(kindOf(one))!) } };
  });
}
/** Only areas that somebody marked are kept, so there are few. */
function nearestArea(areas: readonly Area[], { low, high }: Shape, size: number): Mark | undefined {
  let [best, least] = [undefined as Mark | undefined, size * 0.03];
  for (const area of areas) {
    let far = 0;
    for (let k = 0; k < 3; k++) far = Math.max(far, Math.abs(area.low[k]! - low[k]!), Math.abs(area.high[k]! - high[k]!));
    if (far < least) [best, least] = [area.mark, far];
  }
  return best;
}
/** The marked bodies in a form that outlives a simpler mesh. */
export function keepAreas(part: Part, size: number): Part {
  const { marks, ...rest } = part;
  if (!marks) return part;
  return { ...rest, areas: bodiesOf(part, size).filter(({ faces }) => marks.of[faces[faces.length >> 1]! / 9]! > 0).map(({ low, high, mark: own }) => ({ low, high, mark: own })) };
}
