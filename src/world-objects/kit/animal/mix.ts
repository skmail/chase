/** The space between the measured animals. Every table is brought to the same rows, then all numbers are mixed. Feet are whole: they come from one animal. */
import { CANINE } from "../creature/canine-body.ts";
import { EQUINE } from "./equine.ts";
import { type HeadLines, linesOf, rowsOf } from "./head-lines.ts";
import { clamp, mix } from "./skin.ts";
import type { FootShape, LegRow, LegShape, NeckRow, NeckShape, Pair, Species } from "./species.ts";
import { CAT } from "./tables/cat.ts";
import { COW } from "./tables/cow.ts";
import { deerOf } from "./tables/deer.ts";
import { goatOf } from "./tables/goat.ts";
import { PIG } from "./tables/pig.ts";
import { BEAR, CAMEL, ELEPHANT, GIRAFFE, RHINO } from "./tables/giants.ts";
import { CROCODILE, GORILLA, HARE, KANGAROO, LION, TORTOISE } from "./tables/plans.ts";
import { CALM, CLOSE, type CloseHead, type FaceTraits, TRAITS } from "./tables/heads.ts";
import { SHEEP } from "./tables/sheep.ts";
import { type Traced, traced } from "./traced.ts";

const WHITE = [1, 1, 1] as const;
const GOAT = goatOf({ noseBow: 0, faceLength: 1, width: 1, earHang: 0, beard: 0 }, WHITE);
interface Known {
  species: Species;
  /** The outline of its head, looking ahead. */
  lines: HeadLines;
  /** How far the line from poll to lips is turned from the way in which it looks. */
  pitch: number;
  hunts?: boolean;
}
const table = (species: Species, pitch: number, eye: Pair, hunts = false): Known => ({ species, pitch, hunts, lines: linesOf(species, { pitch, eye }) });
const photo = (own: Traced, hunts = false, close?: CloseHead): Known => ({ ...traced(own, close), pitch: 0, hunts });
/** The measured animals that a mix takes from: the pitch of the head in its table, and the place of its eye. */
const TABLES = {
  horse: table(EQUINE, 0.52, [0.33, 0.062]),
  cow: table(COW, 0.5, [0.33, 0.066]),
  deer: table(deerOf({ stag: 0.45, hoofTint: WHITE }), 0.42, [0.36, 0.062]),
  goat: table(GOAT, 0.42, [0.31, 0.055]),
  sheep: table(SHEEP, 0.45, [0.32, 0.06]),
  pig: table(PIG, 0.42, [0.3, 0.06]),
  wolf: table(CANINE, 0, [10.4 / 22, 0.052], true),
  cat: table(CAT, 0, [(5.4 * 0.04) / CAT.headLength, 0.09], true),
  elephant: photo(ELEPHANT),
  rhino: photo(RHINO, false, CLOSE.rhino),
  bear: photo(BEAR, true, CLOSE.bear),
  giraffe: photo(GIRAFFE, false, CLOSE.giraffe),
  camel: photo(CAMEL, false, CLOSE.camel),
  crocodile: photo(CROCODILE, true, CLOSE.crocodile),
  kangaroo: photo(KANGAROO),
  tortoise: photo(TORTOISE, false, CLOSE.tortoise),
  lion: photo(LION, true, CLOSE.lion),
  hare: photo(HARE, false, CLOSE.hare),
  gorilla: photo(GORILLA, false, CLOSE.gorilla),
} satisfies Record<string, Known>;
export type Kin = keyof typeof TABLES;
export const KIN = Object.keys(TABLES) as Kin[];

/** One animal of a mix, and how much of it. */
export type Part = readonly [kin: Kin, share: number];
export interface Mixed {
  species: Species;
  lines: HeadLines;
  /** How much of it is a hunter with paws, 0 to 1. */
  hunter: number;
  traits: FaceTraits;
}

type Tree = number | string | boolean | undefined | null | ((...args: never[]) => unknown) | readonly Tree[] | { readonly [key: string]: Tree };
/** Mixes all numbers of trees with the same form. What is not a number comes from the first one. */
function blended(trees: readonly Tree[], shares: readonly number[]): Tree {
  const [first] = trees;
  if (typeof first === "number") return trees.reduce<number>((sum, own, i) => sum + (typeof own === "number" ? own : first) * shares[i]!, 0);
  if (Array.isArray(first)) return first.map((_, i) => blended(trees.map((own) => (own as readonly Tree[])[i]), shares));
  if (first === null || typeof first !== "object") return first;
  return Object.fromEntries(Object.keys(first).map((key) => [key, blended(trees.map((own) => (own as { [key: string]: Tree })[key]), shares)]));
}
const blend = <T>(all: readonly T[], shares: readonly number[]): T => blended(all as readonly Tree[], shares) as T;

/** Values of rows at a place between them. The first `keys` numbers of a row say where it is. */
function rowAt<T extends readonly number[]>(rows: readonly T[], place: (row: T) => number, at: number): T {
  const next = rows.findIndex((row) => place(row) >= at);
  if (next === 0) return rows[0]!;
  if (next < 0) return rows.at(-1)!;
  const [a, b] = [rows[next - 1]!, rows[next]!];
  const t = (at - place(a)) / (place(b) - place(a));
  return a.map((value, i) => mix(value, b[i]!, t)) as unknown as T;
}
const NECK = [0.41, 0.55, 0.7, 0.86, 1] as const;
const UPPER = [0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 0.97, 1.1, 1.25, 1.42, 1.6, 1.78, 1.94] as const;

/** The directions of the face go with the way in which the head looks, and no more with the line from poll to lips. */
function neckOf({ neck }: Species, pitch: number): Omit<NeckShape, "throat"> {
  const { angles, reach, lean, crest, under, root, face, rows, hangs = 0.05, clear = 0 } = neck;
  return { angles, reach, lean, crest, under, root, hangs, clear, face: [face[0] + pitch, face[1] + pitch, face[2] + pitch * 0.6], rows: NECK.map((at) => rowAt<NeckRow>(rows, ([crest]) => crest, at)) };
}

/** Everything above the fetlock. */
const upperOf = ({ root, joint, fetlock, pivot, carries, opening, aside, spread = [0, 0], rows }: LegShape) => ({
  root, joint, fetlock, pivot, carries, opening, aside, spread,
  rows: UPPER.map((at) => {
    const [, , ...sizes] = rowAt<LegRow>(rows, ([bone, t]) => bone + t, at);
    return at < 1 ? ([0, at, ...sizes] as const) : ([1, at - 1, ...sizes] as const);
  }),
});
type Upper = ReturnType<typeof upperOf>;

/** A leg on the foot of one animal: the last bone is as thick as the leg over it. */
function onFoot(upper: Upper, donor: LegShape): LegShape {
  const end = donor.rows.filter(([bone]) => bone === 2);
  const own = upper.rows.at(-1)!;
  const like = rowAt<LegRow>(donor.rows, ([bone, t]) => bone + t, 1.94);
  // A pillar goes down as wide as its leg is, whatever foot the donor stands on. Hooves and paws change a little less than the leg.
  const wider = donor.foot.kind === "round" ? clamp((own[4] / end[0]![4]) * 0.98, 0.4, 2.6) : clamp(mix(1, own[4] / like[4], 0.85), 0.8, 2.1);
  const foot: FootShape = { ...donor.foot, rows: donor.foot.rows.map(([y, toe, heel, half]) => [y, toe * wider, heel * wider, half * wider]), toe: [donor.foot.toe[0] * wider, donor.foot.toe[1]] };
  return { ...upper, coarse: [1, 3, 9, 12], rows: [...upper.rows, ...end.map(([bone, t, front, back, half]): LegRow => [bone, t, front * wider, back * wider, half * wider])], foot };
}

/** Whose feet it has. */
export type Feet = "hoof" | "cloven" | "paw" | "round";
const DONORS: Record<Feet, readonly Kin[]> = { hoof: ["horse", "giraffe", "camel"], cloven: ["deer", "goat", "sheep", "cow", "pig"], paw: ["wolf", "cat", "bear", "crocodile", "kangaroo", "lion", "hare", "gorilla"], round: ["elephant", "rhino", "tortoise"] };
const THROAT = -0.3;
/** A step needs four feet on the ground and a heel over it. Hands that hang and long flat feet cannot walk: they need a hop of their own. */
export const canStride = ({ front, hind }: Pick<Species, "front" | "hind">): boolean => front.foot.fetlock < 0.25 && hind.foot.pastern < 0.25;
/** What an animal can do whose hands do not reach the ground. */
export const standing = (moves: Species["moves"]): Species["moves"] => Object.fromEntries(Object.entries(moves).filter(([name]) => name.startsWith("Look")));

/** Hands that hang or stand on their knuckles, and long feet that lie flat: such legs come whole from the animal that the mix takes most of, and never from a smaller part. */
const OWN_LEGS: Partial<Record<Kin, { hands: boolean }>> = { kangaroo: { hands: true }, gorilla: { hands: true }, hare: { hands: false } };

export function mixOf(parts: readonly Part[], feet?: Feet): Mixed {
  const own = parts.filter(([, share]) => share > 0.001).toSorted((a, b) => b[1] - a[1]);
  const sum = own.reduce((all, [, share]) => all + share, 0);
  const shares = own.map(([, share]) => share / sum);
  const known = own.map(([kin]): Known => TABLES[kin]);
  const all = known.map(({ species }) => species);
  const lines = blend(known.map(({ lines }) => lines), shares);
  const most = all[0]!;
  // Of several animals with such feet the largest part gives them.
  const kind = feet ?? most.front.foot.kind;
  const donor = TABLES[own.find(([kin]) => DONORS[kind].includes(kin))?.[0] ?? DONORS[kind][0]!].species;
  const { trunk, belly, ribs, elbow, stance, hips } = blend(all.map(({ trunk, belly, ribs, elbow, stance, hips }) => ({ trunk, belly, ribs, elbow, stance, hips })), shares);
  const throat = Math.max(lines.back * (1 + THROAT), 0.1);
  const under = (lines.rise - lines.bottom[2]!) / 75;
  const along = throat / (lines.back + lines.nose);
  const [first] = own[0]!;
  const leg = (which: "front" | "hind"): LegShape => {
    const isOwn = (kin: Kin) => OWN_LEGS[kin] !== undefined && (which === "hind" || OWN_LEGS[kin].hands);
    if (isOwn(first)) return onFoot(upperOf(most[which]), most[which]);
    const some = own.filter(([kin]) => !isOwn(kin));
    const all = some.reduce((total, [, share]) => total + share, 0);
    const like = isOwn(some.find(([kin]) => DONORS[kind].includes(kin))?.[0] ?? "wolf") ? "wolf" : (some.find(([kin]) => DONORS[kind].includes(kin))?.[0] ?? DONORS[kind][0]!);
    return onFoot(blend(some.map(([kin]) => upperOf(TABLES[kin].species[which])), some.map(([, share]) => share / all)), TABLES[like].species[which]);
  };
  const neck = blend(known.map(({ species, pitch }) => neckOf(species, pitch)), shares);
  const joints = blend(all.map(({ tail }) => ({ dock: tail.dock })), shares);
  const species: Species = {
    trunk, belly, elbow, stance, hips,
    ribs: { ...ribs, from: 5, to: 8, count: 7 },
    neck: { ...neck, throat: [[along, under], [along * 0.9, under * 0.9]] },
    ...rowsOf(lines),
    // In clay the muscles are masses of their own.
    bumps: [], muscles: [],
    bones: { pelvis: 3, back: 6.3, chest: 9.1, neck: [10.6, 11.5, 12.4, 13.3, 14.3, 15.3, 16.3], head: 17.6 },
    tail: { dock: joints.dock, joints: [0, 0.17, 0.34, 0.51, 0.68, 0.84] },
    front: leg("front"),
    hind: leg("hind"),
    ear: most.ear, eye: most.eye, mouth: most.mouth, moves: OWN_LEGS[first] ? standing(donor.moves) : donor.moves,
  };
  const traits = blend(own.map(([kin]) => ({ ...CALM, ...TRAITS[kin] })), shares);
  return { species, lines, traits, hunter: known.reduce((part, { hunts }, i) => part + (hunts ? shares[i]! : 0), 0) };
}
