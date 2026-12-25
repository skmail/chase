import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin } from "../../../kit/shape.ts";
import { clamp, lerp, type Form, type V } from "./form.ts";
import type { Branch } from "./grow.ts";

/** Points round the foot of the bush, `by` metres outside its outline on the ground. */
function around(form: Form, share: number, by: number, count: number): V[] {
  const corner = lerp(2, 6, form.square);
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const flat = 1 / (Math.abs(c) ** corner + Math.abs(s) ** corner) ** (1 / corner);
    return new MATHS.Vector3(c * flat * (form.half.x * share + by), 0, s * flat * (form.half.z * share + by));
  });
}

/** A low edging of bent iron hoops that stand in the ground and overlap. */
export function addHoops(form: Form, amount: number, fine: boolean, rng: Rng, skin: Skin): void {
  const high = clamp(form.centre.y * lerp(0.2, 0.42, amount), 0.09, 0.3);
  const round = 2 * Math.PI * Math.hypot(form.half.x, form.half.z) * 0.72;
  const count = clamp(Math.round(round / (high * 0.95)), 6, fine ? 26 : 10);
  const ring = around(form, 0.9, 0.05, count);
  const thick = Math.max(high * 0.028, 0.0035) * (fine ? 1 : 1.8);
  // The wire that ties the hoops together.
  const wire = ring.map((p) => p.clone().setY(high * 0.3));
  skin.tube([...wire, wire[0]!.clone().lerp(wire[1]!, 0.12).add(new MATHS.Vector3(0, thick * 1.7, 0))], thick * 0.9, { sides: fine ? 6 : 4 });
  ring.forEach((at, i) => {
    const way = ring[(i + 1) % count]!.clone().sub(at);
    const wide = way.length() * 0.78;
    way.normalize();
    const out = new MATHS.Vector3(way.z, 0, -way.x);
    const middle = at.clone().addScaledVector(out, (i % 2 ? 1 : -1) * thick * 1.6);
    const steps = fine ? 14 : 6;
    const top = high * rng.range(0.93, 1.04);
    const path = Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps;
      const turn = Math.PI * t;
      return middle.clone().addScaledVector(way, -Math.cos(turn) * wide * lerp(1, 0.9, Math.sin(turn))).add(new MATHS.Vector3(0, Math.sin(turn) ** 0.75 * top - 0.04 * Math.abs(Math.cos(turn)), 0));
    });
    skin.tube(path, thick, { sides: fine ? 6 : 4, up: out });
  });
}

/** A drip pipe round the foot, and a sensor on a stake. */
export function addWatering(form: Form, amount: number, fine: boolean, skin: Skin): void {
  const thick = clamp(form.half.y * 0.02, 0.006, 0.014) * (fine ? 1 : 1.6);
  const ring = around(form, 0.86, 0.03, fine ? 40 : 12);
  const pipe = ring.map((p, i) => p.setY(thick * (1 + 0.5 * Math.sin(i * 1.9))));
  skin.tube([...pipe, pipe[0]!.clone().add(new MATHS.Vector3(thick * 2.4, thick * 0.6, 0))], thick, { sides: fine ? 8 : 4 });
  const at = pipe[Math.round(pipe.length * 0.16)]!.clone().setY(0);
  at.addScaledVector(at.clone().normalize(), thick * 1.1);
  const high = clamp(form.centre.y * 0.9, 0.16, 0.6) * lerp(0.8, 1.1, amount);
  const sides = fine ? 24 : 7;
  skin.lathe(at.clone().setY(-0.04), new MATHS.Vector3(0.03, 1, 0.02), [[thick * 0.5, 0], [thick * 0.55, high * 0.96 + 0.04]], { sides: fine ? 10 : 5, crease: 50 });
  const r = clamp(high * 0.1, 0.02, 0.05);
  skin.lathe(at.clone().add(new MATHS.Vector3(high * 0.027, high * 0.86, high * 0.018)), new MATHS.Vector3(0.03, 1, 0.02), [[r * 0.5, 0], [r * 0.95, r * 0.12], [r, r * 0.3], [r, r * 1.7], [r * 0.92, r * 1.95], [r * 0.6, r * 2.1], [r * 0.5, r * 2.15]], { sides, crease: 35 });
}

/** The root that joins the stems, all of it in the ground. */
export function addRoot(branches: readonly Branch[], thin: number, skin: Skin): void {
  const feet = branches.filter(({ level }) => level === 0).map(({ path }) => path[0]!.clone()).sort((a, b) => a.x - b.x || a.z - b.z);
  const first = feet[0]!;
  const path = [first.clone().add(new MATHS.Vector3(-thin * 5, 0, thin)), ...feet, feet.at(-1)!.clone().add(new MATHS.Vector3(thin * 5, 0, -thin))];
  skin.tube(path, thin * 1.5, { sides: 3 });
}

/** Broken dry twigs that stand out of the bush. */
export function addDeadTwigs(form: Form, branches: readonly Branch[], { amount, thin, fine }: { amount: number; thin: number; fine: boolean }, rng: Rng, skin: Skin): void {
  const stems = branches.filter(({ level }) => level === 0);
  const count = Math.round(lerp(4, fine ? 16 : 7, amount));
  form.spots(count, rng, { under: 0, end: 0 }).forEach(({ at, normal }, i) => {
    const own = rng.fork(`dead ${i}`);
    const from = stems[i % stems.length]!.path.at(-1)!;
    const end = at.clone().addScaledVector(normal, Math.min(form.half.x, form.half.y, form.half.z) * own.range(0.12, 0.42));
    const middle = from.clone().lerp(end, 0.55).add(new MATHS.Vector3(own.range(-0.05, 0.05), own.range(0, 0.08), own.range(-0.05, 0.05)));
    skin.tube([from, middle, at, end], (t) => thin * lerp(2.4, 0.9, t), { sides: fine ? 5 : 3, tint: () => [0.86, 0.84, 0.86] });
    const side = at.clone().lerp(end, 0.4);
    skin.tube([side, side.clone().addScaledVector(normal, thin * 14).add(new MATHS.Vector3(own.range(-0.06, 0.06), own.range(0, 0.05), own.range(-0.06, 0.06)))], thin * 0.9, { sides: 3 });
  });
}
