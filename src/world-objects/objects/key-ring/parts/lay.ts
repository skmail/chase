import * as MATHS from "../../../maths/index.ts";
import { mergeGeometries } from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { circle, clamp, type Flat, type Make, mix, Piece, type Role, TAU, wire } from "./forms.ts";

type Shape = [Role, MATHS.BufferGeometry];
export type Solid = Map<Role, MATHS.BufferGeometry[]>;
const add = (solid: Solid, shapes: readonly Shape[], place: MATHS.Matrix4) => {
  for (const [role, geometry] of shapes) solid.set(role, [...(solid.get(role) ?? []), geometry.applyMatrix4(place)]);
};

/** The forms of one piece, bent and uneven as an old key is. */
export function shapesOf(piece: Piece, length: number, { bent, uneven }: { bent: number; uneven: number }, rng: Rng): Shape[] {
  const side = rng.chance(0.5) ? 1 : -1;
  const [p, q] = [rng.range(0, TAU), rng.range(0, TAU)];
  const wave = uneven * length * 0.007;
  const [f, g] = [TAU / (length * 0.55), TAU / (length * 0.31)];
  // How far a point moves across the key and out of its plane, and how fast that changes along it.
  const x = (y: number) => [wave * Math.sin(y * f + p) + bent * 0.05 * length * (y / length) ** 2, wave * f * Math.cos(y * f + p) + (bent * 0.1 * y) / length] as const;
  const z = (y: number) => [side * bent * 0.16 * length * (y / length - 0.4) ** 2 + wave * 0.6 * Math.sin(y * g + q), side * bent * 0.32 * (y / length - 0.4) + wave * 0.6 * g * Math.cos(y * g + q)] as const;
  return [...piece.skins].filter(([, skin]) => skin.triangles > 0).map(([role, skin]): Shape => {
    const geometry = skin.geometry();
    if (bent + uneven < 0.001) return [role, geometry];
    const { position, normal } = geometry.attributes as { position: MATHS.BufferAttribute; normal: MATHS.BufferAttribute };
    const n = new MATHS.Vector3();
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      const [[dx, sx], [dz, sz]] = [x(y), z(y)];
      position.setX(i, position.getX(i) + dx);
      position.setZ(i, position.getZ(i) + dz);
      n.fromBufferAttribute(normal, i);
      n.y -= n.x * sx + n.z * sz;
      n.normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
    return [role, geometry];
  });
}

/** Some hundred points of the forms, enough to know how it lies. */
function pointsOf(shapes: readonly Shape[], most = 1500): MATHS.Vector3[] {
  const total = shapes.reduce((sum, [, geometry]) => sum + geometry.attributes.position!.count, 0);
  const step = Math.max(1, Math.floor(total / most));
  return shapes.flatMap(([, geometry]) => {
    const { position } = geometry.attributes as { position: MATHS.BufferAttribute };
    return Array.from({ length: Math.floor(position.count / step) }, (_, i) => new MATHS.Vector3().fromBufferAttribute(position, i * step));
  });
}
const AXES = { x: new MATHS.Vector3(1, 0, 0), y: new MATHS.Vector3(0, 1, 0), z: new MATHS.Vector3(0, 0, 1) };
const turn = (axis: keyof typeof AXES, angle: number) => new MATHS.Matrix4().makeRotationAxis(AXES[axis], angle);

/** One thing alone: it lies as its weight wants, or stands on its tip. */
export function layAlone(solid: Solid, shapes: readonly Shape[], stand: number): void {
  const points = pointsOf(shapes);
  // The bow is the heavy end.
  const middle = points.reduce((most, { y }) => Math.max(most, y), 0) * 0.68;
  // It rests on the line below all points that is highest under its middle.
  const under = (slope: number) => points.reduce((low, { y, z }) => Math.min(low, z - slope * (y - middle)), Infinity);
  let [a, b] = [-0.5, 0.5];
  for (let i = 0; i < 24; i++) {
    const [p, q] = [a + (b - a) / 3, b - (b - a) / 3];
    if (under(p) < under(q)) a = p;
    else b = q;
  }
  const lean = -Math.atan((a + b) / 2) * (1 - stand);
  const flat = new MATHS.Matrix4().makeBasis(AXES.z, AXES.x, AXES.y);
  const up = (stand * Math.PI) / 2;
  add(solid, shapes, turn("y", up).multiply(turn("z", up)).multiply(flat).multiply(turn("x", lean)));
}

export interface Hung {
  piece: Piece;
  shapes: Shape[];
}
/** How far a flat thing rolls when a wire of radius `wire` goes through its hole. */
function rollOf({ hole }: Piece, wire: number): number {
  for (let roll = 0.12; roll < 1.05; roll += 0.02) if (hole.r * Math.sin(roll) * 0.97 >= hole.half * Math.cos(roll) + wire) return roll;
  return 1.05;
}
const threaded = ({ hole }: Piece, roll: number) => turn("y", roll).multiply(new MATHS.Matrix4().makeTranslation(-hole.x, -hole.y, 0));

/** Things on a ring: they lie in a fan, each one rolled as far as the wire in its hole asks. */
export function layOnRing(solid: Solid, hung: readonly Hung[], { size, length, isSplit }: { size: number; length: number; isSplit: boolean }, make: Make, rng: Rng): void {
  const holes = hung.map(({ piece }) => piece.hole);
  const least = Math.min(...holes.map(({ r }) => r));
  const radius = Math.max(length * mix(0.15, 0.5, size), Math.max(...holes.map(({ r }) => r)) * 1.7);
  const thick = Math.min(radius * mix(0.08, 0.06, size) * (1 + make.fat * 0.5), least * (isSplit ? 0.2 : 0.36));
  const deep = isSplit ? thick * 1.95 : thick;
  const rolls = hung.map(({ piece }) => rollOf(piece, deep));
  // Rolled things lie on each other like cards, so the thicker they are, the wider the fan.
  const steps = holes.slice(1).map((hole, i) => {
    const need = ((hole.half + holes[i]!.half) * 1.05) / Math.sin(Math.min(rolls[i]!, rolls[i + 1]!)) / Math.max(radius - least, radius * 0.45);
    return clamp(need, 0.26, 0.9) * rng.range(1, 1.3);
  });
  const total = steps.reduce((sum, step) => sum + step, 0);
  const scale = Math.min(1, 5 / Math.max(total, 1e-6));
  const middle = Math.PI / 2;
  let angle = middle - (total * scale) / 2;
  const angles = [angle, ...steps.map((step) => (angle += step * scale))];
  const rolled = hung.map(({ piece, shapes }, i) => pointsOf(shapes, 900).map((point) => point.applyMatrix4(threaded(piece, rolls[i]!))));
  // The ring leans: it lies on the ground on its free side, and on the bows on the other.
  const share = (at: number) => (1 + Math.cos(at - middle)) / 2;
  const needs = rolled.map((points, i) => -points.reduce((low, { y, z }) => (y > -holes[i]!.r * 1.2 ? Math.min(low, z) : low), 0));
  const high = needs.reduce((most, need, i) => Math.max(most, (need - deep) / Math.max(share(angles[i]!), 0.4)), 0) + deep;
  const heightAt = (at: number) => mix(deep, high, share(at));

  hung.forEach(({ piece, shapes }, i) => {
    const [at, height] = [angles[i]!, heightAt(angles[i]!)];
    // The far end goes down until it lies on the ground.
    let pitch = -0.2;
    for (let next = -0.18; next < 0.9; next += 0.015) {
      const [s, c] = [Math.sin(next), Math.cos(next)];
      if (rolled[i]!.some(({ y, z }) => y * s + z * c + height < 0)) break;
      pitch = next;
    }
    const inward = new MATHS.Vector3(-Math.cos(at), 0, -Math.sin(at));
    const place = new MATHS.Matrix4().makeBasis(inward.clone().cross(AXES.y), inward, AXES.y).setPosition(-inward.x * radius, height, -inward.z * radius);
    add(solid, shapes, place.multiply(turn("x", pitch)).multiply(threaded(piece, rolls[i]!)));
  });

  const ring = new Piece([1, 1, 1], [0, 0]);
  const [near, far] = [new MATHS.Vector3(0, heightAt(middle), radius), new MATHS.Vector3(0, heightAt(middle + Math.PI), -radius)];
  const along = far.clone().sub(near);
  const loop = circle(0, 0, 1, make.rough ? 18 : 128).map(([x, y]): Flat => [x * radius, (y * along.length()) / 2]);
  for (const z of isSplit ? [-thick * 0.96, thick * 0.96] : [0]) wire(ring.of("ring"), loop, thick, thick, make.rough ? 5 : 32, { z });
  const back = along.normalize();
  add(solid, [["ring", ring.of("ring").geometry()]], new MATHS.Matrix4().makeBasis(AXES.x, back, AXES.x.clone().cross(back)).setPosition(near.add(far).multiplyScalar(0.5)));
}

/** One mesh for each material, standing on the ground around the origin. */
export function gathered(solid: Solid, materials: Record<Role, () => MATHS.Material>): MATHS.Group {
  const group = new MATHS.Group();
  for (const [role, geometries] of solid) group.add(new MATHS.Mesh(mergeGeometries(geometries), materials[role]()));
  const box = new MATHS.Box3().setFromObject(group);
  const middle = box.getCenter(new MATHS.Vector3());
  for (const mesh of group.children) mesh.position.set(-middle.x, -box.min.y, -middle.z);
  return group;
}
