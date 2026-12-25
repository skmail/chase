/** What the settings do to the skin of the rock: where it opens, where wind hollows it out, its layers and its tones. */
import * as MATHS from "../../../maths/index.ts";
import type { BuildContext } from "../../../kit/contract.ts";
import { clamp, mix, step, type Field } from "./field.ts";
import { reachAlong, sharpnessOf, type Form } from "./form.ts";
import type { Triple } from "./mesh.ts";
import type { P } from "./settings.ts";
import type { Beds, Crack, Scoop, Spot } from "./surface.ts";

/** The planes along which the rock opens. The first follow the joints of the bedrock, so they stand nearly upright. */
export function createCracks(p: P, amount: number, size: number, middle: number, rng: BuildContext["rng"]): Crack[] {
  const count = amount === 0 ? 0 : 1 + Math.round(amount * 4);
  const turn = rng.range(0, 6.28);
  return Array.from({ length: count }, (_, i) => {
    const flat = i % 3 === 2;
    const around = turn + (i % 2) * 1.45 + rng.range(-0.25, 0.25);
    const up = flat ? rng.range(1.25, 1.5) : rng.range(-0.3, 0.3);
    const normal = new MATHS.Vector3(Math.cos(around) * Math.cos(up), Math.sin(up), Math.sin(around) * Math.cos(up));
    const reach = flat ? rng.range(0.3, 0.75) * p.height - middle : rng.range(-0.22, 0.22) * Math.min(p.width, p.depth);
    const strong = (0.55 + 0.45 * amount) * rng.range(0.6, 1);
    return { normal, reach, width: size * 0.02 * strong * p.crackWidth, depth: size * 0.045 * strong * p.crackDepth, phase: rng.range(0, 40) };
  });
}

/** Hollows all around, and the basin on top. */
export function createScoops(p: P, form: Form, weathering: number, rng: BuildContext["rng"]): Scoop[] {
  const [small, flat] = [Math.min(p.width, p.height, p.depth), Math.min(p.width, p.depth)];
  const on = (x: number, y: number, z: number) => {
    const dir = new MATHS.Vector3(x, y, z).normalize();
    return dir.multiplyScalar(reachAlong(form, sharpnessOf(weathering), dir));
  };
  const scoops = Array.from({ length: p.scoops }, (_, i): Scoop => {
    const around = i * 2.4 + rng.range(-0.5, 0.5);
    const radius = small * (0.14 + 0.36 * p.scoopSize) * rng.range(0.6, 1);
    return { at: on(Math.cos(around) * p.width, rng.range(-0.15, 0.65) * p.height, Math.sin(around) * p.depth), radius, depth: radius * 0.62 * p.scoopDepth };
  });
  if (p.basin > 0) scoops.push({ at: on(0, 1, 0), radius: flat * (0.24 + 0.16 * p.basin), depth: Math.min(flat * 0.2, p.height * 0.3) * p.basin });
  return scoops;
}

export function createBeds(p: P, size: number, rng: BuildContext["rng"]): Beds {
  const [tilt, turn] = [(p.layerTilt * Math.PI) / 180, rng.range(0, 6.28)];
  return { normal: new MATHS.Vector3(Math.sin(tilt) * Math.cos(turn), Math.cos(tilt), Math.sin(tilt) * Math.sin(turn)), thick: size * (0.07 + 0.2 * p.layerThick), amount: p.layers, phase: rng.range(0, 40) };
}

/** Tone of the bare rock: rain streaks, a dark damp foot, dark cracks and pale broken edges. */
function plainTint(p: P, field: Field, size: number, painted: number): (spot: Spot) => Triple {
  const wet = 0.16 + p.damp * 0.36;
  return ({ at, normal, local, edge, crack, joint }) => {
    const { x, y, z } = local;
    let light = 1 + 0.12 * field.rough(x, y, z, size * 0.5, 3) + (((joint * 37) % 11) / 11 - 0.5) * 0.07;
    light *= 1 + edge * 0.16 * (1 - p.weathering) - crack * 0.55;
    const steep = 1 - Math.abs(normal.y);
    const streak = field.rough(x * 3.2, y * 0.35, z * 3.2, size * 0.3, 3);
    light *= 1 - Math.max(streak - 0.05, 0) * steep * 0.75;
    light *= 0.93 + 0.09 * normal.y;
    const rim = wet * Math.min(p.height, 2.4) * (0.62 + 0.75 * field.rough(x, y * 0.4, z, size * 0.22, 3) + 0.25);
    const damp = p.damp > 0 ? step(rim * 1.12, rim * 0.72, at.y) * (0.45 + 0.55 * p.damp) : 0;
    // Green algae live along the edge of the damp.
    const algae = damp * step(rim * 0.35, rim * 0.9, at.y) * 0.5;
    const tint: Triple = [light * mix(1, 0.36, damp) * (1 - algae * 0.12), light * mix(1, 0.4, damp) * (1 + algae * 0.3), light * mix(1, 0.32, damp) * (1 - algae * 0.3)];
    if (painted > 0) {
      // Without rosettes the lichen is painted on whole faces.
      const grown = painted * step(0.02, 0.14, field.rough(x + 40, y, z, size * 0.3, 2) + normal.y * 0.12);
      return [mix(tint[0], 1.06, grown * 0.5), mix(tint[1], 1.14, grown * 0.5), mix(tint[2], 0.82, grown * 0.5)];
    }
    return tint;
  };
}

/** The same, with the colour of the soft layers. */
export function rockTint(p: P, field: Field, size: number, painted: number): (spot: Spot) => Triple {
  const plain = plainTint(p, field, size, painted);
  if (p.layers === 0) return plain;
  const [soft, hard] = [new MATHS.Color(p.layerColor), new MATHS.Color(p.stone)];
  const bedTone = (["r", "g", "b"] as const).map((part) => clamp(soft[part] / Math.max(hard[part], 0.02), 0.15, 4));
  return (spot) => plain(spot).map((part, k) => part * mix(1, bedTone[k]!, spot.bed * p.layers * 0.75)) as Triple;
}
