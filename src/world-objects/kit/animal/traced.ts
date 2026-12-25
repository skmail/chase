/**
 * A species straight from the outline of a side photo. All places are read in the photo, with the nose to +x, and `photo` brings
 * them to the units of a species. Heights and widths of the legs are read there too, and half widths come from a photo from the front.
 */
import { type HeadLines, rowsOf, STATIONS } from "./head-lines.ts";
import { clamp, mix } from "./skin.ts";
import type { CloseHead } from "./tables/heads.ts";
import type { FootShape, LegRow, LegShape, NeckShape, Pair, Species, TrunkRow, Way } from "./species.ts";

export interface TracedLeg {
  /** Where the leg leaves the trunk, knee or hock, and the ankle: the middle of the bone. */
  root: Pair;
  joint: Pair;
  ankle: Pair;
  /** Inside the trunk: the end of the shoulder blade, or the hip. */
  pivot: Pair;
  /** Down the leg: height, its back edge, its front edge, and half its width from the front. */
  edges: readonly (readonly [y: number, back: number, front: number, half: number])[];
  foot: FootShape;
  /** From the front: how much further out than its root the knee is, and the foot. */
  spread?: Pair;
  /** How far from its bone a broad leg takes the skin of the trunk along: at the pivot, and at the root. */
  carries?: Pair;
}
export interface Traced {
  /** The numbers may stay in the grid of the photo: the middle of the trunk, the ground, and the height of the withers over it. Half widths are always parts of that height. */
  photo: readonly [middle: number, ground: number, tall: number];
  /** Both lines of the trunk from the end at the tail: to the withers, and to the place between the front legs. */
  back: readonly Pair[];
  belly: readonly Pair[];
  /** Half the width of the trunk at even distances from the tail to the withers. */
  half: readonly number[];
  /** The upper line of the neck from the withers to the poll, and the lower one from the breast to the throat. */
  crest: readonly Pair[];
  under: readonly Pair[];
  /** Half the width of the neck at its root and behind the head. */
  neckHalf: Pair;
  /** `look` is the way in which the face looks, in radians. The lines go from poll and throat to the end of the nose. */
  head: { eye: Pair; look: number; top: readonly Pair[]; bottom: readonly Pair[]; /** Half its width at the poll, the eyes, the middle of the snout and the nose. */ half: readonly [number, number, number, number] };
  dock: number;
  stance: number;
  front: TracedLeg;
  hind: TracedLeg;
  /** It moves like this one. */
  like: Species;
}

/** A line at a place. The points go in the order of `x`. */
export function onLine(line: readonly Pair[], x: number): number {
  const next = line.findIndex(([at]) => at >= x);
  if (next === 0) return line[0]![1];
  if (next < 0) return line.at(-1)![1];
  const [a, b] = [line[next - 1]!, line[next]!];
  return mix(a[1], b[1], (x - a[0]) / Math.max(b[0] - a[0], 1e-6));
}
/** The place at a part of the length of a line. */
function along(line: readonly Pair[], part: number): Pair {
  const gone = [0];
  for (let i = 1; i < line.length; i++) gone.push(gone[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
  const at = part * gone.at(-1)!;
  return [onLine(line.map(([x], i) => [gone[i]!, x]), at), onLine(line.map(([, y], i) => [gone[i]!, y]), at)];
}
const wayOf = (a: Pair, b: Pair) => Math.atan2(b[1] - a[1], b[0] - a[0]);
/** Where the ten sections of a trunk are: close together at its end. */
const SECTIONS = [0, 0.018, 0.06, 0.143, 0.265, 0.4, 0.575, 0.74, 0.88, 1] as const;

function legOf(leg: TracedLeg, isFront: boolean): LegShape {
  const { root, joint, ankle, pivot, edges, foot, spread = [0, 0], carries = isFront ? [0.1, 0.16] : [0.12, 0.2] } = leg;
  const sorted = edges.toSorted((a, b) => a[0] - b[0]);
  const edge = (pick: 1 | 2 | 3, y: number) => onLine(sorted.map((row) => [row[0], row[pick]]), y);
  const row = (bone: 0 | 1, t: number): LegRow => {
    const [a, b] = bone === 0 ? [root, joint] : [joint, ankle];
    const [x, y] = [mix(a[0], b[0], t), mix(a[1], b[1], t)];
    // The edges are level in the photo, and the sections stand across the bone.
    const lean = Math.cos(Math.atan2(b[0] - a[0], a[1] - b[1]));
    return [bone, t, Math.max(edge(2, y) - x, 0.008) * lean, Math.max(x - edge(1, y), 0.008) * lean, edge(3, y)];
  };
  return {
    root, pivot, joint: [joint[0] - root[0], joint[1]], fetlock: ankle[0] - root[0], carries, opening: isFront ? [8, 10] : [2, 5], aside: 0, spread, coarse: [1, 3, 9],
    rows: [...[0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 0.97].map((t) => row(0, t)), ...[0.1, 0.25, 0.42, 0.6, 0.78, 0.94].map((t) => row(1, t)), ...foot.rows.slice(0, 1).flatMap(([, toe, heel, half]) => [0.45, 0.9, 1.1].map((t): LegRow => [2, t, toe * 0.93, heel * 0.93, half * 0.93]))],
    foot,
  };
}

function linesOf({ eye, look, top, bottom, half }: Traced["head"], poll: Pair): HeadLines {
  const [c, s] = [Math.cos(look), Math.sin(look)];
  const turn = ([x, y]: Pair): Pair => [((x - eye[0]) * c + (y - eye[1]) * s) * 75, (-(x - eye[0]) * s + (y - eye[1]) * c) * 75];
  const [face, jaw] = [top, bottom].map((line) => line.map(turn).toSorted(([a], [b]) => a - b)) as [Pair[], Pair[]];
  const [back, rise] = turn(poll);
  const nose = Math.max(face.at(-1)![0], jaw.at(-1)![0]);
  const at = STATIONS.map((station) => (station < 0 ? -station * back : station * nose));
  const wide: readonly Pair[] = [[back, half[0] * 75], [0, half[1] * 75], [nose * 0.5, half[2] * 75], [nose, half[3] * 75]];
  return { back: -back, rise, nose, top: at.map((x, i) => (i === 0 ? rise : onLine(face, x))), bottom: at.map((x) => onLine(jaw, x)), half: at.map((x) => onLine(wide, x)) };
}

/** From the grid of the photo to parts of the height of the withers. */
function inUnits({ photo: [middle, ground, tall], head, front, hind, back, belly, crest, under, ...rest }: Traced): Traced {
  const to = ([x, y]: Pair): Pair => [(x - middle) / tall, (y - ground) / tall];
  const leg = ({ root, joint, ankle, pivot, edges, ...own }: TracedLeg): TracedLeg => ({ ...own, root: to(root), joint: to(joint), ankle: to(ankle), pivot: to(pivot), edges: edges.map(([y, a, b, half]) => [(y - ground) / tall, (a - middle) / tall, (b - middle) / tall, half]) });
  return { ...rest, photo: [0, 0, 1], back: back.map(to), belly: belly.map(to), crest: crest.map(to), under: under.map(to), head: { ...head, eye: to(head.eye), top: head.top.map(to), bottom: head.bottom.map(to) }, front: leg(front), hind: leg(hind) };
}

/** A head from its own photos, in the size that it has on the photo of the body. */
function closeLines({ eye, look, top, bottom, wide }: CloseHead, long: number): HeadLines {
  const [poll, end] = [top[0]!, top.at(-1)!];
  const own = Math.hypot(end[0] - poll[0], end[1] - poll[1]);
  const to = ([x, y]: Pair): Pair => [((x - eye[0]) / own) * long, ((eye[1] - y) / own) * long];
  const lines = linesOf({ eye: [0, 0], look, top: top.map(to), bottom: bottom.map(to), half: [0, 0, 0, 0] }, to(poll));
  return { ...lines, half: STATIONS.map((station) => onLine(wide, station) * long * 75) };
}

export function traced(photo: Traced, close?: CloseHead): { species: Species; lines: HeadLines } {
  const own = inUnits(photo);
  const { back, belly, half, crest, under, neckHalf, like, front, hind } = own;
  const [tail, withers, poll] = [back[0]![0], back.at(-1)!, crest.at(-1)!];
  const xOf = (u: number) => mix(tail, withers[0], u);
  const trunk = SECTIONS.map((u): TrunkRow => {
    const x = xOf(u);
    const wide = onLine(half.map((value, i) => [i / (half.length - 1), value]), u);
    return [x, onLine(back, x), onLine(belly, x), wide * Math.min(0.42 + 7.5 * u, 1), 0.2, 0.18];
  });
  const nose = own.head.top.at(-1)!;
  const lines = close ? closeLines(close, Math.hypot(nose[0] - poll[0], nose[1] - poll[1])) : linesOf(own.head, poll);
  const lean = wayOf(withers, poll);
  const reach = Math.hypot(poll[0] - withers[0], poll[1] - withers[1]);
  const goes = (line: readonly Pair[], part: number, times: number, low: number): Way => {
    const way = part === 0 ? wayOf(line[0]!, along(line, 0.3)) : wayOf(along(line, 0.7), line.at(-1)!);
    return [times, way - times * lean, low];
  };
  // How far the upper line of the neck hangs under the straight one, more than its two directions make it hang: the neck of a camel.
  const [over, middle] = [lean + Math.PI / 2, along(crest, 0.5)];
  const off = (way: number) => Math.cos(way - over);
  const sag = (middle[0] - (withers[0] + poll[0]) / 2) * Math.cos(over) + (middle[1] - (withers[1] + poll[1]) / 2) * Math.sin(over);
  const bent = 0.375 * 0.35 * reach * (off(wayOf(crest[0]!, along(crest, 0.3))) - off(wayOf(along(crest, 0.7), poll)));
  const arch = clamp(1 - (sag - bent) / 0.13, 0.5, 2.6);
  const breast = (t: number) => along(under, t);
  const wide = (t: number) => mix(neckHalf[0], neckHalf[1], clamp(t));
  const at = (angle: number, times: number) => own.head.look + (angle - lean) * times;
  const neck: NeckShape = {
    angles: [Math.min(lean - 0.75, -0.55), lean, Math.min(lean + 0.45, 1.35)], hangs: lean - 0.35, reach: [reach, 0, reach], lean: [1, 0],
    face: [at(-1.1, 0.4), at(1, 0.4), -1.3], throat: [[0.5, 0.2], [0.5, 0.2]],
    crest: { from: goes(crest, 0, 0.8, -0.3), to: goes(crest, 1, 0.6, -1), arch: [arch, 1] }, under: { from: goes(under, 0, 0.3, -0.1), to: goes(under, 1, 0.5, -0.6) },
    root: [0, 0.08, 0.17].map((t, i) => ({ crest: [0.08, 0.18, 0.3][i]!, under: [breast(t), breast(t)] as const, half: wide(i * 0.12), narrowTop: 0.28, narrowBottom: 0.28, thick: i === 2 ? 0.5 : 0 })),
    rows: [0.41, 0.55, 0.7, 0.86, 1].map((t, i) => [t, [0.2, 0.42, 0.63, 0.83, 1][i]!, wide(0.3 + t * 0.7), 0.24, 0.26, i === 4 ? 0.5 : 1] as const),
  };
  return {
    lines,
    species: { ...like, trunk, neck, ...rowsOf(lines), belly: [3, 5.2, 7, 9], hips: 5, elbow: front.root[1], stance: own.stance, bumps: [], muscles: [], tail: { ...like.tail, dock: own.dock }, front: legOf(front, true), hind: legOf(hind, false) },
  };
}
