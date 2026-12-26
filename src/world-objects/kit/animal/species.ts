/**
 * What a four-legged animal is, as plain numbers. A length is a part of the height of the withers, x runs from the tail to
 * the nose and y up from the ground. A place on the body is a section number (0 is the tail end of the trunk) and a level
 * (-1 the belly line, 1 the back line). docs/animals.md says how to measure them.
 */
import type * as MATHS from "../../maths/index.ts";
import type { Bone, Clip, Hold, Plays, Pose } from "../rig.ts";
import type { Tint } from "../shape.ts";
import type { Limb, Place, Spine, V3 } from "./skin.ts";
import type { SkullForm } from "./skull.ts";
import type { Pace } from "./pace.ts";

/** Two numbers that belong together. */
export type Pair = readonly [number, number];
/** Two values: of the neck that is held up, and of the neck that hangs into the grass. */
export type Both<T> = readonly [raised: T, low: T];

export type TrunkRow = readonly [x: number, back: number, belly: number, half: number, narrowTop: number, narrowBottom: number];
/** Along the head from poll (0) to lips (1): place and height of the face line over the line from poll to lips, place and depth of the jaw under it. */
export type HeadRow = readonly [face: number, height: number, jaw: number, depth: number, half: number, narrowTop: number, narrowBottom: number];
/** A section where the neck grows out of the trunk: how far up the crest it starts, and where it ends at the breast. `thick` is how much of the neck's thickness it takes. */
export interface RootRow {
  crest: number;
  under: Both<Pair>;
  half: number;
  narrowTop: number;
  narrowBottom: number;
  thick: number;
}
/** A section of the neck: how far along the crest and along the underside, from 0 to 1. */
export type NeckRow = readonly [crest: number, under: number, half: number, narrowTop: number, narrowBottom: number, thick: number];
/** A direction that goes with the angle of the neck: so many times the angle, and so much more. The last one is for a neck in the grass. */
export type Way = readonly [times: number, more: number, low: number];

export interface NeckShape {
  /** The angle of the neck when it is lowest, level and highest. */
  angles: readonly [number, number, number];
  /** Under this angle the neck begins to hang. Without it, it never does: a wolf holds its head before it. */
  hangs?: number;
  /** From the withers to the poll, straight: held up, how much more on the way down, and in the grass. */
  reach: readonly [raised: number, more: number, low: number];
  /** Direction from the withers to the poll. */
  lean: readonly [times: number, more: number];
  /** Direction of the head: at a neck angle of -1.1, at one of 1, and in the grass. */
  face: readonly [number, number, number];
  /** Where the throat meets the head: along it, and how far under it. */
  throat: Both<Pair>;
  /** What hangs under the chin, like a long beard: so much higher the head stays over the grass. */
  clear?: number;
  /** Directions of both lines of the neck where they start and end. `arch` is the neck thickness at which the crest is straight: a thicker one is round. */
  crest: { from: Way; to: Way; arch: Both<number> };
  under: { from: Way; to: Way };
  /** The last one is the breast. */
  root: readonly RootRow[];
  /** The last one is the poll. */
  rows: readonly NeckRow[];
}

/** Muscle, bone or hollow of the trunk, neck or head. `by` says what makes it stronger. */
export type BumpRow = readonly [key: number, level: number, along: number, across: number, push: number, by: "all" | "muscle" | "bone" | "head" | "headBone"];

/** Bone (0 upper leg, 1 from knee or hock to fetlock, 2 from there to the foot), place along it, reach to the front and to the back, half width. */
export type LegRow = readonly [bone: number, t: number, front: number, back: number, half: number];
/** Height over the coronet, reach to the toe, reach to the heel, half width. */
export type FootRow = readonly [y: number, toe: number, heel: number, half: number];

export interface FootShape {
  /** The heel stands on the ground already, so the bone over the foot keeps its way when the animal sits down. */
  heeled?: boolean;
  /** `cloven`: two claws side by side, and two small ones behind the fetlock. `paw`: toes in the colour of the coat, added to the coat. `round`: the sole of a pillar with nails, part of the coat. */
  kind: "hoof" | "cloven" | "paw" | "round";
  /** Its colour against that of the horn surface, when horns have the same one. Claws only. */
  tint?: Tint;
  /** Half the thickness of the small claws behind the fetlock. */
  small?: number;
  /** From the coronet down to the ground. */
  rows: readonly FootRow[];
  /** The bone over the foot, between fetlock and coronet: its length and its angle from vertical. */
  pastern: number;
  angle: number;
  /** Height of the fetlock when the animal stands. */
  fetlock: number;
  /** From the coronet to the point of the toe on the ground. */
  toe: Pair;
}

export interface LegShape {
  /** Where the leg leaves the trunk. */
  root: Pair;
  /** Knee of the front leg or hock of the hind leg: x from the root, and its height. */
  joint: Pair;
  /** x of the fetlock from the root. */
  fetlock: number;
  /** Shoulder blade and thigh turn around this place inside the trunk. */
  pivot: Pair;
  /** How far the skin of the trunk goes along with it: at the pivot and at the root. */
  carries: Pair;
  /** The opening in the trunk, in section numbers. */
  opening: Pair;
  /** How much further from the middle it stands than `stance` says. */
  aside: number;
  /** How much further out than its root the knee or hock is, and the foot: the legs of a crocodile. */
  spread?: Pair;
  rows: readonly LegRow[];
  /** Rows that a leg with few faces leaves out. */
  coarse: readonly number[];
  foot: FootShape;
}

/** A place on the trunk: section number and level. On a leg: section number, and how far to the front (1) or the back (-1). */
export type Spot = readonly ["trunk" | "leg", number, number];
export interface Muscle {
  /** The front or the hind leg that it goes with. */
  isFront: boolean;
  from: Spot;
  to: Spot;
  /** Half its width and how much it stands out. A furrow has less than nothing. */
  wide: number;
  push: number;
}

/** An ear is a rolled leaf. It grows at a place along the head, turned to the side from the crest. */
export interface EarShape {
  at: number;
  turn: number;
  /** Its direction: towards the nose (or away from it, below 0) and to the side. */
  lean: number;
  aside: number;
  /** How far the opening looks to the side. */
  open: number;
  /** Along it, and half its width in metres of an animal of one metre. */
  rows: readonly Pair[];
  /** For large ears that are seen from close by: this many times as many faces, along it and around it. */
  fine?: number;
}
export interface EyeShape {
  at: number;
  turn: number;
  /** Half its length and height. */
  long: number;
  high: number;
  /** How far its long axis is turned from the line of the head, up at the nose. */
  roll?: number;
  /** For a head whose sections stand aslant to its line, as in a pig: keeps the eye from being sheared. */
  square?: boolean;
  /** The same of the pupil, in parts of the eye. */
  pupil: Pair;
}

/**
 * What one sees of a predator's head from the front, one row for each row of `head`. Pairs of half width and level on the section: the
 * widest place of the side, the edge to the bridge or the forehead, the edge of the upper lip, the lower jaw under it (its level is not used) and the chin.
 */
export type SkullRow = readonly [side: number, sideAt: number, edge: number, edgeAt: number, lip: number, lipAt: number, jaw: number, jawAt: number, chin: number];
export interface SocketShape {
  /** From the poll: along the line to the nose, over it, and to the side. */
  x: number;
  y: number;
  z: number;
  /** How far it looks to the side from straight ahead, how far up from the line of the head, and how much higher its outer corner is. */
  turn: number;
  up: number;
  roll: number;
  /** Half the width and height of the opening between the lids. */
  half: number;
  high: number;
  /** How far the bone over it and the one under it stand out. */
  brow: number;
  cheek: number;
}
export interface SkullShape {
  rows: readonly SkullRow[];
  eye: SocketShape;
  /** The row of `head` where the corner of the mouth is. */
  corner: number;
}

export interface Species {
  trunk: readonly TrunkRow[];
  /** Section numbers where the belly begins, is full, still is full and ends. */
  belly: readonly [number, number, number, number];
  /** Sections before this one get wide with the muscles of the hips. */
  hips: number;
  /** Height of the elbow. Below it lengths go with the legs, above it with the depth of the chest. */
  elbow: number;
  /** Sections with finer rows where ribs show, the section of the first rib, the distance to the next, and how many. */
  ribs: { from: number; to: number; first: number; gap: number; count: number };
  neck: NeckShape;
  head: readonly HeadRow[];
  headLength: number;
  /** How many times shorter the drawing of the hair is on the snout than on the body, 2.6 for a dog. Without it all hair is as long. */
  snoutHair?: number;
  /** For dog, cat, wolf, fox, bear and lion. Without it the head is made of ovals, as for horse and cow. */
  skull?: SkullShape;
  bumps: readonly BumpRow[];
  muscles: readonly Muscle[];
  /** Section numbers where the back turns. There may be any number of bones in the neck. */
  bones: { pelvis: number; back: number; chest: number; neck: readonly number[]; head: number };
  /** The section where it starts, and the joints from its root (0) to its tip (1): any number of them. */
  tail: { dock: number; joints: readonly number[]; /** Half its thickness with the hair, for a tail that lies on the ground. */ thick?: number };
  /** Half the distance between two feet. */
  stance: number;
  front: LegShape;
  hind: LegShape;
  ear: EarShape;
  eye: EyeShape;
  /** The line between the lips: its level, and places along the head from its corner to the front. */
  mouth: { level: number; line: readonly number[]; /** How much higher its level is at the front than at the corner. */ rise?: number };
  /** By the name that the user sees. */
  moves: Readonly<Record<string, Move>>;
}

/** The settings of one animal. 1 is the species as it was measured, and `height` is in metres. */
export interface Build {
  height: number;
  bodyLength: number;
  chest: number;
  belly: number;
  muscle: number;
  neckLength: number;
  neckThickness: number;
  neckRaise: number;
  headSize: number;
  headTurn: number;
  legLength: number;
  legThickness: number;
  footSize: number;
  raiseLeg: number;
  walk: number;
  age: number;
}
export interface Animal {
  species: Species;
  build: Build;
  /** Metres for one height of the withers, before the legs and the chest change it. */
  scale: number;
  spine: Spine;
  /** The head of a predator, when it has one. */
  skull: SkullForm | null;
  /** How far the trunk sinks when the legs step out. */
  drop: number;
  /** How much the skin at the root of the neck is bent, 0 to 1. */
  bent: number;
  /** Section numbers of places that other parts need. */
  keys: { withers: number; chest: number; poll: number; nose: number };
  /** A place on the head: how far along it, from poll (0) to nose (1), as a section number. */
  headKey: (along: number) => number;
  /** The movements that somebody asked for. Without it the animal has all of its species. */
  plays?: Plays;
}

export interface Leg extends Limb {
  shape: LegShape;
  isFront: boolean;
  /** Middle of the coronet, where the foot starts, and how far the foot is tipped back. */
  coronet: V3;
  tip: number;
  /** Root, knee or hock, and fetlock, with the direction of the bone under each. */
  joints: readonly [V3, V3, V3];
  turns: readonly [number, number, number];
  /** In parts of the height: the two long bones, and where the toe stands when the animal stands square. */
  lengths: readonly [number, number];
  neutral: V3;
}

export interface Bones {
  list: Bone[];
  /** The bones of the neck and the head, with their section numbers. */
  neck: readonly { name: string; key: number }[];
  tails: readonly string[];
  pivots: V3[];
  /** For a corner of the coat: a dense list with the weight of every bone. */
  coat(place: Place): Float32Array;
  /** For what lies on the body. */
  onBody(point: Readonly<V3>): Hold;
  /** For what grows from one place of the back line. */
  atKey(key: number): Hold;
  tail(point: Readonly<V3>): Hold;
  foot(leg: number): Hold;
  head: Hold;
  /** What hangs from the head and swings on its own: its bones at a moment, when the head turned so far. */
  hanging?: (t: number, turn: MATHS.Quaternion) => Pose;
}

/** `pace` is only for steps. What stays in its place just takes another time. */
export type Move = (animal: Animal, legs: readonly Leg[], bones: Bones, pace?: Pace) => Clip;
