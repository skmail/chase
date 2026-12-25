/** The numbers of a bird, and the form that comes from them. The ground is y = 0, the back is y = 1, x = 0 is the middle of the trunk, the bill looks to +x. */
import * as MATHS from "../../maths/index.ts";
import { type Bump, clamp, type LimbSection, mix, type Section, smooth, Spine, type V3, vec } from "../animal/skin.ts";
import type { Clip } from "../rig.ts";

export type XY = readonly [x: number, y: number];
/** A cross section: the back line, the belly line and half the width. */
export type BodyRow = readonly [top: XY, bottom: XY, half: number];

export interface BirdSpecies {
  /** From the tail base over the shoulder and the neck to the root of the bill, 18 rows. The back line and the belly line are traced from a photo. */
  rows: readonly BodyRow[];
  /** Section numbers: where the neck begins, its bones, the bone of the head, and the eye. */
  neck: { root: number; joints: readonly [number, number, number]; head: number; /** How far the head turns back when the neck is raised over the photo, in parts of the bend. 1.48 keeps the bill level, and without it a raised head looks up. */ level?: number };
  /** The openings of the legs, whole section numbers. */
  legs: { from: number; to: number; aside: number; hip: XY; knee: XY; hock: XY; ankle: XY; thick: readonly [thigh: number, shank: number] };
  toes: { length: number; thick: number; claw: number; /** Skin between the toes in front. */ webbed?: boolean };
  wing: WingShape;
  tail: { at: XY; /** The angle over the ground of the upper feathers. */ angle: number; length: number; width: number; /** The length of the coverts over its root, against those of a hen. */ coverts?: number; /** Half the width of its root, 0.03 on a hen. */ wide?: number; /** How much shorter the outer feathers are, 0.27 on a hen. A wedge has more. */ graded?: number };
  head: HeadShape;
}
export interface WingShape {
  shoulder: XY;
  elbow: XY;
  wrist: XY;
  /** The end of the hand, folded. */
  hand: XY;
  /** Where the longest flight feather ends when the wing is folded. */
  tip: XY;
  /** Where the innermost one ends. Without it that is straight behind the elbow. */
  inner?: XY;
  /** Lengths of the inner and the outer flight feathers. */
  flight: readonly [inner: number, outer: number];
  width: number;
  /** A bird that flies: its wings have feathers on the upper arm too, fingers, and ends that bend. See `flight.ts`. */
  flies?: FlightShape;
}
export interface FlightShape {
  /** How far the trunk stands up in the table, in radians: the open wings are level when it is level. */
  pitch: number;
  primaries: number;
  secondaries: number;
  /** The part of the outer primaries that stands apart like a finger, 0 for a pointed wing. */
  fingers: number;
  /** How far the knees go up into the body in the air, 1 for an eagle with its long thighs. */
  tucks?: number;
}
export interface HeadShape {
  /** The skin over the root of the bill: which part of its length. */
  cere?: number;
  /** The bone over the eye, 0 for none. */
  brow?: number;
  /** The line of that bone from the root of the bill to behind the eye. */
  ridge?: readonly XY[];
  /** The line between the lips, from the horn to the corner of the mouth. */
  gape?: readonly XY[];
  /** How far the head is flat on top: 0 is wide and flat, 0.32 the round head of a hen. */
  narrow?: number;
  /** Places of the skull that stand out or lie deep. */
  bumps?: readonly Bump[];
  /** Feathers up to the bill, and no bare face. */
  feathered?: boolean;
  eye: { at: XY; size: number; key: number };
  /** The upper and the lower half of the bill: ridge, edge of the mouth, half the width. */
  upper: readonly BodyRow[];
  lower: readonly BodyRow[];
  nostril: XY;
  /** The foot of the comb, and how large the head is against that of a hen of the same height. */
  comb: { back: XY; front: XY };
  size: number;
  /** The bare face: its middle and how far it goes. */
  face: { at: XY; reach: XY };
  wattle: XY;
  lobe: XY;
}

export interface BirdBuild {
  /** Metres from the ground to the back. */
  height: number;
  round: number;
  fluff: number;
  legLength: number;
  legThickness: number;
  neckLength: number;
  neckThickness: number;
  /** 0 is close to the ground, 0.6 is the neck in the photo, 1 is upright. */
  neckRaise: number;
  headSize: number;
  headTurn: number;
  tailAngle: number;
  /** 0 stands, 1 sits on the ground. */
  sit: number;
  /** It sits on water: it never stands up, and its legs are not seen. */
  floats?: boolean;
}
export interface BirdLeg {
  left: boolean;
  side: number;
  hip: V3;
  knee: V3;
  hock: V3;
  ankle: V3;
  sections: LimbSection[];
}
/** Where a part of the neck is, and how far it is turned forward. */
export interface NeckPlace {
  at: V3;
  turn: number;
}
export interface Bird {
  species: BirdSpecies;
  build: BirdBuild;
  scale: number;
  /** How much higher the trunk is than in the table, in metres. */
  lift: number;
  /** The same while the bird stands. */
  standing: number;
  spine: Spine;
  legs: readonly [BirdLeg, BirdLeg];
  /** The line of the neck for a bend of its own, 0 as in the photo, more is lower. */
  neckAt(key: number, bend: number): NeckPlace;
  bend: number;
  /** A place on the head from the table to its real place. */
  onHead(x: number, y: number, z?: number): V3;
  /** Any place of the trunk from the table, in metres. */
  onTrunk(x: number, y: number, z?: number): V3;
}
export type BirdMove = (bird: Bird) => Clip;

const Z = vec(0, 0, 1);
const Y = vec(0, 1, 0);
/** How much of the bend each joint of the neck and the head takes. */
const SHARES = [0.5, 0.52, 0.46, -0.62] as const;
export const bendOf = (raise: number) => (0.6 - raise) * 1.55;

/** The ankle joint of a leg that bends backwards, for a foot and a knee that are given. */
export function hockFor(knee: V3, ankle: V3, tibia: number, shank: number): V3 {
  const way = ankle.clone().sub(knee);
  const far = clamp(way.length(), Math.abs(tibia - shank) * 1.02 + 1e-5, (tibia + shank) * 0.999);
  const angle = Math.acos(clamp((tibia * tibia + far * far - shank * shank) / (2 * tibia * far), -1, 1));
  return knee.clone().addScaledVector(way.normalize().applyAxisAngle(Z, -angle), tibia);
}

/** The neck as a chain: every joint turns what follows after it, so it keeps its length. */
function chainOf({ rows, neck }: BirdSpecies, long: number) {
  const middles = rows.map(([top, bottom]) => vec((top[0] + bottom[0]) / 2, (top[1] + bottom[1]) / 2));
  const joints = [...neck.joints, neck.head];
  const turnAt = (key: number, bend: number) => joints.reduce((sum, joint, i) => sum - (i === 3 && bend < 0 && neck.level !== undefined ? -neck.level : SHARES[i]!) * bend * smooth(joint - 1.1, joint + 1.1, key), 0);
  const at = (key: number): V3 => {
    const i = clamp(Math.floor(key), 0, middles.length - 2);
    return middles[i]!.clone().lerp(middles[i + 1]!, key - i);
  };
  return (key: number, bend: number): NeckPlace => {
    const start = Math.min(key, neck.root);
    const point = at(start);
    const step = 0.25;
    for (let k = start; k < key - 1e-6; k += step) {
      const next = Math.min(k + step, key);
      point.add(at(next).sub(at(k)).multiplyScalar(k < neck.head ? long : 1).applyAxisAngle(Z, turnAt((k + next) / 2, bend)));
    }
    return { at: point, turn: turnAt(key, bend) };
  };
}

function legOf({ legs: shape }: BirdSpecies, build: BirdBuild, scale: number, rise: number, left: boolean): BirdLeg {
  const side = left ? 1 : -1;
  const z = shape.aside * mix(1, build.round, 0.7) * side;
  const place = ([x, y]: XY, up: number, out = 1) => vec(x, y + up, z * out).multiplyScalar(scale);
  const long = build.legLength - 1;
  const hang = Math.hypot(shape.hock[0] - shape.knee[0], shape.hock[1] - shape.knee[1]);
  const down = Math.hypot(shape.hock[0] - shape.ankle[0], shape.hock[1] - shape.ankle[1]);
  const [hip, knee, ankle] = [place(shape.hip, rise), place(shape.knee, rise), place(shape.ankle, 0)];
  const hock = hockFor(knee, ankle, hang * (1 + long * 0.35) * scale, down * (1 + long) * scale);
  const [thigh, shank] = shape.thick;
  const axis = hock.clone().sub(knee).normalize();
  const fore = vec(-axis.y, axis.x).multiplyScalar(-Math.sign(axis.y) || 1);
  const wide = thigh * (0.8 + build.fluff * 0.45) * scale;
  const bare = shank * build.legThickness * scale;
  const sections = ([[0.12, 1.5, 1.12], [0.35, 1.3, 1.02], [0.6, 0.94, 0.8], [0.82, 0.6, 0.52], [0.96, 0.38, 0.34]] as const).map(([t, deep, half]): LimbSection => {
    const at = knee.clone().lerp(hock, t);
    at.y = Math.max(at.y, wide * deep * 0.75);
    return { at, fore, side: vec(0, 0, 1), front: wide * deep, back: wide * deep, half: wide * half, along: t };
  });
  sections.push({ at: hock.clone().addScaledVector(axis, bare * 0.9), fore, side: vec(0, 0, 1), front: bare * 1.12, back: bare * 1.12, half: bare * 1.05, along: 1.02 });
  return { left, side, hip, knee, hock, ankle, sections };
}

export function shapeBird(species: BirdSpecies, build: BirdBuild): Bird {
  const { height: scale, round, fluff, sit } = build;
  const { rows, neck, legs } = species;
  const standing = (build.legLength - 1) * (legs.hock[1] - legs.ankle[1]) * 1.25;
  // A sitting bird lies on its belly.
  const belly = Math.min(...rows.map(([, bottom]) => bottom[1])) - fluff * 0.05;
  const rise = mix(standing, -belly + 0.035, clamp(sit));
  const bend = bendOf(build.neckRaise);
  const chain = chainOf(species, build.neckLength);
  const neckAt = (key: number, own: number): NeckPlace => {
    const { at, turn } = chain(key, own);
    return { at: at.setY(at.y + rise).multiplyScalar(scale), turn };
  };
  const head = neckAt(neck.head, bend);
  const rest = chain(neck.head, 0).at;
  const turned = new MATHS.Quaternion().setFromAxisAngle(Y, build.headTurn * 1.1).multiply(new MATHS.Quaternion().setFromAxisAngle(Z, head.turn));
  const onHead = (x: number, y: number, z = 0): V3 => vec(x, y, z).sub(rest).multiplyScalar(build.headSize * scale).applyQuaternion(turned).add(head.at);
  const sections = rows.map(([top, bottom, half], key): Section => {
    const isNeck = key > neck.root;
    const middle = vec((top[0] + bottom[0]) / 2, (top[1] + bottom[1]) / 2);
    const { at, turn } = neckAt(key, bend);
    const onto = smooth(neck.root, neck.root + 2, key);
    const thick = mix(round, build.neckThickness, onto);
    const share = smooth(neck.head - 1.2, neck.head + 0.4, key);
    const spin = new MATHS.Quaternion().setFromAxisAngle(Y, build.headTurn * 1.1 * smooth(neck.joints[1], neck.head, key)).multiply(new MATHS.Quaternion().setFromAxisAngle(Z, turn));
    const place = ([x, y]: XY, isTop: boolean) => {
      const own = vec(x, y).sub(middle);
      // Loose feathers hang at the belly and under the tail, and a round bird has a deep breast.
      const deep = mix(1 + (isTop ? 0 : (round - 1) * 0.35 + fluff * 0.12 * smooth(0.4, 2, key) * smooth(9, 6, key)), build.neckThickness, onto);
      const body = own.multiplyScalar(deep * scale).applyQuaternion(spin).add(at);
      if (share > 0) body.lerp(onHead(x, y), share);
      if (!isNeck && !isTop) body.y = Math.max(body.y, 0.012 * scale);
      return body;
    };
    return {
      top: place(top, true),
      bottom: place(bottom, false),
      side: vec(0, 0, 1).applyQuaternion(spin),
      half: half * scale * mix(thick * (1 + fluff * 0.12 * (1 - onto)), build.headSize, share),
      narrowTop: mix(mix(0.12, 0.05, onto), species.head.narrow ?? 0.32, share),
      narrowBottom: mix(0.1, 0.02, onto),
    };
  });
  const onTrunk = (x: number, y: number, z = 0) => vec(x, y + rise, z).multiplyScalar(scale);
  return { species, build, scale, lift: rise * scale, standing: standing * scale, spine: new Spine(sections, (species.head.bumps ?? []).map((bump) => ({ ...bump, push: bump.push * scale * build.headSize }))), legs: [legOf(species, build, scale, rise, true), legOf(species, build, scale, rise, false)], neckAt, bend, onHead, onTrunk };
}
