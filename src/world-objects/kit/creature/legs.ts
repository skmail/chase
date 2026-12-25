/** Shoulder, thigh and leg in clay, for any leg between that of a deer and that of a rhinoceros. */
import { legSlices } from "../animal/clay.ts";
import { clamp, mix, type V3, vec } from "../animal/skin.ts";
import type { Animal, Leg } from "../animal/species.ts";
import type { Clay } from "../clay.ts";
import { addApeLimb } from "./gorilla-body.ts";
import { addBearPad, addPad } from "./limbs.ts";

/** A muscle from one point to another. */
function muscle(clay: Clay, from: V3, to: V3, [wide, thick]: readonly [number, number], melt: number, over = 1.12): void {
  const way = to.clone().sub(from);
  const long = way.length();
  way.divideScalar(long);
  const across = vec(way.y, -way.x, 0).normalize();
  clay.ball(from.clone().lerp(to, 0.5), [wide, (long / 2) * over, thick], { axes: [across, way, across.clone().cross(way).normalize()], melt });
}

/** `least` is the smallest half width that the faces of the skin can show, in metres. A bear walks on broad soles, and the pillar of an elephant stands flat. */
export function addWildLeg(clay: Clay, leg: Leg, animal: Animal, detail: number, least: number, special?: "ape" | "bear" | "pillar"): void {
  const { scale: s, species, build } = animal;
  if (special === "ape" && (leg.isFront ? species.front : species.hind).foot.kind === "paw") return addApeLimb(clay, leg, animal, least);
  clay.part((leg.isFront ? 0.068 : 0.1) * s);
  const [root, joint, fetlock] = leg.joints;
  const full = 0.82 + build.muscle * 0.36;
  const shape = leg.isFront ? species.front : species.hind;
  const high = (shape.pivot[1] - shape.root[1]) * s;
  const top = vec(root.x + (shape.pivot[0] - shape.root[0]) * s, root.y + high, root.z);
  const first = leg.sections[0]!;
  const thick = clamp(first.half / (0.045 * s), 0.8, 1.7);
  const at = (from: V3, to: V3, t: number, x: number, z: number) => from.clone().lerp(to, t).add(vec(x * s, 0, Math.sign(root.z) * z * s));
  const melt = 0.05 * s;
  if (leg.isFront) {
    muscle(clay, at(root, top, 0.98, -0.045, 0.012), at(root, top, 0.1, 0.02, 0.004), [0.085 * s, 0.045 * full * s], melt);
    muscle(clay, at(root, top, 0.5, -0.09, 0.012), at(root, joint, 0.12, -0.02, 0.002), [0.055 * full * s, 0.04 * full * thick * s], melt);
    muscle(clay, at(root, top, 0.32, 0.055, 0.002), at(root, joint, 0.1, 0.018, 0), [0.045 * full * s, 0.042 * full * thick * s], melt);
  } else {
    muscle(clay, at(root, top, 0.95, 0.02, -0.004), at(root, joint, 0.1, 0.02, 0.006), [0.115 * s, 0.062 * full * s], melt, 1.05);
    muscle(clay, at(root, top, 0.72, -0.07, -0.006), at(root, joint, 0.42, 0, 0.002), [0.06 * full * s, 0.045 * full * thick * s], melt);
    muscle(clay, at(root, top, 0.3, 0.075, 0), at(root, joint, 0.3, 0.05, 0.004), [0.05 * s, 0.042 * full * thick * s], melt);
  }
  const own = shape.foot.kind === "paw";
  // An elephant on other feet has the leg that goes with them.
  const isPillar = special === "pillar" && shape.foot.kind === "round";
  const slices = legSlices(leg).map((slice) => ({ ...slice, over: Math.max(slice.over, least), under: Math.max(slice.under, least), half: Math.max(slice.half, least) }));
  if (isPillar) {
    // From the ankle it goes straight down and gets a little wider to the sole.
    slices.splice(0, slices.length, ...slices.filter(({ at }, i) => i < 2 || at.y > leg.coronet.y + 0.075 * s));
    const [w, last] = [build.legThickness * s, slices.at(-1)!];
    for (const [y, toe, heel, half] of [[0.03, 0.064, 0.06, 0.058], [0, 0.073, 0.063, 0.065], [-0.03, 0.082, 0.066, 0.072], [-0.09, 0.086, 0.067, 0.074]] as const) slices.push({ ...last, at: leg.coronet.clone().add(vec(0, y * s, 0)), up: vec(1, 0, 0), over: toe * w, under: heel * w, half: half * w });
  } else if (shape.foot.kind === "round") {
    // The leg goes down to the ground as one pillar.
    const last = slices.at(-1)!;
    for (const [y, toe, heel, half] of shape.foot.rows.slice(1)) for (const [down, wide] of [[0.55, 0.97], [0.97, 1], [1.1, 0.93]] as const) slices.push({ ...last, at: leg.coronet.clone().add(vec(0, y * down * s, 0)), up: vec(1, 0, 0), over: toe * build.legThickness * wide * s, under: heel * build.legThickness * wide * s, half: half * build.legThickness * wide * s });
  }
  // Large faces cut off a round end, so it goes deeper into the hoof then.
  clay.run(own || shape.foot.kind === "round" ? slices : slices.map((slice, i) => (i === slices.length - 1 ? { ...slice, at: slice.at.clone().lerp(slices[i - 1]!.at, 0.2).addScaledVector(slice.at.clone().sub(slices[i - 1]!.at).normalize(), Math.max(least * mix(2.2, 1.8, clamp(detail / 0.6)) - 0.014 * s, 0)) } : slice)), { melt });
  if (isPillar) {
    clay.ball(leg.coronet.clone().add(vec(0, -0.35 * s, 0)), [s, 0.3 * s, s], { cut: true, melt: 0.006 * s });
  }
  if (detail > 0.5 && !isPillar) {
    // Knee or hock, and the cord behind the cannon bone.
    const bone = leg.sections.find(({ along }) => along >= 1)!;
    const cord = vec(bone.fore.x, bone.fore.y).multiplyScalar(-bone.back * 0.45);
    muscle(clay, joint.clone().lerp(fetlock, 0.12).add(cord), joint.clone().lerp(fetlock, 0.85).add(cord), [bone.back * 0.4, bone.half * 0.42], bone.half * 0.5, 1);
  }
  if (own && special === "bear") addBearPad(clay, leg, build.legThickness, s);
  else if (own) addPad(clay, leg, build.footSize * mix(1, build.legThickness, 0.8) * mix(1, thick, 0.4) * s, s);
}
