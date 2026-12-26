/** Dry leaves, one after the other onto the pile, until they are a drift: thick in the middle, single leaves at its edge. */
import { Vector3 } from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { bowAt } from "../textures/leaf.ts";
import { clamp, mix, scaled, type V3, v3 } from "./form.ts";
import { cardFor, CELLS, type FlatLeaf, LEAF_KINDS, SHAPES, solidLeaf } from "./leaf-shape.ts";
import { beside, type Pile, type Places, shareOf } from "./pile.ts";
import { type LeafKind, type Spec, steps } from "./spec.ts";

/** The kind of leaf in each row of the picture. */
export const rowsFor = ({ leafKind }: Spec): readonly LeafKind[] => (leafKind === "mixed" ? LEAF_KINDS : [leafKind, leafKind, leafKind, leafKind]);
/** The size of the whole picture in metres. */
export const pictureSize = (s: Spec): number => CELLS * s.leafSize * (s.leafKind === "mixed" ? 0.096 : SHAPES[s.leafKind].long);

/** The length of midrib that every kind of leaf has whole, in parts of a cell. */
const [RIB, RIB_END] = [0.42, 0.88];
/** Places on the midrib of a leaf, which is pale and never has a hole. Thin things are cut from it: needles, and shoots of moss. */
export function bladeOf(s: Spec, pick: number, long = 0): (across: number, along: number) => [number, number] {
  const cell = pictureSize(s) / CELLS;
  // What is longer than the rib is drawn a little longer than it is.
  const fit = Math.min(((RIB_END - RIB) * cell) / Math.max(long, 1e-6), 1);
  const wider = Math.max(0.62 / fit, 0.65);
  const name = Math.floor(pick * 1000) % CELLS ** 2;
  const [column, row] = [name % CELLS, Math.floor(name / CELLS)];
  return (across, along) => {
    const v = RIB + (along * fit) / cell;
    return [(column + 0.5 + bowAt(name, v)) * cell + across * wider, (row + v) * cell];
  };
}

/** How one leaf dried. Angles are in radians. */
interface Curl {
  long: number;
  /** Turn from rim to rim. Above 0 the rims rise. */
  cup: number;
  /** Turn from the stalk to the tip, and how much more the tip rolls. */
  bow: number;
  roll: number;
  twist: number;
  ripple: number;
  phase: number;
}

/** The slope of the midrib. */
const turnAt = ({ bow, roll }: Curl, t: number) => bow * (t - 0.5) + roll * Math.max(t - 0.55, 0) ** 2 * 5;

/** Bends the flat leaf in space: x across, z along, y up. A cylinder along the midrib keeps its width, so it stays a leaf. */
function curled({ points }: FlatLeaf, half: number, curl: Curl): V3[] {
  const { long, cup, twist, ripple, phase } = curl;
  const rows = new Map<number, { at: V3; turn: number }>();
  const midAt = (y: number) => {
    const found = rows.get(y);
    if (found) return found;
    const at = v3(0, 0, 0);
    for (let k = 0; k < 8; k++) {
      const t = ((k + 0.5) / 8) * y;
      at.y += Math.sin(turnAt(curl, t)) * (y / 8) * long;
      at.z += Math.cos(turnAt(curl, t)) * (y / 8) * long;
    }
    const made = { at, turn: turnAt(curl, y) };
    rows.set(y, made);
    return made;
  };
  const bend = cup / (half * 2);
  return points.map(([x, y]) => {
    const { at, turn } = midAt(y);
    const angle = x * bend;
    const [flat, high] = Math.abs(bend) < 0.02 ? [x, 0] : [Math.sin(angle) / bend, (1 - Math.cos(angle)) / bend];
    const wave = ripple * Math.sin(phase + y * 17 + (x > 0 ? 2 : 0)) * (x / half) ** 2 * 0.09;
    const by = twist * (y - 0.4);
    const [side, up] = [flat * Math.cos(by) - (high + wave) * Math.sin(by), flat * Math.sin(by) + (high + wave) * Math.cos(by)];
    return v3(at.x + side * long, at.y + up * long * Math.cos(turn), at.z - up * long * Math.sin(turn));
  });
}

interface Leaf {
  flat: FlatLeaf;
  points: V3[];
  tint: Tint;
  /** The corner of its cell in the picture, in metres. */
  corner: [number, number];
}

function curlOf(s: Spec, kind: LeafKind, rng: Rng): Curl {
  const dry = clamp(s.leafCurl * mix(0.75, 1.2, s.dry) * rng.range(0.35, 1.5), 0, 1.6);
  const isHollow = rng.chance(s.leafCup) ? 1 : -1;
  return {
    long: SHAPES[kind].long * s.leafSize * rng.range(0.72, 1.14),
    cup: isHollow * dry * rng.range(1, 2.9) + rng.range(-0.15, 0.15),
    bow: isHollow * dry * rng.range(-0.5, 1.5),
    roll: rng.range(-1.4, 1.9) * dry,
    twist: rng.range(-1.5, 1.5) * dry,
    ripple: rng.range(0.25, 1) * (0.25 + dry),
    phase: rng.range(0, 6),
  };
}

/** Puts the leaf on the pile: it lies as steep as the pile there, and its rim bends where something is in its way. */
function settle({ faces }: FlatLeaf, points: V3[], { pile, at, rng }: { pile: Pile; at: { x: number; z: number }; rng: Rng }): void {
  const heap = clamp(pile.height(at.x, at.z) / 0.05);
  const [yaw, pitch, roll] = [rng.range(0, Math.PI * 2), rng.range(-1, 1) * (0.1 + heap * 0.5), rng.range(-1, 1) * (0.12 + heap * 0.6)];
  const middle = points.reduce((sum, p) => sum.add(p), v3(0, 0, 0)).divideScalar(points.length);
  const [ax, az] = [new Vector3(1, 0, 0), new Vector3(0, 0, 1)];
  const up = new Vector3(0, 1, 0);
  for (const p of points) {
    p.sub(middle).applyAxisAngle(ax, pitch).applyAxisAngle(az, roll).applyAxisAngle(up, yaw);
    p.x += at.x;
    p.z += at.z;
  }
  const rests = points.map((p) => pile.height(p.x, p.z) - p.y).toSorted((a, b) => a - b);
  // A few places give way, or one stiff corner would hold the whole leaf up.
  const lift = rests[Math.floor((rests.length - 1) * 0.86)]!;
  for (const p of points) p.y += lift;
  // What stands under one corner lifts the places around it too, or the leaf would become longer there.
  const pushed = points.map((p) => pile.height(p.x, p.z) + 0.0004 - p.y);
  if (pushed.every((by) => by <= 0)) return;
  const raised = pushed.map((by) => Math.max(by, 0));
  const edges = faces.flatMap(([a, b, c]) => [[a, b], [b, c], [c, a]] as const).map(([a, b]) => [a, b, 0.9 * points[a]!.distanceTo(points[b]!)] as const);
  const pull = ([a, b, long]: readonly [number, number, number]) => {
    if (raised[a]! < raised[b]! - long) raised[a] = raised[b]! - long;
    else if (raised[b]! < raised[a]! - long) raised[b] = raised[a]! - long;
  };
  for (let round = 0; round < 2; round++) {
    for (const edge of edges) pull(edge);
    for (let k = edges.length - 1; k >= 0; k--) pull(edges[k]!);
  }
  points.forEach((p, i) => (p.y += raised[i]!));
}

export class Drift {
  private readonly leaves: Leaf[] = [];
  private readonly s: Spec;
  private readonly rows: readonly LeafKind[];
  private readonly cell: number;

  constructor(s: Spec) {
    this.s = s;
    this.rows = rowsFor(s);
    this.cell = pictureSize(s) / CELLS;
  }

  /** The leaves with these numbers. Later ones lie on earlier ones and on what came between. */
  add(from: number, to: number, places: Places, pile: Pile): void {
    const { s, rows, cell } = this;
    for (let i = from; i < to; i++) {
      const rng = s.rng.fork(`leaf ${i}`);
      const row = rng.int(0, CELLS - 1);
      const kind = rows[row]!;
      const flat = s.strands ? cardFor(kind, steps(s.detail, 6, 3)) : solidLeaf(kind, kind === "maple" ? steps(s.detail, 12, 5) : steps(s.detail, 9, 2));
      const points = curled(flat, SHAPES[kind].half, curlOf(s, kind, rng));
      // Wind lays them where it is flat, beside a branch and not on it.
      const first = places.any(rng, shareOf(s.leaves));
      const spots = [first, ...Array.from({ length: 2 }, () => beside(first, cell * 0.6, rng))];
      const spot = spots.reduce((best, one) => (places.roughness(one, cell * 0.4) < places.roughness(best, cell * 0.4) ? one : best));
      settle(flat, points, { pile, at: spot, rng });
      const loft = clamp(s.drift, 0.05, 0.95) * pile.loftAt(spot, 0.03 * s.size + (s.spread / Math.sqrt(s.long)) * 0.22);
      for (const [a, b, c] of flat.faces) pile.addFace(points[a]!, points[b]!, points[c]!, loft);
      const blend = clamp((rng.range(0, 1) < s.leafBlend ? rng.range(0.45, 1) : rng.range(0, 0.25)) * Math.min(s.leafBlend * 4, 1));
      const tone = rng.range(0.78, 1.16);
      const tint: Tint = [mix(1, s.second[0], blend) * tone, mix(1, s.second[1], blend) * tone, mix(1, s.second[2], blend) * tone];
      this.leaves.push({ flat, points, tint, corner: [rng.int(0, CELLS - 1) * cell + cell / 2, row * cell] });
    }
  }

  /** Leaves that lie deep in the drift are in the shade of the others. */
  addTo(skin: Skin, pile: Pile): void {
    const { cell, s } = this;
    const deep = 0.05 * s.leafSize;
    for (const { flat, points, tint, corner } of this.leaves) {
      const uvs = flat.points.map(([x, y]): [number, number] => [corner[0] + x * cell, corner[1] + y * cell]);
      const normals = this.normalsOf(flat, points);
      const tints = points.map((p) => scaled(tint, 1 - 0.6 * clamp((pile.height(p.x, p.z) - p.y - 0.004) / deep) ** 0.7));
      for (const [a, b, c] of flat.faces) {
        skin.triangle([points[a]!, points[b]!, points[c]!], [uvs[a]!, uvs[b]!, uvs[c]!], { normals: [normals[a]!, normals[b]!, normals[c]!], tints: [tints[a]!, tints[b]!, tints[c]!] });
      }
    }
  }

  private normalsOf({ faces }: FlatLeaf, points: readonly V3[]): V3[] {
    const normals = points.map(() => v3(0, 0, 0));
    for (const [a, b, c] of faces) {
      const n = points[b]!.clone().sub(points[a]!).cross(points[c]!.clone().sub(points[a]!));
      for (const k of [a, b, c]) normals[k]!.add(n);
    }
    for (const n of normals) {
      if (n.lengthSq() < 1e-24) n.set(0, 1, 0);
      n.normalize();
      // A card has one light for both of its sides, and it is looked at from above.
      if (this.s.strands) {
        if (n.y < 0) n.negate();
        n.y += 0.12;
        n.normalize();
      }
    }
    return normals;
  }
}
