/** One mushroom of a group: its stem, its cap and what hangs and sits on them. */
import * as MATHS from "../../../maths/index.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Rng } from "../../../kit/rng.ts";
import { addCap, type Below, type CapLook, joinOf, planOf } from "./cap.ts";
import type { Crowned } from "./extras.ts";
import { type Cap, capOf, type CapSettings } from "./form.ts";
import { addRing, addStem, frameAt, stemOf, type StemSettings } from "./stem.ts";
import { addWarts, type WartSettings } from "./warts.ts";

export interface Skins {
  cap: Skin;
  gills: Skin;
  stem: Skin;
}
export interface Kind {
  height: number;
  capRadius: number;
  cap: Omit<CapSettings, "shelf">;
  look: CapLook;
  below: Omit<Below, "stem">;
  stem: StemSettings;
  bend: number;
  ring: { size: number; at: number; tint: Tint };
  warts: WartSettings;
}

/** The largest cap, up to the wanted one, that leaves a stem to stand on. */
export function fitCap(kind: Kind, shelf: boolean, rng: Rng): { cap: Cap; join: number } {
  let radius = kind.capRadius;
  for (;;) {
    const cap = capOf(radius, { ...kind.cap, shelf }, rng.fork("cap"));
    const s = joinOf(cap, shelf ? 0 : kind.stem.radius * 1.3);
    const join = cap.heightAt(s, cap.thick(s));
    const stem = kind.height - (cap.top - join);
    if (shelf || radius < kind.capRadius * 0.2 || (stem > kind.height * 0.24 && join - cap.bottom < stem * 0.93)) return { cap, join };
    radius *= 0.94;
  }
}

export function addMushroom(skins: Skins, kind: Kind, foot: MATHS.Vector3, middle: MATHS.Vector3, budget: number, rng: Rng): Crowned {
  const { cap, join } = fitCap(kind, false, rng);
  const top = kind.height - (cap.top - join);
  const settings = { ...kind.stem, radius: Math.min(kind.stem.radius, cap.radius * 0.62) };
  const stem = stemOf(foot, new MATHS.Vector3(middle.x, top, middle.z), kind.bend, cap.thick(0.1) * 0.45, settings, rng.fork("stem way"));
  // Caps turn back to level, so they follow the stem only half the way.
  const axis = frameAt(stem, 1).along.clone().add(new MATHS.Vector3(0, 1.1, 0)).normalize();
  const lift = new MATHS.Vector3(0, 1, 0);
  const place = new MATHS.Matrix4()
    .makeTranslation(stem.path.at(-2)!)
    .multiply(new MATHS.Matrix4().makeRotationFromQuaternion(new MATHS.Quaternion().setFromUnitVectors(lift, axis)))
    .multiply(new MATHS.Matrix4().makeRotationY(rng.range(0, 6.28)))
    .multiply(new MATHS.Matrix4().makeTranslation(0, -join, 0));
  const below = { ...kind.below, stem: settings.radius * 1.3 };
  addStem(skins.stem, stem, budget * 0.13, rng.fork("stem"));
  addCap(skins, cap, place, { look: kind.look, below, plan: planOf(budget, cap, below) }, rng.fork("body"));
  addWarts(skins.cap, cap, place, kind.warts, budget * 0.22, rng.fork("warts"));
  addRing(skins.stem, stem, kind.ring, budget * 0.09, rng.fork("ring"));
  return { cap, place, stem };
}

/** A bracket that grows out of wood at `from`, towards `out`. */
export function addBracket(skins: Skins, kind: Kind, from: MATHS.Vector3, out: MATHS.Vector3, budget: number, rng: Rng): Crowned {
  const { cap, join } = fitCap(kind, true, rng);
  const place = new MATHS.Matrix4()
    .makeTranslation(from.clone().addScaledVector(out, cap.radius * 0.12))
    .multiply(new MATHS.Matrix4().makeRotationY(Math.atan2(-out.z, out.x) + rng.range(-0.12, 0.12)))
    .multiply(new MATHS.Matrix4().makeRotationZ(rng.range(-0.1, 0.06)))
    .multiply(new MATHS.Matrix4().makeTranslation(0, -join, 0));
  const below = { ...kind.below, stem: 0 };
  addCap(skins, cap, place, { look: kind.look, below, plan: planOf(budget * 1.1, cap, below) }, rng.fork("body"));
  addWarts(skins.cap, cap, place, kind.warts, budget * 0.14, rng.fork("warts"));
  return { cap, place, stem: null };
}
