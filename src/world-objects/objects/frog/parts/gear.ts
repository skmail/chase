/** What the themes put on a frog: a belt with rivets, rings of gold on its back, and crusts. All of it goes with the trunk. */
import { type V3, vec } from "../../../kit/animal.ts";
import type { Clay } from "../../../kit/clay.ts";
import type { BuildContext } from "../../../kit/contract.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { Frame } from "./frame.ts";

const STEEL: Tint = [0.58, 0.62, 0.68];
const IRON: Tint = [0.36, 0.38, 0.42];
const GOLD: Tint = [1.05, 0.72, 0.3];
const CRUST: Tint = [0.5, 0.46, 0.36];

export function addGear(skin: Skin, clay: Clay, frame: Frame, { theme, detail, scale, rng }: { theme: BuildContext["theme"]; detail: number; scale: number; rng: Rng }): void {
  skin.follow = () => [[0, 1]];
  /** The skin of the trunk: 0 is the back, and half a turn the belly. */
  const onSkin = (t: number, angle: number) => {
    const { at, up } = frame.at(t);
    const out = up.clone().multiplyScalar(Math.cos(angle)).add(vec(0, 0, Math.sin(angle)));
    return { at: clay.hit(at.clone().addScaledVector(out, 0.6), out.clone().negate(), 0.7), out };
  };
  const sides = Math.max(Math.round(40 * detail), 12);
  /** Its edges go into the skin, so no second face lies under the first. */
  const belt = (t: number, wide: number, thick: number, tint: Tint) => {
    const ring = (off: number, lift: number): V3[] => Array.from({ length: sides }, (_, i) => {
      const { at, out } = onSkin(t + off * wide, (-i / sides) * Math.PI * 2);
      return at.addScaledVector(out, lift * thick).multiplyScalar(scale);
    });
    skin.loft([ring(0.46, -1.6), ring(0.5, 1), ring(-0.5, 1), ring(-0.46, -1.6)], { crease: 50, tint: () => tint, ends: [false, false] });
  };
  const knob = (t: number, angle: number, r: number, tint: Tint) => {
    const { at, out } = onSkin(t, angle);
    skin.lathe(at.multiplyScalar(scale), out, [[r, -0.5 * r], [r, 0.25 * r], [r * 0.8, 0.55 * r], [r * 0.4, 0.75 * r], [r * 0.02, 0.8 * r]].map(([a, b]) => [a! * scale, b! * scale] as const), { sides: Math.max(Math.round(14 * detail), 6), tint: () => tint });
  };
  // On a frog as long as a thumb it is still half a millimetre thick.
  const thick = Math.max(0.007, 0.0005 / scale);
  if (theme.machinery > 0.05) {
    belt(0.46, 0.055, thick, STEEL);
    for (const angle of [-1.1, -0.4, 0.4, 1.1]) knob(0.385, angle, 0.011 + 0.006 * theme.machinery, IRON);
  }
  if (theme.ornament > 0.05) {
    belt(0.55, 0.022, thick, GOLD);
    for (const t of [0.2, 0.28]) knob(t, 0, 0.012 + 0.006 * theme.ornament, GOLD);
  }
  if (theme.decay > 0.05) for (const [t, angle] of [[0.31, 0.75], [0.33, -0.6], [0.62, 0.35], [0.24, -0.3], [0.61, -0.5]] as const) knob(t, angle + rng.range(-0.08, 0.08), rng.range(0.011, 0.018), CRUST);
}
