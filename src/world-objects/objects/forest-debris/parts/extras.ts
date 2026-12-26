/** Cushions of moss on the ground, mushrooms between the pieces, and what a theme lost here: a piece of chain or an old key. */
import { type BufferGeometry, Mesh, type Object3D } from "../../../maths/index.ts";
import type { BuildContext } from "../../../kit/contract.ts";
import { cloudAt } from "../../../kit/soil.ts";
import mushroom from "../../mushroom/generator.ts";
import chain from "../../chain/generator.ts";
import key from "../../key-ring/generator.ts";
import { Form, mix, scaled, type V3, v3 } from "./form.ts";
import { type Pile, type Places, shareOf } from "./pile.ts";
import { type Spec, steps } from "./spec.ts";
import { addShoots, type Skins } from "./timber.ts";

/** Low domes with many small lumps. Their rim goes into the ground. */
export function addCushions(skins: Pick<Skins, "moss" | "leaf">, s: Spec, places: Places, pile: Pile): void {
  const [rows, around] = [steps(s.detail, 9, 3), steps(s.detail, 30, 7)];
  for (let i = 0; i < s.cushions; i++) {
    const rng = s.rng.fork(`cushion ${i}`);
    const radius = 0.038 * s.size * rng.range(0.55, 1.5);
    const spot = places.open(rng, radius * 1.2, { share: shareOf(s.cushions), high: 0.0005 });
    if (!spot) continue;
    const { x, z } = spot;
    const high = Math.min(radius * rng.range(0.38, 0.62), s.mossThick * 5 + 0.008);
    const [a, b, c] = [rng.range(0, 6), rng.range(0, 6), rng.range(0, 90)];
    const form = new Form();
    const shape = (angle: number) => 1 + 0.17 * Math.sin(angle * 2 + a) + 0.1 * Math.sin(angle * 3 + b);
    const tone = rng.range(0.86, 1.14);
    const arcs = Array.from({ length: around }, () => 0);
    const point = (r: number, k: number) => {
      const t = r / rows;
      const angle = (k / around) * Math.PI * 2;
      const [dx, dz] = [Math.cos(angle) * t * radius * shape(angle), Math.sin(angle) * t * radius * shape(angle)];
      const lump = cloudAt((x + dx) * 105 + c, 0, (z + dz) * 105) * 0.6 + cloudAt((x + dx) * 230 + c, 3, (z + dz) * 230) * 0.4;
      const y = (high + 0.005) * Math.sqrt(Math.max(1 - t * t, 0)) * mix(0.72, 1.2, lump) - 0.005;
      const light = tone * mix(0.6, 1.2, lump) * mix(1, 0.86, t ** 3);
      const at = v3(x + dx, y, z + dz);
      // The drawing goes down the sides with its real size.
      const before = r > 0 ? form.points[r === 1 ? 0 : (r - 2) * around + k + 1]! : at;
      arcs[k] = r === 0 ? 0 : arcs[k]! + at.distanceTo(before);
      return form.point(at, x + Math.cos(angle) * arcs[k]!, z + Math.sin(angle) * arcs[k]!, scaled([1.04, 1, 0.9], light));
    };
    const top = point(0, 0);
    const rings = Array.from({ length: rows }, (_, r) => Array.from({ length: around }, (_, k) => point(r + 1, k)));
    for (let k = 0; k < around; k++) {
      const n = (k + 1) % around;
      form.face(top, rings[0]![n]!, rings[0]![k]!);
      for (let r = 0; r + 1 < rows; r++) form.quad(rings[r]![k]!, rings[r]![n]!, rings[r + 1]![n]!, rings[r + 1]![k]!);
    }
    form.addTo(skins.moss);
    addShoots(skins.leaf, form, s, rng.fork("shoots"));
    for (let k = 0; k < form.triangles.length; k += 3) pile.addFace(form.points[form.triangles[k]!]!, form.points[form.triangles[k + 1]!]!, form.points[form.triangles[k + 2]!]!, 1);
  }
}

/** Gives a triangle its drawing in real size where the lighter mesh of a small thing stretched it. */
function unstretch({ attributes: { position, uv } }: BufferGeometry, i: number): void {
  const [a, b, c] = [0, 1, 2].map((k) => v3(position!.getX(i + k), position!.getY(i + k), position!.getZ(i + k))) as [V3, V3, V3];
  const [u, v] = [uv!.getX(i), uv!.getY(i)];
  const [along, other] = [b.sub(a), c.sub(a)];
  const real = along.clone().cross(other).length();
  const mapped = Math.abs((uv!.getX(i + 1) - u) * (uv!.getY(i + 2) - v) - (uv!.getX(i + 2) - u) * (uv!.getY(i + 1) - v));
  if (real < 1e-14 || (mapped > real / 3 && mapped < real * 3)) return;
  const long = along.length();
  uv!.setXY(i + 1, u + long, v);
  uv!.setXY(i + 2, u + other.dot(along) / long, v + real / long);
}

/** The object in another size. Its drawing stays in metres. */
function resized(made: Object3D, size: number): Object3D {
  made.scale.setScalar(size);
  made.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    const own: BufferGeometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    for (let i = 0; i < own.attributes.position!.count; i += 3) unstretch(own, i);
    const { uv } = own.attributes;
    for (let i = 0; i < uv!.count; i++) uv!.setXY(i, uv!.getX(i) * size, uv!.getY(i) * size);
    part.geometry = own;
  });
  return made;
}

/** Small brown mushrooms, each in soil or litter beside the wood. */
export function mushroomsOf(s: Spec, places: Places, { use }: BuildContext): Object3D[] {
  return Array.from({ length: Math.round(s.mushrooms) }, (_, i) => i).flatMap((i) => {
    const rng = s.rng.fork(`mushroom ${i}`);
    const spot = places.open(rng, 0.02 * s.size, { share: shareOf(s.mushrooms) * 0.9, high: 0.012 });
    if (!spot) return [];
    const settings = {
      height: 0.075, capWidth: 0.42, opening: rng.pick([0.42, 0.55]), capTall: 0.85, peak: 0.3, flesh: 0.1, roll: -0.12, waves: 0.06, pleats: 0.3, gills: 26, gillDepth: 0.4, stemThick: 0.045, taper: 0.2,
      bulb: 0, bend: 0.4, ribs: 0, bands: 0, ring: 0, warts: 0, fade: 0.7, skin: "#8a5a34", edge: "#c4a47c", gill: "#d8c9ac", stem: "#c9b391",
    };
    const made = resized(use(mushroom, settings, 1 + (i % 3), 0.7), s.size * rng.range(0.5, 0.95));
    made.rotation.set(rng.range(-0.12, 0.12), rng.range(0, 6.3), rng.range(-0.12, 0.12));
    made.position.set(spot.x, -0.006, spot.z);
    return [made];
  });
}

/** Small lost things of a theme, half sunk between the pieces. */
export function lostThings(s: Spec, places: Places, { use, theme }: BuildContext): Object3D[] {
  const found: Object3D[] = [];
  const lay = (made: Object3D, name: string, size: number) => {
    const rng = s.rng.fork(name);
    const { x, z } = places.open(rng, 0.09 * size, { share: 0.7, high: 0.003 }) ?? places.free(rng, 0.09 * size, 0.7, 24);
    resized(made, size);
    made.rotation.y = rng.range(0, 6.3);
    made.position.set(x, -0.0015, z);
    found.push(made);
  };
  if (theme.machinery > 0.05) lay(use(chain, { form: "on the ground", length: mix(0.7, 1.2, theme.machinery), link: 0.034, wire: 0.11, heap: 0.7, start: "nothing", rust: 0.85, wear: 0.6 }, 3, 1), "chain", 0.8);
  if (theme.ornament > 0.05) lay(use(key, { length: 0.11, rust: 0.6, uneven: 0.6 }, 2, 1), "key", 1);
  return found;
}
