/**
 * The ears: the hollow sheet of the kit with its rolled edge, brought to the outline of an African or an Asian ear, with a soft round
 * lobe, an uneven edge, and a drawing of its own that lies on it once, so its veins run from the root to the edge.
 */
import { clamp, mix, smooth, type V3 } from "../../../kit/animal.ts";
import type { Clay } from "../../../kit/clay.ts";
import { addElephantEars, type HeadFrame } from "../../../kit/creature.ts";
import type { Hold } from "../../../kit/rig.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { HeadLines } from "../../../kit/species.ts";
import { CaughtSkin } from "./caught.ts";
import type { Grid } from "./head.ts";

/** The free edge from the lobe up, in units of the photos of the head: away from the root, and height over the eye. */
const AFRICAN = [[2, -92], [11, -106], [25, -112], [43, -108], [66, -95], [93, -77], [122, -56], [150, -31], [174, -2], [190, 30], [196, 62], [189, 93], [169, 117], [139, 133], [104, 139], [66, 138], [28, 130]] as const;
const ASIAN = [[4, -44], [10, -56], [20, -59], [32, -52], [44, -37], [55, -18], [65, 3], [75, 25], [84, 47], [91, 69], [95, 90], [94, 109], [86, 124], [74, 133], [58, 137], [42, 137], [27, 133]] as const;
/** Height of the lower and the upper end of the root. */
const ROOTS = { african: [-34, 104], asian: [-8, 116] } as const;
/** The part of the way to the edge where the kit begins to roll it. */
const ROLLED = 0.86;

/** Half the size of the drawing, in units: one tile holds a whole African ear. */
const TILE = 300;
export const earTile = (grid: Grid, size: number) => TILE * grid.unit * Math.max(size, 0.3);

export interface EarForm {
  isAsian: number;
  /** 1 is the measured ear. */
  size: number;
  width: number;
  /** 0 lies on the neck and 1 stands out to the side. */
  aside: number;
  wave: number;
  /** The upper edge: -1 rolls to the back, 1 falls over to the front. */
  fold: number;
  /** Notches and tears in the edge. */
  torn: number;
}
/** What the ears grow on. */
export interface Head {
  clay: Clay;
  /** Neck, body and legs without the head, for what lies under the ears. */
  bare: Clay;
  frame: HeadFrame;
  lines: HeadLines;
  grid: Grid;
}
export interface EarPlace {
  at: V3;
  normal: V3;
  /** 0 at the root and 1 at the free edge. */
  edge: number;
  /** 0 at the lobe and 1 at the top. */
  high: number;
  isFront: boolean;
}
export interface EarLook {
  tint: (place: EarPlace) => Tint;
  /** The bones there: `away` is 0 at the root and 1 at the edge. */
  hold: (left: number, away: number) => Hold;
  detail: number;
}

const along = (rows: readonly (readonly [number, number])[], t: number, k: 0 | 1): number => {
  const at = clamp(t) * (rows.length - 1);
  const i = Math.min(Math.floor(at), rows.length - 2);
  const value = (n: number) => rows[clamp(n, 0, rows.length - 1)]![k];
  const [a, b, c, d, u] = [value(i - 1), value(i), value(i + 1), value(i + 2), at - i];
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
};

interface Corner {
  at: V3;
  out: V3;
  uv: readonly [number, number];
  tint: Tint;
  hold: Hold;
}

/** How much of the edge is missing there: a few healed tears, each with its own width and round lips. */
function tearsOf(torn: number, rng: Rng): (a: number) => number {
  const notches = Array.from({ length: 5 }, () => ({ at: rng.range(0.14, 0.68), wide: rng.range(0.05, 0.085), deep: rng.range(0.05, 0.14) }));
  return (a) => notches.reduce((sum, { at, wide, deep }, i) => sum + deep * clamp(torn * 5 - i) * Math.max(1 - ((a - at) / wide) ** 2, 0) ** 2, 0);
}

const outlineOf = (isAsian: number) => AFRICAN.map(([u, v], i): readonly [number, number] => [mix(u, ASIAN[i]![0], isAsian), mix(v, ASIAN[i]![1], isAsian)]);
/** From lying nearly along the neck to square to it. */
const [LIES, OPEN] = [0.2, 1.45];
const turnOf = (aside: number) => mix(LIES, OPEN, aside);

/** The skin of the head beside its middle. A shoulder can stand before it on the side to which the head turns, so the free side counts for both. */
function onHead(clay: Clay, { at, axes: [, , side], unit }: Grid, [x, y]: readonly [number, number], left: number): V3 {
  const middle = at(x, y, 0);
  const halves = [1, -1].map((way) => clay.hit(at(x, y, way * 190), side.clone().multiplyScalar(-way), 260 * unit).sub(middle).dot(side) * way);
  return middle.addScaledVector(side, left * Math.max(Math.min(...halves), 30 * unit));
}

/** Both ears where they are free of the body. `turns` has the angle of the right and of the left one, `aside` belongs to the wider. */
export interface OpenEars extends EarForm {
  turns: readonly [right: number, left: number];
}
const turnFor = ({ turns }: OpenEars, left: number) => turns[left > 0 ? 0 : 1];

/** An ear that would go through neck or shoulder opens until it lies on them. */
export function openedOver({ clay, bare, grid }: Pick<Head, "clay" | "bare" | "grid">, form: EarForm): OpenEars {
  const { unit, axes: [fore, over, side] } = grid;
  const edge = outlineOf(form.isAsian);
  const places = [4, 6, 8, 10, 12].flatMap((i) => [0.35, 0.65, 0.95].map((t) => ({ far: edge[i]![0] * form.size * form.width * t, up: (edge[i]![1] - 30) * form.size * t })));
  const turnBeside = (left: number): number => {
    const inwards = side.clone().multiplyScalar(-left);
    const root = onHead(clay, grid, [-88, 30], left);
    /** How far the body stands out beside the root there. */
    const outAt = (behind: number, up: number) => -bare.hit(root.clone().addScaledVector(fore, -behind * unit).addScaledVector(over, up * unit).addScaledVector(side, left * 170 * unit), inwards, 330 * unit).sub(root).dot(inwards) / unit;
    // The sheet is hollow, so it needs some room behind its middle.
    const turn = places.reduce((now, { far, up }) => Math.max(now, Math.min(Math.atan2(outAt(far * Math.cos(now), up) + 11, far * Math.cos(now)), 1.25)), turnOf(form.aside));
    // A head that is turned far lays its ear against the shoulder. This one swings ahead.
    const inside = (at: number) => Math.max(...places.map(({ far, up }) => outAt(far * Math.cos(at), up) - far * Math.sin(at)));
    const further = Array.from({ length: 9 }, (_, i) => turn + i * 0.1).filter((at) => at < 2.1);
    if (inside(turn) < 2) return turn;
    const depths = further.map(inside);
    const free = depths.findIndex((depth) => depth < 2);
    return further[free < 0 ? depths.indexOf(Math.min(...depths)) : free]!;
  };
  const turns = [turnBeside(1), turnBeside(-1)] as const;
  return { ...form, turns, aside: (Math.min(Math.max(...turns), 1.25) - LIES) / (OPEN - LIES) };
}

export function addEars(skin: Skin, { clay, bare, frame, lines, grid }: Head, form: OpenEars, { tint, hold, detail }: EarLook, rng: Rng): void {
  const { isAsian, size, width, aside, wave, fold, torn } = form;
  const { unit, axes: [fore, over, side], of } = grid;
  const caught = new CaughtSkin();
  addElephantEars(caught, frame, lines, { length: 1, width: 1, aside, wave }, { tint: [1, 1, 1], hold: () => [], detail: detail * 1.15 });
  const edge = outlineOf(isAsian);
  const [low, high] = [0, 1].map((i) => mix(ROOTS.african[i]!, ROOTS.asian[i]!, isAsian)) as [number, number];
  const middle = (low + high) / 2;
  const metres = earTile(grid, size);
  caught.sheets.forEach(({ rings }, index) => {
    const left = index === 0 ? 1 : -1;
    const turn = turnFor(form, left);
    // Square to the sheet as the kit opened it, which is the same for both.
    const hollow = fore.clone().multiplyScalar(Math.sin(turnOf(aside))).addScaledVector(side, left * Math.cos(turnOf(aside)));
    const tears = tearsOf(torn, rng.fork(`tears ${left}`));
    const uneven = rng.fork(`edge ${left}`).range(0, 6);
    const out = fore.clone().multiplyScalar(-Math.cos(turn)).addScaledVector(side, left * Math.sin(turn));
    const front = fore.clone().multiplyScalar(Math.sin(turn)).addScaledVector(side, left * Math.cos(turn));
    const columns = rings[0]!.length / 2;
    /** The middle of the kit's sheet, and half its thickness. */
    const rows = rings.map((ring) => {
      const faces = left > 0 ? ring : ring.toReversed();
      return Array.from({ length: columns }, (_, j) => {
        const [a, b] = [faces[j]!, faces[columns * 2 - 1 - j]!];
        return { at: a.clone().add(b).multiplyScalar(0.5), thick: a.distanceTo(b) / 2 };
      });
    });
    const away = Array.from({ length: columns }, (_, j) => mix(-0.12, 1, (j / (columns - 1)) ** 0.85));
    const still = away.findIndex((t) => t > 0);
    const flat = away.findLastIndex((t) => t < ROLLED);
    const start = onHead(clay, grid, [-88, middle], left).dot(out);
    const sheet = rows.map((row, i): Point[] => {
      const a = i / (rows.length - 1);
      const root = row[still]!.at.clone().lerp(row[still - 1]!.at, away[still]! / (away[still]! - away[still - 1]!));
      // On the skull of this animal, wherever its side is.
      const [x] = of(root);
      const y = middle + (mix(low, high, a) - middle) * mix(1, size, 0.6);
      const base = onHead(clay, grid, [x, y], left).addScaledVector(side, -left * 3 * unit);
      const lobe = smooth(0.5, 0.1, a);
      // The upper edge runs into the head and does not stop beside it.
      const ends = smooth(0.78, 1, a);
      const short = smooth(18, 95, along(edge, a, 0));
      const ragged = 1 - 0.018 * wave * Math.sin(a * 57 + uneven) - 0.012 * wave * Math.sin(a * 131 + uneven * 2) - tears(a);
      const [far, up] = [along(edge, a, 0) * size * width * ragged, middle + (along(edge, a, 1) - middle) * size * mix(1, ragged, 0.5)];
      return row.map(({ at, thick }, j) => {
        const t = away[j]!;
        const deep = at.clone().sub(root).dot(hollow) / unit;
        // The kit rolls the upper edge to the back. The same roll goes to the front when it falls over.
        const plain = row[flat]!.at.clone().sub(root).dot(hollow) / unit;
        // At its upper and lower corner the ear is short, and so is the roll.
        const rolled = t > ROLLED ? plain + (deep - plain) * (deep < plain ? -fold : 1) * short : deep * mix(0.4, 1, short);
        const falls = (1 - ends) * smooth(0.62, 0.84, a) * smooth(ROLLED - 0.1, 1, t) * Math.max(fold, 0);
        return {
          at: base.clone().addScaledVector(side, left * (Math.min(t, 0) * 110 - 14 * ends) * unit).addScaledVector(out, t * far * unit).addScaledVector(over, ((up - y) * t - falls * 26 * size) * unit).addScaledVector(front, (rolled * mix(1, size, 0.7) * (1 - 0.8 * ends) + falls * 9 + lobe * t * t * 5) * unit),
          thick: thick * mix(0.8, 1, size) * (1 - 0.5 * ends), a, t,
          flat: [t * far * unit + base.dot(out) - start, (y + (up - y) * t - middle) * unit],
        };
      });
    });
    liftOver(bare, sheet, front, unit);
    measured(sheet, still);
    addSheet(skin, sheet, { left, front, metres, tint, hold: (t) => hold(left, t) });
  });
}

/** Where the shoulder is still higher than the hollow of an ear, the ear bends over it. */
function liftOver(clay: Clay, sheet: readonly (readonly Point[])[], out: V3, unit: number): void {
  const inwards = out.clone().negate();
  let lifts = sheet.map((row) => row.map(({ at, t }) => {
    if (t < 0.1) return 0;
    const over = clay.hit(at.clone().addScaledVector(out, 130 * unit), inwards, 210 * unit).sub(at).dot(out);
    return Math.max(over + 5 * unit * smooth(0.1, 0.3, t), 0);
  }));
  for (let turn = 0; turn < 4; turn++) {
    const now = lifts;
    const near = (i: number, j: number) => now[clamp(i, 0, now.length - 1)]![clamp(j, 0, now[0]!.length - 1)]!;
    lifts = now.map((row, i) => row.map((own, j) => Math.max(own, (near(i - 1, j) + near(i + 1, j) + near(i, j - 1) + near(i, j + 1)) / 4)));
  }
  sheet.forEach((row, i) => {
    // From its root it rises like a ramp. A step would fold the sheet.
    const long = row.at(-1)!.at.distanceTo(row.find(({ t }) => t > 0)!.at);
    row.forEach(({ at, t }, j) => at.addScaledVector(out, Math.min(lifts[i]![j]! * smooth(0.02, 0.12, t), Math.max(t, 0) * long * 1.1)));
  });
}

/** The drawing goes along the skin, also where it bends over the shoulder or rolls. */
function measured(sheet: readonly (readonly Point[])[], root: number): void {
  for (const row of sheet) {
    const [start, long] = [row[root]!, row.at(-1)!.at.distanceTo(row[root]!.at)];
    let far = 0;
    const lengths = row.map(({ at }, j) => (far += j === 0 ? 0 : at.distanceTo(row[j - 1]!.at)));
    // Not much further than the straight way, so a vein stays one line from row to row.
    row.forEach((own, j) => { own.flat = [start.flat[0] + Math.min(lengths[j]! - lengths[root]!, Math.max(own.t, 0) * long * 1.5), own.flat[1]]; });
  }
}

interface Laid {
  left: number;
  front: V3;
  metres: number;
  tint: EarLook["tint"];
  hold: (away: number) => Hold;
}
interface Point {
  at: V3;
  thick: number;
  /** 0 at the lobe and 1 at the top. */
  a: number;
  /** 0 at the root and 1 at the free edge. */
  t: number;
  /** Where it is in the drawing, in metres from the middle of the root. */
  flat: readonly [number, number];
}
/** Both faces of a sheet, and a round rim between them. */
function addSheet(skin: Skin, sheet: readonly (readonly Point[])[], { left, front, metres, tint, hold }: Laid): void {
  const last = sheet[0]!.length - 1;
  const at = (i: number, j: number) => sheet[clamp(i, 0, sheet.length - 1)]![clamp(j, 0, last)]!;
  // In a tight roll both faces would go through each other.
  const room = (i: number, j: number) => Math.min(...[[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].filter(([a, b]) => a! >= 0 && a! < sheet.length && b! >= 0 && b! <= last).map(([a, b]) => at(a!, b!).at.distanceTo(at(i, j).at)));
  const corner = (i: number, j: number): readonly [front: Corner, rim: Corner, back: Corner] => {
    const { at: own, a, t, flat: [x, y] } = at(i, j);
    const thick = Math.min(at(i, j).thick, room(i, j) * 0.3);
    const [u, v] = [at(i, j + 1).at.clone().sub(at(i, j - 1).at), at(i + 1, j).at.clone().sub(at(i - 1, j).at)];
    const normal = u.clone().cross(v).multiplyScalar(left).normalize();
    if (normal.lengthSq() < 0.5) normal.copy(front);
    // Away from the ear, in its own plane.
    const beyond = j === last ? u.normalize() : i === 0 ? v.clone().negate().normalize() : v.normalize();
    const uv = [x + metres * 0.06, y + metres * 0.5] as const;
    const bones = hold(clamp(t));
    const face = (way: number): Corner => ({ at: own.clone().addScaledVector(normal, way * thick), out: normal.clone().multiplyScalar(way), uv, tint: tint({ at: own, normal: normal.clone().multiplyScalar(way), edge: t, high: a, isFront: way > 0 }), hold: bones });
    return [face(1), { at: own.clone().addScaledVector(beyond, thick * 0.9), out: beyond, uv: [uv[0] + thick, uv[1]], tint: tint({ at: own, normal, edge: t, high: a, isFront: true }), hold: bones }, face(-1)];
  };
  const all = sheet.map((row, i) => row.map((_, j) => corner(i, j)));
  const face = (a: Corner, b: Corner, c: Corner) => {
    const three = left > 0 ? [a, b, c] as const : [a, c, b] as const;
    skin.triangle([three[0].at, three[1].at, three[2].at], three.map(({ uv }) => uv), { normals: three.map(({ out }) => out), tints: three.map((own) => own.tint), holds: three.map((own) => own.hold) });
  };
  const quad = (a: Corner, b: Corner, c: Corner, d: Corner) => { face(a, b, c); face(a, c, d); };
  for (let i = 0; i + 1 < all.length; i++) {
    for (let j = 0; j < last; j++) {
      const [a, b, c, d] = [all[i]![j]!, all[i]![j + 1]!, all[i + 1]![j + 1]!, all[i + 1]![j]!];
      quad(a[0], b[0], c[0], d[0]);
      quad(a[2], d[2], c[2], b[2]);
    }
    const [a, b] = [all[i]![last]!, all[i + 1]![last]!];
    quad(a[0], a[1], b[1], b[0]);
    quad(a[1], a[2], b[2], b[1]);
    // The root is closed too, wherever the head ends.
    const inner = (row: number, k: 0 | 2): Corner => ({ ...all[row]![0]![k], out: at(row, 0).at.clone().sub(at(row, 1).at).normalize() });
    quad(inner(i, 2), inner(i, 0), inner(i + 1, 0), inner(i + 1, 2));
  }
  // The ends at the lobe and at the top.
  for (const [i, isLow] of [[0, true], [all.length - 1, false]] as const) for (let j = 0; j < last; j++) {
    const [a, b] = isLow ? [all[i]![j]!, all[i]![j + 1]!] : [all[i]![j + 1]!, all[i]![j]!];
    quad(a[0], a[1], b[1], b[0]);
    quad(a[1], a[2], b[2], b[1]);
  }
}

/** A second bone in the middle of each ear, so its edge comes later than its root when it fans. */
export const earMiddle = (grid: Grid, form: OpenEars, left: number): V3 => {
  const { isAsian, size, width } = form;
  const turn = turnFor(form, left);
  const far = mix(196, 95, isAsian) * size * width * 0.42;
  return grid.at(-88, 20, left * 78).addScaledVector(grid.axes[0], -Math.cos(turn) * far * grid.unit).addScaledVector(grid.axes[2], left * Math.sin(turn) * far * grid.unit);
};
