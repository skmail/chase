/** From the numbers of an animal to its coat, and from all its parts to one object that stands on the ground and moves. */
import * as MATHS from "../../maths/index.ts";
import { type Clip, type MoveOrder, setRig } from "../rig.ts";
import type { Skin } from "../shape.ts";
import { musclesOf } from "./muscles.ts";
import { type Dye, growSkin, mix, type Place, smooth, type V3 } from "./skin.ts";
import type { Animal, Bones, Leg } from "./species.ts";

/** For a coat that is more than the colour of the skin, like a fleece. */
export interface Cover {
  skin: Skin;
  /** Takes the skin where the mask of the dye is above 0: the bare face and legs, with a surface of their own. */
  bare: Skin;
  /** Points around the body, a multiple of 4, when `detail` is full. */
  columns: number;
  /** How far it stands off the body at a place, on top of the muscles. */
  swell: (place: Place, normal: V3) => number;
  /** For stripes with exact edges: how long an edge of a face may be along them, in metres. */
  fine?: (place: Place) => number;
}

/**
 * The closed skin of trunk, neck, head and legs, with finer rows where the form needs them: the root of the neck, the head, and ribs that show.
 */
export function growCoat(coat: Skin | Cover, animal: Animal, legs: readonly Leg[], bones: Bones, detail: number, dye: (place: Place) => Dye): void {
  const { species: { ribs, snoutHair }, headKey, build: { age, muscle }, spine, skull, scale, bent, keys: { withers, chest, poll, nose } } = animal;
  // The drawing of the hair gets shorter from the neck over the cheeks to the snout.
  const [cheek, snout] = [headKey(0.2), headKey(0.65)];
  const dense = snoutHair && ((key: number) => mix(mix(1, 1.4, smooth(poll - 1, cheek, key)), snoutHair, smooth(cheek, snout, key)));
  const cover = "swell" in coat ? coat : null;
  const muscles = musclesOf(animal, legs, (0.2 + muscle * 1.6) * (1 - age * 0.4));
  const fine = detail > 0.8 ? 3 : detail > 0.5 ? 2 : 1;
  const isThin = age > 0.4 && fine > 1;
  const rows = (key: number): number => {
    if (isThin && key >= ribs.from && key < ribs.to) return 9;
    // Eyes, brows and lips of a predator need more than a round head.
    if (fine > 1 && skull && key >= poll && key < nose) return key >= poll + 3 && key < poll + 7 ? fine * 3 : fine * 2;
    if (fine > 1 && key > withers && key < chest) return fine * 2;
    if (fine > 1 && key >= chest && key < nose - 1) return fine * 2 - 1;
    // Stripes that are cut exactly add faces of their own.
    return fine === 3 ? (cover?.fine ? 4 : 5) : fine;
  };
  growSkin(cover ? cover.skin : (coat as Skin), {
    ...(cover && { bare: cover.bare }),
    ...(dense && { dense }),
    spine,
    // With few faces a leg keeps only the sections that show in its outline.
    limbs: detail < 0.5 ? legs.map((leg) => ({ ...leg, sections: leg.sections.filter((_, i) => !leg.shape.coarse.includes(i)) })) : legs,
    columns: fine === 3 ? (cover?.columns ?? 56) : fine === 2 ? 28 : detail > 0.25 ? 16 : 12,
    rows,
    limbRows: fine,
    soft: detail < 0.5 ? 1e-7 : 0.004 * scale,
    ...(cover?.fine && { fine: detail > 0.8 ? cover.fine : () => Infinity }),
    dye,
    hold: bones.coat,
    flows: (key, level) => bent > 0.1 && key > withers + 1.4 && key < chest + 2.6 && level < 0.75,
    swell: cover ? (place, normal) => muscles(place, normal) + cover.swell(place, normal) : muscles,
  });
}

/** The movements that somebody wants, each at its speed and in its time. */
function clipsFor(animal: Animal, legs: readonly Leg[], bones: Bones): Record<string, Clip> {
  const { species: { moves }, plays = "usual" } = animal;
  const orders: readonly MoveOrder[] = typeof plays === "string" ? Object.keys(moves).map((name) => ({ name })) : plays;
  return Object.fromEntries(orders.flatMap(({ name, as = name, speed, seconds }) => {
    const clip = moves[name]?.(animal, legs, bones, speed === undefined && seconds === undefined ? undefined : { speed, seconds });
    if (!clip) return [];
    return [[as, seconds !== undefined && clip.speed === 0 ? { ...clip, seconds } : clip]];
  }));
}

/** Puts the parts on the ground, in the middle, with the bones in them. `things` are other objects that the animal carries. */
export function standUp(parts: readonly (readonly [skin: Skin, material: MATHS.Material])[], things: readonly MATHS.Object3D[], animal: Animal, legs: readonly Leg[], bones: Bones): MATHS.Group {
  const body = new MATHS.Group();
  const solid = new MATHS.Box3();
  const hairs: MATHS.BufferAttribute[] = [];
  for (const [skin, material] of parts) {
    if (skin.triangles === 0) continue;
    const mesh = new MATHS.Mesh(skin.geometry(), material);
    if (skin.isHair) hairs.push(mesh.geometry.getAttribute("position") as MATHS.BufferAttribute);
    else solid.expandByObject(mesh);
    body.add(mesh);
  }
  // It stands on its soles. Hair that hangs lower than them lies on the ground.
  for (const hair of hairs) for (let i = 0; i < hair.count; i++) hair.setY(i, Math.max(hair.getY(i), solid.min.y));
  for (const thing of things) body.add(thing);
  // Between its left and its right legs, wherever the head, the tail and the hair go. Hair does not count for its length either.
  const { x: ahead } = solid.getCenter(new MATHS.Vector3());
  body.position.set(-ahead, -solid.min.y, -bones.pivots.reduce((sum, { z }) => sum + z, 0) / bones.pivots.length);
  const group = new MATHS.Group();
  group.add(body);
  const { x, y, z } = body.position;
  setRig(group, {
    bones: bones.list.map((bone) => ({ ...bone, at: [bone.at[0] + x, bone.at[1] + y, bone.at[2] + z] })),
    clips: clipsFor(animal, legs, bones),
    names: Object.keys(animal.species.moves),
  });
  return group;
}
