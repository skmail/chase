import * as MATHS from "../../../maths/index.ts";
import { lerp, type Limb } from "./growth.ts";
import type { Mesh } from "./mesh.ts";

const SIDES = [18, 9, 5, 3];

/** Sides and rings of a trunk, a branch and a side branch, when the thinner ones are in the pictures of the twigs. */
const LIGHT = [[[14, 14], [6, 6], [3, 4]], [[10, 10], [5, 5], [3, 3]], [[6, 8], [3, 3], [3, 2]]] as const;
const trianglesOf = (limbs: readonly Limb[], table: (typeof LIGHT)[number]) =>
  limbs.reduce((sum, { order }) => sum + table[order < 0 ? 1 : Math.min(order, 2)]!.reduce((sides, rings) => sides * (rings - 1) * 2, 1), 0);

/** The same limbs with only the corners that show in the outline. */
export function addLightWood(limbs: readonly Limb[], budget: number, out: Mesh): void {
  const table = LIGHT.find((one) => trianglesOf(limbs, one) <= budget) ?? LIGHT[2];
  for (const [i, { path, radii: thick, order }] of limbs.entries()) {
    const [sides, rings] = table[order < 0 ? 1 : Math.min(order, 2)]!;
    const count = Math.min(rings, path.length);
    const picks = Array.from({ length: count }, (_, k) => Math.round((k / (count - 1)) * (path.length - 1)));
    const radii = picks.map((at) => thick[at]!);
    if (order === 0) radii[radii.length - 1]! *= 0.6;
    addTube(picks.map((at) => path[at]!), radii, sides, out, { isClosed: order === 0, turn: i * 2.4 });
  }
}

/** One tapered tube per limb. It starts inside the limb that carries it. */
export function addWood(limbs: readonly Limb[], detail: number, out: Mesh): void {
  for (const { path: all, radii: thick, order } of limbs) {
    const rank = Math.max(order, 0);
    const sides = Math.max(3, Math.round(SIDES[Math.min(order < 0 ? 1 : rank, 3)]! * lerp(0.45, 1, detail)));
    const wanted = rank === 0 ? all.length : Math.max(3, Math.round((rank === 1 || order < 0 ? 9 : 5) * lerp(0.5, 1, detail)));
    const picks = all.length <= wanted ? all.map((_, i) => i) : Array.from({ length: wanted }, (_, i) => Math.round((i / (wanted - 1)) * (all.length - 1)));
    const path = picks.map((i) => all[i]!);
    const radii = picks.map((i) => thick[i]!);
    if (rank === 0) radii[radii.length - 1]! *= 0.6;
    addTube(path, radii, sides, out);
  }
}

function addTube(path: readonly MATHS.Vector3[], radii: readonly number[], sides: number, out: Mesh, { isClosed = true, turn = 0 } = {}): void {
  const side = new MATHS.Vector3(1, 0, 0);
  let length = 0;
  // One texture width for the whole limb keeps the bark straight. Only a very thin or thick place gets its own.
  const mean = radii.reduce((sum, r) => sum + r, 0) / radii.length;
  const rings = path.map((at, i) => {
    const along = path[Math.min(i + 1, path.length - 1)]!.clone().sub(path[Math.max(i - 1, 0)]!).normalize();
    side.addScaledVector(along, -side.dot(along));
    if (side.lengthSq() < 1e-6) side.set(along.z, along.x, along.y).cross(along);
    side.normalize();
    const other = along.clone().cross(side);
    if (i > 0) length += at.distanceTo(path[i - 1]!);
    const radius = radii[i]!;
    const points = Array.from({ length: sides + 1 }, (_, k) => {
      const angle = turn + ((k % sides) / sides) * Math.PI * 2;
      const normal = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(other, Math.sin(angle));
      return { p: at.clone().addScaledVector(normal, radius), n: normal, u: (k / sides - 0.5) * Math.PI * 2 * Math.min(Math.max(mean, radius / 2.5), radius * 2.5) };
    });
    return { points, v: length, along };
  });
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let k = 0; k < sides; k++) {
      const [low, high] = [rings[r]!, rings[r + 1]!];
      const [a, b, c, d] = [low.points[k]!, low.points[k + 1]!, high.points[k + 1]!, high.points[k]!];
      for (const [point, v] of [[a, low.v], [b, low.v], [c, high.v], [a, low.v], [c, high.v], [d, high.v]] as const) out.corner(point.p, point.n, point.u, v, 1);
    }
  }
  if (!isClosed) return;
  const last = rings.at(-1)!;
  const middle = path.at(-1)!.clone().addScaledVector(last.along, radii.at(-1)! * 0.5);
  for (let k = 0; k < sides; k++) {
    const [a, b] = [last.points[k]!, last.points[k + 1]!];
    out.corner(a.p, a.n, a.u, last.v, 1);
    out.corner(b.p, b.n, b.u, last.v, 1);
    out.corner(middle, last.along, (a.u + b.u) / 2, last.v + radii.at(-1)!, 1);
  }
}
