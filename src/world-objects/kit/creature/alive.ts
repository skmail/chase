/** What moves in the face: jaw, tongue, ears, eyes and lids. */
import type { ClayCoat } from "../animal/clay.ts";
import type { V3 } from "../animal/skin.ts";
import type { RimPoint } from "../animal/slit.ts";
import type { Bones } from "../animal/species.ts";
import type { Hold } from "../rig.ts";
import type { Muzzle } from "./big-cat.ts";
import { bigMouth, type HeadInClay } from "./big-mouth.ts";
import type { Ear } from "./ears.ts";
import type { Eye } from "./eyes.ts";
import { addFaceBones } from "./face-bones.ts";
import { addInside, type Inside } from "./mouth-inside.ts";

interface Alive {
  coat: Pick<ClayCoat, "slit" | "moving">;
  onHead: (at: Readonly<V3>) => Hold;
  eyes: readonly Hold[];
  ears: readonly ((at: Readonly<V3>) => Hold)[];
  addInside(skins: Inside, rim: readonly RimPoint[]): void;
}
/** A low-poly face is one piece: the inside of a mouth has as many faces as such an animal altogether. */
export function faceBones(head: HeadInClay, { muzzle, ears, eyes, bones, onEar }: { muzzle: Muzzle; ears: readonly Ear[]; eyes: readonly Eye[]; bones: Bones; onEar: (at: Readonly<V3>) => number }, isFine: boolean): Alive {
  if (!isFine) return { coat: {}, onHead: () => bones.head, eyes: [bones.head, bones.head], ears: [() => bones.head, () => bones.head], addInside: () => undefined };
  const mouth = bigMouth(head, muzzle, bones);
  const small = addFaceBones(bones, { ears, eyes, onEar });
  return { coat: { slit: mouth.slit, moving: small.moving }, onHead: mouth.onHead, eyes: small.eyes, ears: small.ears, addInside: (skins, rim) => addInside(skins, head, mouth, rim) };
}
