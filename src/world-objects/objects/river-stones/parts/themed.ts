/** What a theme lays round the largest stone, or against the pile. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin } from "../../../kit/shape.ts";
import type { Heights } from "./settle.ts";
import type { Stone } from "./stone.ts";

/** A closed way over the skin of a stone, in the plane of its up direction and `angle`. */
function loop(stone: Stone, angle: number, lift: number, count: number): { path: MATHS.Vector3[]; top: MATHS.Vector3; up: MATHS.Vector3 } {
  const side = new MATHS.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const place = (turn: number) => {
    const { point, normal } = stone.skinAt(new MATHS.Vector3(0, Math.cos(turn) * stone.axes.y, 0).addScaledVector(side, Math.sin(turn) * stone.axes.x));
    const at = point.addScaledVector(normal, lift).add(stone.at);
    return { at: at.setY(Math.max(at.y, lift)), normal };
  };
  const path = Array.from({ length: count + 1 }, (_, i) => place(((i % count) / count) * Math.PI * 2).at);
  const { at, normal } = place(0);
  return { path, top: at, up: normal };
}

/** Straw rope tied crosswise, as on the stone that closes a garden path in Japan. */
export function addRope(skin: Skin, stone: Stone, amount: number, detail: number, rng: Rng): void {
  const thick = Math.max(stone.looks.half * (0.045 + 0.03 * amount), 0.003) * (detail < 0.4 ? 1.5 : 1);
  const [count, sides] = [Math.max(Math.round(26 * detail), 10), detail > 0.5 ? 6 : 4];
  const turn = rng.range(0, 6.28);
  let top = { top: new MATHS.Vector3(), up: new MATHS.Vector3(0, 1, 0) };
  for (const k of [0, 1]) {
    const way = loop(stone, turn + (k * Math.PI) / 2, thick * (0.7 + k * 0.75), count);
    skin.tube(way.path, thick, { sides, crease: 80, ends: [false, false], up: new MATHS.Vector3(0.3, 0.2, 1), shift: [k * 0.3, 0] });
    top = way;
  }
  skin.lathe(top.top.clone().addScaledVector(top.up, -thick), top.up, [[thick * 1.2, 0], [thick * 2.1, thick * 0.9], [thick * 1.9, thick * 2], [thick * 0.8, thick * 2.9]], { sides: sides + 3, crease: 80 });
}

/** A steel strap with a lifting ring, for a stone that is moved by a crane. */
export function addStrap(skin: Skin, stone: Stone, amount: number, detail: number, rng: Rng): void {
  const wide = stone.looks.half * (0.16 + 0.1 * amount);
  const thin = wide * 0.13;
  const count = Math.max(Math.round(30 * detail), 10);
  const { path, top, up } = loop(stone, rng.range(0, 6.28), thin * 0.6, count);
  const rings = path.map((at, i) => {
    const along = path[(i + 1) % count]!.clone().sub(path[(i + count - 1) % count]!).normalize();
    const { normal } = stone.skinAt(at.clone().sub(stone.at));
    const side = normal.clone().cross(along).normalize();
    const out = along.clone().cross(side);
    return ([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const).map(([x, y]) => at.clone().addScaledVector(side, x * wide).addScaledVector(out, y * thin));
  });
  rings[count] = rings[0]!.map((p) => p.clone());
  skin.loft(rings, { ends: [false, false], crease: 45 });
  const sides = detail > 0.5 ? 12 : 6;
  skin.lathe(top.clone().addScaledVector(up, -thin), up, [[wide * 0.34, 0], [wide * 0.34, thin * 3], [wide * 0.28, thin * 3.8], [wide * 0.12, thin * 4]], { sides, crease: 40 });
  const middle = top.clone().addScaledVector(up, wide * 0.72);
  const ring = Array.from({ length: sides + 1 }, (_, i) => middle.clone().addScaledVector(up, Math.cos(((i % sides) / sides) * 6.2832) * wide * 0.4).add(new MATHS.Vector3(Math.sin(((i % sides) / sides) * 6.2832) * wide * 0.4, 0, 0)));
  skin.tube(ring, wide * 0.08, { sides: detail > 0.5 ? 8 : 4, ends: [false, false], up: new MATHS.Vector3(0, 0, 1), crease: 80 });
}

/** Driftwood that the last flood left against the stones. */
export function addDriftwood(skin: Skin, stones: readonly Stone[], heights: Heights, { reach, amount, detail }: { reach: number; amount: number; detail: number }, rng: Rng): void {
  const [first] = stones as [Stone];
  for (let i = 0; i < 1 + Math.round(amount * 2); i++) {
    const own = rng.fork(`wood ${i}`);
    const thick = first.looks.half * own.range(0.09, 0.16);
    const angle = own.range(0, 6.28);
    const way = new MATHS.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const target = stones[i % stones.length]!.at.clone().setY(0);
    let far = reach * 2;
    while (far > heights.cell * 3 && heights.at(target.x + way.x * far, target.z + way.z * far) === 0) far -= heights.cell;
    const length = Math.min(first.looks.half * own.range(2, 2.8), far + first.looks.half * 1.5);
    const from = target.clone().addScaledVector(way, far + length * 0.35).setY(thick * 0.35);
    // It leans on the first thing that it meets.
    let slope = 0;
    for (let d = heights.cell; d < length; d += heights.cell) slope = Math.max(slope, heights.at(from.x - way.x * d, from.z - way.z * d) / Math.max(d, 1e-3));
    from.y = thick * (0.1 - 0.5 * Math.min(slope, 1));
    const steps = Math.max(Math.round(7 * detail), 3);
    const across = new MATHS.Vector3(-way.z, 0, way.x);
    const [flat, bend] = [length / Math.hypot(1, slope), own.range(-0.06, 0.06) * length];
    const path = Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps;
      return from.clone().addScaledVector(way, -flat * t).addScaledVector(across, Math.sin(t * 3.1) * bend).add(new MATHS.Vector3(0, slope * flat * t, 0));
    });
    skin.tube(path, (t) => thick * (1 - 0.55 * t), { sides: detail > 0.5 ? 9 : 5, crease: 70, shape: (t, a) => 1 + 0.14 * Math.cos(a * 2 + t * 5 + i), shift: [i * 0.37, i * 0.21] });
  }
}
