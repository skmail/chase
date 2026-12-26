/** Acorns with and without their cups, hazelnuts in torn husks, and beechnuts beside their four-part husks. */
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { clamp, mix, scaled, type V3, v3 } from "./form.ts";
import { type Pile, type Places, shareOf } from "./pile.ts";
import { type NutKind, type Spec, steps } from "./spec.ts";

const KINDS: readonly NutKind[] = ["acorn", "hazelnut", "beechnut"];
type Profile = readonly (readonly [radius: number, along: number])[];

interface NutShape {
  long: number;
  radius: number;
  /** From the foot, where the cup sits, to the tip. In parts of the radius and of the length. */
  profile: Profile;
  /** The section: round, or with three edges. */
  shape: (t: number, angle: number) => number;
  /** The cup from the stalk over the rim to its inside, in parts of the radius of the nut. */
  cup: Profile;
  /** The rim of the cup at an angle, in parts of its height. */
  rim: (angle: number) => number;
}
const NUTS: Record<NutKind, NutShape> = {
  acorn: {
    long: 0.027, radius: 0.0076,
    profile: [[0, 0], [0.5, 0.015], [0.82, 0.08], [0.96, 0.22], [1, 0.42], [0.97, 0.6], [0.85, 0.77], [0.6, 0.9], [0.3, 0.955], [0.13, 0.975], [0.1, 1], [0, 1.02]],
    shape: () => 1,
    cup: [[0.12, -0.72], [0.2, -0.5], [0.62, -0.42], [1.02, -0.1], [1.24, 0.34], [1.24, 0.72], [1.13, 0.86], [1.03, 0.76], [0.98, 0.36], [0.6, -0.02], [0, -0.12]],
    rim: () => 1,
  },
  hazelnut: {
    long: 0.018, radius: 0.0082,
    profile: [[0, 0], [0.6, 0.01], [0.86, 0.1], [1, 0.32], [0.98, 0.55], [0.8, 0.78], [0.45, 0.93], [0.14, 0.99], [0, 1.02]],
    shape: (_, angle) => 1 + 0.03 * Math.cos(angle * 2),
    cup: [[0.14, -0.9], [0.3, -0.5], [0.8, -0.35], [1.15, 0.1], [1.24, 0.75], [1.42, 1.45], [1.3, 1.46], [1.12, 0.75], [1.02, 0.2], [0.6, -0.12], [0, -0.2]],
    rim: (angle) => 1 + 0.26 * Math.sin(angle * 5) + 0.16 * Math.sin(angle * 9 + 1),
  },
  beechnut: {
    long: 0.0165, radius: 0.0062,
    profile: [[0, 0], [0.55, 0.03], [0.95, 0.2], [1.05, 0.38], [0.9, 0.6], [0.58, 0.82], [0.24, 0.96], [0, 1.03]],
    shape: (_, angle) => 0.92 + 0.26 * Math.cos(angle * 3) ** 3,
    cup: [[0.2, -1.5], [0.28, -0.9], [0.9, -0.6], [1.5, 0.2], [2.1, 1.35], [2.5, 2.2], [2.3, 2.3], [1.8, 1.5], [1.25, 0.45], [0.7, -0.2], [0, -0.35]],
    rim: (angle) => 0.42 + 0.78 * Math.abs(Math.cos(angle * 2)) ** 0.6,
  },
};

interface Lying {
  base: V3;
  axis: V3;
  up: V3;
}
/** A turned form that lies on its side on the pile, with its axis leaned until it touches at two places. */
function lie(pile: Pile, spot: { x: number; z: number }, long: number, reach: readonly number[], rng: Rng): Lying {
  const heading = rng.range(0, Math.PI * 2);
  const way = v3(Math.cos(heading), 0, Math.sin(heading));
  const last = reach.length - 1;
  const line = reach.map((_, i) => v3(spot.x, 0, spot.z).addScaledVector(way, (i / last - 0.5) * long));
  const { settle } = pile.rest(line, reach, way);
  for (const p of line) settle(p);
  pile.addRound(line, reach);
  const axis = line[last]!.clone().sub(line[0]!).normalize();
  return { base: line[0]!, axis, up: axis.clone().cross(v3(0, 1, 0)).normalize().applyAxisAngle(axis, rng.range(0, 6)) };
}

function addCup(skin: Skin, { cup, rim }: NutShape, radius: number, { base, axis, up }: Lying, { sides, tone }: { sides: number; tone: number }): void {
  const side = axis.clone().cross(up).normalize();
  const outside = 5;
  const rings = cup.map(([r, y], row) => Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * Math.PI * 2;
    // Small scales like tiles on the outside, and only the rim is uneven.
    const bump = row > 1 && row <= outside ? 1 + 0.035 * Math.cos(angle * (sides / 2) + row * Math.PI) : 1;
    const high = y > 0 ? y * rim(angle) : y;
    const far = y > 0.3 ? mix(0.92, 1, clamp(rim(angle))) : 1;
    return base.clone().addScaledVector(axis, high * radius).addScaledVector(side, Math.cos(angle) * Math.max(r * bump * far * radius, 1e-4)).addScaledVector(up, Math.sin(angle) * Math.max(r * bump * far * radius, 1e-4));
  }));
  const shades = [0.6, 0.62, 0.86, 1, 1.05, 1.12, 1.15, 0.8, 0.62, 0.5, 0.45];
  skin.loft(rings, { crease: 62, shift: [base.x * 11, base.z * 11], tint: (_, t) => scaled([tone, tone, tone * 0.98], shades[Math.round(t * (shades.length - 1))]!) });
}

export function addNuts(skins: { nut: Skin; cup: Skin }, s: Spec, places: Places, pile: Pile): void {
  const sides = steps(s.detail, 16, 6);
  for (let i = 0; i < s.nuts; i++) {
    const rng = s.rng.fork(`nut ${i}`);
    const kind = s.nutKind === "mixed" ? rng.pick(KINDS) : s.nutKind;
    const shape = NUTS[kind];
    const size = s.nutSize * rng.range(0.84, 1.12);
    const [long, radius] = [shape.long * size, shape.radius * size];
    const tone = rng.range(0.78, 1.14);
    const spot = places.free(rng, long * 0.8, shareOf(s.nuts));
    const hasCup = rng.chance(s.nutCups);
    // A beechnut has left its husk. The others can still sit in theirs.
    const isIn = hasCup && kind !== "beechnut" && rng.chance(0.62);
    const isEmpty = hasCup && !isIn;
    const nut = lie(pile, spot, long, isIn ? [1.2, 1.2, 1, 0.9, 0.3].map((r) => r * radius) : [0.5, 1, 1, 0.85, 0.25].map((r) => r * radius), rng);
    const isBare = kind === "acorn";
    skins.nut.lathe(nut.base, nut.axis, shape.profile.map(([r, t]) => [r * radius, t * long]), {
      sides, up: nut.up, shape: shape.shape, crease: 50, shift: [rng.range(0, 1), rng.range(0, 1)],
      // Pale where the cup was, dark at the tip.
      tint: (_, t): Tint => (t < 0.2 ? [tone * 1.35, tone * 1.4, tone * 1.45] : scaled([tone, tone * (isBare ? 1 : 0.94), tone], mix(1.06, 0.72, t ** 4))),
    });
    if (isIn) addCup(skins.cup, shape, radius, nut, { sides, tone: rng.range(0.85, 1.12) });
    if (!isEmpty) continue;
    const wide = radius * (kind === "beechnut" ? 1.7 : 1.15);
    const cup = lie(pile, places.free(rng, wide * 1.4, shareOf(s.nuts)), radius * 1.5, [0.8, 1.05, 1.1].map((r) => (r * wide * 1.1)), rng);
    addCup(skins.cup, shape, radius, cup, { sides, tone: rng.range(0.85, 1.12) });
  }
}
