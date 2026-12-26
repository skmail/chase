/** What stands out under the skin of the trunk: the ridge of the spine, the hips, the shoulder blades and the last ribs. */
import { type Animal, mix, vec } from "../../../kit/animal.ts";
import type { Clay } from "../../../kit/clay.ts";

export function addBones(clay: Clay, { scale: s, spine, keys: { withers }, species }: Animal, { bones, muscle }: { bones: number; muscle: number }): void {
  const ridge = Array.from({ length: 15 }, (_, i) => mix(1.6, withers + 0.6, i / 14));
  clay.run(ridge.map((key) => {
    const { top, bottom, side } = spine.section(key);
    const up = top.clone().sub(bottom).normalize();
    const wide = mix(0.03, 0.022, bones) * s;
    return { at: top.clone().addScaledVector(up, mix(-0.055, -0.027, bones) * s), up, side: side.clone(), over: wide, under: wide * 1.4, half: wide };
  }), { melt: mix(0.09, 0.05, bones) * s });
  const ball = (key: number, angle: number, sink: number, half: readonly [number, number, number], melt: number) => {
    for (const left of [1, -1]) clay.ball(spine.at(key, left * angle, -sink * s), [half[0] * s, half[1] * s, half[2] * s], { melt: melt * s });
  };
  // The broad wing of the hip, high on the side.
  ball(4.1, 2.35, mix(0.045, 0.022, bones), [0.05, 0.055, 0.04], 0.09);
  // Between the front legs the breast hangs full, without a slit.
  clay.ball(spine.at(withers - 0.9, 0, -0.02 * s), [0.16 * s, 0.05 * s, 0.075 * s], { melt: 0.1 * s });
  // The shoulder blade is a long flat bow on the ribs over the front leg. It follows this body, however slim or deep it is.
  let [from, to] = [withers - 3, withers + 2];
  for (let i = 0; i < 14; i++) { const key = (from + to) / 2; if (spine.at(key, 1.6, 0).x < species.front.pivot[0] * s) from = key; else to = key; }
  const high = mix(0.012, 0.03, muscle) * s;
  for (const left of [1, -1]) clay.run(BLADE.map(([angle, lift, half]) => {
    const [on, inside] = [spine.at(from, left * angle, 0), spine.at(from, left * angle, -0.05 * s)];
    const up = on.clone().sub(inside).normalize();
    return { at: inside, up, side: vec(1, 0), over: 0.05 * s + high * lift, under: 0.05 * s, half: half * s };
  }), { melt: 0.08 * s });
}
/** From the arm up to the back: the angle around the body, how much of its height it has there, and half its width. */
const BLADE = [[1.35, 0.4, 0.06], [1.65, 1, 0.078], [1.95, 1.1, 0.082], [2.2, 0.8, 0.074], [2.42, 0.2, 0.05]] as const;
