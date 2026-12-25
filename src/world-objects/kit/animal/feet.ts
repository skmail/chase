/** What an animal stands on. Each kind of foot has its own form, and all of them begin at the coronet of a leg. */
import type { Rng } from "../rng.ts";
import type { Skin, Tint } from "../shape.ts";
import { addPaw } from "./paw.ts";
import { mix, vec } from "./skin.ts";
import type { Animal, FootShape, Leg } from "./species.ts";

type AddFoot = (horn: Skin, leg: Leg, animal: Animal, detail: number, exaggeration: number, rng: Rng) => void;

/** A hoof is a slanted horn wall: long at the toe, short and nearly upright at the heel, flat below. */
function addHoof(horn: Skin, { coronet, tip, isFront, shape }: Leg, { build, scale }: Animal, detail: number, exaggeration: number, rng: Rng): void {
  const sides = Math.max(Math.round(28 * detail), 7);
  const thick = build.legThickness * (1 + exaggeration * 0.3);
  const [fore, up] = [vec(Math.cos(tip), Math.sin(tip)), vec(-Math.sin(tip), Math.cos(tip))];
  const rows = detail < 0.35 ? shape.foot.rows.filter((_, i) => i !== 0 && i !== 2) : shape.foot.rows;
  const rings = rows.map(([y, toe, heel, half], i) => {
    const low = i / (rows.length - 1);
    const size = thick * mix(1, build.footSize * thick ** -0.25, low) * scale;
    return Array.from({ length: sides }, (_, j) => {
      const angle = (j / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      // The heel is open in the middle, so the back is nearly straight.
      const back = c < 0 ? -(Math.abs(c) ** 0.7) * heel : c * toe;
      const height = y * scale + (i > 0 && low < 0.9 ? c * -0.004 * scale : 0);
      return coronet.clone().addScaledVector(fore, back * size).addScaledVector(up, height).add(vec(0, 0, s * half * size * (isFront ? 1 : 0.94)));
    });
  });
  const worn = rng.range(0.9, 1.08);
  horn.loft(rings, { crease: 34, shift: [rng.range(0, 1), rng.range(0, 1)], tint: (_, t) => (t < 0.3 ? [worn * 1.12, worn * 1.1, worn * 1.06] : [worn, worn, worn]) });
}

/** Two claws. Each is flat on its inner side and round on the outer one, and their points turn towards each other. */
function addClaws(horn: Skin, { coronet, tip, joints, sections, shape }: Leg, { build, scale }: Animal, detail: number, exaggeration: number, rng: Rng): void {
  const sides = Math.max(Math.round(26 * detail), 7);
  const thick = build.legThickness * (1 + exaggeration * 0.3);
  const [fore, up] = [vec(Math.cos(tip), Math.sin(tip)), vec(-Math.sin(tip), Math.cos(tip))];
  const rows = detail < 0.35 ? shape.foot.rows.filter((_, i) => i !== 0 && i !== 2) : shape.foot.rows;
  const worn = rng.range(0.9, 1.08);
  const [r, g, b] = shape.foot.tint ?? [1, 1, 1];
  const tint = (t: number): Tint => (t < 0.3 ? [r * worn * 1.14, g * worn * 1.11, b * worn * 1.06] : [r * worn, g * worn, b * worn]);
  for (const outer of [1, -1]) {
    const longer = outer * Math.sign(coronet.z) > 0 ? 1.03 : 0.97;
    const rings = rows.map(([y, toe, heel, half], i) => {
      const low = i / (rows.length - 1);
      const size = thick * mix(1, build.footSize * thick ** -0.25, low) * scale;
      // The claws part more and more on the way down.
      const inner = mix(0.035, 0.11, low);
      return Array.from({ length: sides }, (_, j) => {
        const angle = (j / sides) * Math.PI * 2;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const long = c < 0 ? -(Math.abs(c) ** 0.8) * heel : c ** 0.92 * toe * longer;
        const across = s * outer > 0 ? mix(0.5, 1 - 0.16 * Math.max(c, 0) ** 2, Math.abs(s) ** 0.85) : mix(0.5, inner + 0.12 * Math.max(-c, 0) ** 2, Math.abs(s) ** 0.6);
        const point = across - 0.2 * Math.max(c, 0) ** 3 * low;
        const height = y * scale + (i > 0 && low < 0.9 ? c * -0.005 * scale : 0);
        return coronet.clone().addScaledVector(fore, long * size).addScaledVector(up, height).add(vec(0, 0, outer * point * half * size));
      });
    });
    horn.loft(rings, { crease: 40, shift: [rng.range(0, 1), rng.range(0, 1)], tint: (_, t) => tint(t) });
  }
  if (detail < 0.35) return;
  // The small claws hang behind the fetlock.
  const fetlock = sections.findIndex(({ along }) => along > 2.4);
  const { at, fore: ahead, back, half } = sections[fetlock]!;
  const way = coronet.clone().sub(joints[2]).normalize();
  for (const outer of [1, -1]) {
    const size = (shape.foot.small ?? 0.0135) * scale * thick;
    // On a thick leg they would grow into each other.
    const root = at.clone().addScaledVector(ahead, -back * 0.72).add(vec(0, 0, outer * (thick > 1.5 ? Math.max(half * 0.5, size * 1.08) : half * 0.5)));
    const out = ahead.clone().multiplyScalar(-1).add(vec(0, 0, outer * 0.25)).normalize();
    const path = [-0.4, 0, 0.4, 0.8, 1.15, 1.4, 1.6].map((t) => root.clone().addScaledVector(out, size * (0.3 + 0.75 * Math.sin(Math.max(t, 0) * 1.1))).addScaledVector(way, size * t * 1.1));
    horn.tube(path, (t) => size * (0.75 + 0.3 * Math.sin(t * 2.6) - 0.62 * t ** 3), { sides: Math.max(Math.round(18 * detail), 5), tint: (_, t) => tint(t) });
  }
}

/** With one surface for all. `addPaw` itself takes the colour of the coat, and another surface for the claws. */
const addToes: AddFoot = (coat, leg, animal, detail, exaggeration, rng) => addPaw(coat, leg, animal, { detail, exaggeration, claws: coat, fur: [1, 1, 1], claw: [0.1, 0.1, 0.1] }, rng);

/** The nails of a pillar: broad and low, around the front of the sole. */
const addNails: AddFoot = (horn, { coronet, tip, shape }, { build, scale }, detail) => {
  const [, toe, , half] = shape.foot.rows.at(-1)!;
  const size = build.legThickness * scale;
  const [fore, up] = [vec(Math.cos(tip), Math.sin(tip)), vec(-Math.sin(tip), Math.cos(tip))];
  const sides = Math.max(Math.round(14 * detail), 6);
  // On a narrow sole they get smaller, so they stay apart.
  const apart = Math.hypot(toe * 0.93 * (1 - Math.cos(0.78)), half * 0.95 * Math.sin(0.78));
  const broad = Math.min(0.026, apart * 0.52);
  for (const angle of [-0.78, 0, 0.78]) {
    const out = fore.clone().multiplyScalar(Math.cos(angle)).add(vec(0, 0, Math.sin(angle)));
    const across = vec(0, 0, Math.cos(angle)).addScaledVector(fore, -Math.sin(angle));
    const middle = coronet.clone().addScaledVector(fore, Math.cos(angle) * toe * size * 0.93).add(vec(0, 0, Math.sin(angle) * half * size * 0.95)).addScaledVector(up, -0.036 * scale);
    // From the skin outwards, each ring a little smaller, and closed in front.
    const rings = [[-0.012, 1], [0.004, 1], [0.009, 0.8], [0.0115, 0.4]].map(([far, wide]) => Array.from({ length: sides }, (_, j) => {
      const turn = (j / sides) * Math.PI * 2;
      return middle.clone().addScaledVector(out, far! * size).addScaledVector(across, Math.cos(turn) * broad * wide! * size).addScaledVector(up, Math.sin(turn) * 0.019 * wide! * size);
    }));
    horn.loft(rings);
  }
};

const KINDS: Record<FootShape["kind"], AddFoot> = { hoof: addHoof, cloven: addClaws, paw: addToes, round: addNails };

export const addFoot: AddFoot = (horn, leg, ...rest) => KINDS[leg.shape.foot.kind](horn, leg, ...rest);
