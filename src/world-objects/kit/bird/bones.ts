/** The bones of a bird, which of them each part follows, and the closed skin that hangs on them. */
import * as MATHS from "../../maths/index.ts";
import { type Dye, growSkin, mix, type Place, smooth, type V3, vec } from "../animal/skin.ts";
import { type Bone, type Hold, setRig, strongest } from "../rig.ts";
import type { Skin } from "../shape.ts";
import type { Bird, BirdMove } from "./species.ts";
import { flightBones } from "./flight.ts";
import { STATIONS, type WingAt, wingOf } from "./wing.ts";

/** +z first, and that is the right side of a bird that looks to +x. */
export const SIDES = ["right", "left"] as const;
export const NECK = ["neck1", "neck2", "neck3", "head"] as const;
export const [HEAD, TAIL] = [4, 5] as const;
/** The lower half of the bill. */
export const JAW = 14 + 2 * STATIONS;
/** The numbers of the first bones of leg and wing on a side. */
export const legBone = (side: number) => 6 + side * 4;
export const wingBone = (side: number) => 14 + side * STATIONS;

export interface BirdBones {
  list: Bone[];
  wings: readonly [WingAt, WingAt];
  /** How far the wings are open at rest. */
  open: number;
  body: (key: number) => Hold;
}

export function birdBones(bird: Bird, open: number): BirdBones {
  const { species: { neck, tail }, legs } = bird;
  const list: Bone[] = [{ name: "body", parent: -1, at: legs[0].hip.clone().setZ(0).toArray() }];
  [...neck.joints, neck.head].forEach((key, i) => list.push({ name: NECK[i]!, parent: i, at: bird.neckAt(key, bird.bend).at.toArray() }));
  list.push({ name: "tail", parent: 0, at: bird.onTrunk(tail.at[0] + 0.08, tail.at[1]).toArray() });
  for (const [s, { hip, knee, hock, ankle }] of legs.entries()) {
    [hip, knee, hock, ankle].forEach((at, j) => list.push({ name: `${SIDES[s]}${["Thigh", "Shin", "Shank", "Foot"][j]}`, parent: j === 0 ? 0 : list.length - 1, at: at.toArray() }));
  }
  const wings = [wingOf(bird, 1), wingOf(bird, -1)] as const;
  for (const [s, wing] of wings.entries()) {
    const pose = wing(open);
    for (let i = 0; i < STATIONS; i++) list.push({ name: `${SIDES[s]}Wing${i + 1}`, parent: 0, at: pose.frame(i / (STATIONS - 1)).at.toArray() });
  }
  const [top, bottom] = bird.species.head.lower[0]!;
  list.push({ name: "jaw", parent: HEAD, at: bird.onHead(top[0], (top[1] + bottom[1]) / 2).toArray() });
  if (bird.species.wing.flies) for (const s of [0, 1] as const) list.push(...flightBones(bird, wings[s](open), SIDES[s]));
  return { list, wings, open, body: (key) => strongest(bodyWeights(bird, key, list.length)) };
}

function bodyWeights({ species: { neck } }: Bird, key: number, count: number): Float32Array {
  const weights = new Float32Array(count);
  const keys = [neck.root - 0.6, ...neck.joints, neck.head];
  const next = keys.findIndex((other) => other > key);
  if (next < 0) weights[HEAD] = 1;
  else if (next === 0) {
    const onTail = smooth(1.4, 0, key);
    weights[0] = 1 - onTail;
    weights[TAIL] = onTail;
  } else {
    const t = (key - keys[next - 1]!) / (keys[next]! - keys[next - 1]!);
    weights[next - 1] = 1 - t;
    weights[next] = t;
  }
  return weights;
}

/** Feathers that are only in the drawing: how far they stand out at a place, one tile in metres, and how large they are. */
export interface Laid {
  out: (place: Place) => number;
  tile: number;
  size: number;
  /** 0 is the loose neck of a hen, 1 the short feathers on that of a water bird. */
  sleek: number;
  /** The section in the middle of the bare skin: the face, or a bare neck. */
  bare: number;
}
/** The drawing gets narrower with the body by itself. Along it feathers are long on the neck and tiny on the head. */
function laidOn({ spine, species: { neck, head: { ridge } } }: Bird, { tile, size, sleek, bare }: Laid): { girth: number; dense: (key: number) => number; shrinks: [number, number] } {
  const rounds = spine.sections.map((_, key) => Array.from({ length: 24 }, (_, c) => spine.at(key, (c / 12) * Math.PI).distanceTo(spine.at(key, ((c + 1) / 12) * Math.PI))).reduce((sum, step) => sum + step, 0));
  const girth = Math.max(Math.round(Math.max(...rounds) / (tile * size)), 1) * tile;
  // Around a thin neck they are so narrow already that they must stay long, or the drawing is pressed together too much.
  const most = (key: number) => (3 * mix(rounds[Math.floor(key)]!, rounds[Math.min(Math.floor(key) + 1, rounds.length - 1)]!, key % 1)) / girth;
  const dense = (key: number) => Math.min(most(key), mix(mix(1, mix(0.62, 1.2, sleek), smooth(neck.root - 0.5, neck.root + 2, key)) / size, ridge ? 1.3 : 1.6, smooth(neck.head - 1.4, neck.head + 0.6, key)));
  return { girth, dense, shrinks: [rounds[bare]! / girth, 1 / dense(bare)] };
}

/** One closed skin from the root of the bill to the tail, with the thighs grown out of it. `coat` lays the drawing of the feathers on it. */
export function growBird(skins: { plumage: Skin; bare: Skin }, bird: Bird, bones: BirdBones, detail: number, dye: (place: Place) => Dye, coat?: Laid): void {
  const { species: { legs, neck }, scale } = bird;
  const fine = detail > 0.8 ? 3 : detail > 0.5 ? 2 : 1;
  // A bird with a bare face has no ring with a clean edge, and loose feathers break its outline.
  const isBare = !bird.species.head.feathered && !bird.species.wing.flies;
  growSkin(skins.plumage, {
    bare: skins.bare,
    spine: bird.spine,
    limbs: bird.legs.map(({ sections, left }) => ({ sections, left, from: legs.from, to: legs.to })),
    columns: fine === 3 ? (isBare ? 36 : 60) : fine === 2 ? 28 : 16,
    // Most where the neck bends, on a bird with a bare face, and at the round end of the belly behind the legs.
    rows: (key) => (fine < 3 ? fine : isBare ? (key < legs.from ? 5 : key >= legs.to - 1 && key < neck.head - 2.4 ? 5 : 4) : key >= neck.head - 1 ? 5 : 4),
    limbRows: fine,
    soft: detail < 0.5 ? 1e-7 : 0.004 * scale,
    dye,
    // Between the legs the skin draws in. The belly behind them goes along, or its line gets a corner there.
    flows: (key, level) => isBare && level < -0.25 && key > legs.from - 2.6 && key < legs.to + 0.6,
    swell: coat?.out ?? (() => 0),
    ...(coat && laidOn(bird, coat)),
    hold: ({ limb, key, along }) => {
      if (limb < 0) return bodyWeights(bird, key, bones.list.length);
      const weights = new Float32Array(bones.list.length);
      // The legs of a bird that flies go up under its tail, so the skin gives way over a longer part.
      const own = smooth(-0.05, bird.species.wing.flies ? 0.95 : 0.5, along);
      weights[0] = 1 - own;
      weights[legBone(limb) + 1] = own;
      return weights;
    },
  });
}

/** Puts the parts on the ground, in the middle, with the bones in them. */
export function birdUp(parts: readonly (readonly [skin: Skin, material: MATHS.Material])[], bird: Bird, bones: BirdBones, moves: Readonly<Record<string, BirdMove>>): MATHS.Group {
  const body = new MATHS.Group();
  const box = new MATHS.Box3();
  for (const [skin, material] of parts) {
    if (skin.triangles === 0) continue;
    const mesh = new MATHS.Mesh(skin.geometry(), material);
    box.expandByObject(mesh);
    body.add(mesh);
  }
  const middle = box.getCenter(new MATHS.Vector3());
  body.position.set(-middle.x, -box.min.y, -middle.z);
  const { x, y, z } = body.position;
  const group = new MATHS.Group();
  group.add(body);
  setRig(group, {
    bones: bones.list.map((bone) => ({ ...bone, at: [bone.at[0] + x, bone.at[1] + y, bone.at[2] + z] })),
    clips: Object.fromEntries(Object.entries(moves).map(([name, move]) => [name, move(bird)])),
  });
  return group;
}
export const lowest = (bird: Bird): V3 => vec(0, Math.min(...bird.spine.sections.map(({ bottom }) => bottom.y)));
