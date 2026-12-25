/** What a style does to the shapes. Plain numbers, so a worker can do it. */
import * as MATHS from "../maths/index.ts";
import { keepAreas } from "./areas.ts";
import { toCartoon } from "./cartoon.ts";
import { toCells } from "./cells.ts";
import { creases } from "./folds.ts";
import { flatNormals, formAreas, sizeOf as longest } from "./form.ts";
import { boundsOf, type Part } from "./mesh.ts";
import { paintForm, type PaintWish } from "./paint.ts";
import { reshapeRig, type Rig, type Triple } from "./rig.ts";
import { sew } from "./sewing.ts";
import type { Style } from "./styles.ts";

/** Where a style brings a point of an object of this size. */
function moverOf({ width, height, wobble }: Style["shape"], size: number): (x: number, y: number, z: number) => Triple {
  const amount = wobble * size;
  const f = (Math.PI * 2 * 2.2) / size;
  return (x, y, z) => {
    // Fades out at the ground, so the object keeps standing on it.
    const lift = Math.min(Math.max(y / (size * 0.15), 0), 1);
    return [x * width + Math.sin(y * f + z * f * 0.7) * amount * lift, y * height, z * width + Math.sin(y * f * 0.9 + x * f * 0.6 + 2) * amount * lift];
  };
}
function sizeOf(parts: Part[]): number {
  const { x, y, z } = boundsOf(parts).getSize(new MATHS.Vector3());
  return Math.max(x, y, z);
}
/** The bones go where the style brings the points around them. Call it before the parts get their style. */
export function shapeRig(rig: Rig, parts: Part[], { shape }: Style): Rig {
  const move = moverOf(shape, sizeOf(parts));
  return reshapeRig(rig, ([x, y, z]) => move(x, y, z), [shape.width, shape.height, shape.width]);
}

function reshape(parts: Part[], shape: Style["shape"], size: number): void {
  const { width, height, wobble } = shape;
  if (width === 1 && height === 1 && wobble === 0) return;
  const move = moverOf(shape, size);
  for (const { position, normal } of parts) {
    for (let i = 0; i < position.length; i += 3) {
      position.set(move(position[i]!, position[i + 1]!, position[i + 2]!), i);
      const [a, b, c] = [normal[i]! / width, normal[i + 1]! / height, normal[i + 2]! / width];
      const length = Math.hypot(a, b, c) || 1;
      normal.set([a / length, b / length, c / length], i);
    }
  }
}

/** What a style does with the form before the mesh becomes lighter. A cartoon form for bones comes from the generator alone. */
export function formStyle(parts: Part[], style: Style, isRigged: boolean, isBody: (part: Part) => boolean): Part[] {
  const size = parts.some(({ marks }) => marks) ? longest(parts) : 0;
  const own = formAreas(size > 0 ? parts.map((part) => keepAreas(part, size)) : parts, isRigged ? { ...style, form: 0 } : style, isBody);
  return isRigged ? own : toCartoon(own, style, isBody);
}

/** Thin lines in a face, and on everything that moves. */
const lineOf = ({ bones, material }: Part) => (/eye|brow|lash|lip|mouth|nose|teeth|tongue|whisker/i.test(material.name) ? 0.3 : bones ? 0.65 : 1);
/** An inverted hull: outline as geometry, so it stays steady when the camera moves. */
function outline(part: Part, thickness: number): Float32Array {
  const { position, normal } = part;
  const key = (i: number) => `${Math.round(position[i]! * 1e4)},${Math.round(position[i + 1]! * 1e4)},${Math.round(position[i + 2]! * 1e4)}`;
  const sums = new Map<string, MATHS.Vector3>();
  const n = new MATHS.Vector3();
  for (let i = 0; i < position.length; i += 3) {
    const sum = sums.get(key(i)) ?? new MATHS.Vector3();
    sums.set(key(i), sum.add(n.fromArray(normal, i)));
  }
  const hull = new Float32Array(position.length);
  for (let i = 0; i < position.length; i += 3) {
    n.copy(sums.get(key(i))!).normalize();
    hull.set([position[i]! + n.x * thickness, position[i + 1]! + n.y * thickness, position[i + 2]! + n.z * thickness], i);
  }
  return hull;
}

/** Whether a style leaves every part as it was built, wherever it stands. Then the same part has the same shape in every object. */
export const keepsShapes = ({ shape, cells, brush, palette, sewing, few, asks, faceted, outline: line, creases: lines }: Style) =>
  shape.width === 1 && shape.height === 1 && shape.wobble === 0 && !cells && !brush && !palette && !sewing && !few && !asks && !faceted && line === 0 && !lines;

/** A part in its final shape, with the lines that the style adds. Plain arrays, so a worker can make it. */
export interface Shape extends Part {
  hull: Float32Array | null;
  creases: Float32Array | null;
}

/** What the kit knows about the surface of a part. */
export type PartLook = PaintWish & { metresOf(part: Part): number; threadOf(color: string): MATHS.Material };
/** Applies everything about a style that a generator does not have to know. Without a `look` only the form changes, which is enough for checks. */
export function shapeParts(parts: Part[], style: Style, look?: PartLook): Shape[] {
  const size = sizeOf(parts);
  reshape(parts, style.shape, size);
  let shaped = style.cells ? toCells(parts, style.cells.count, style.cells.studs, look?.metresOf) : parts;
  if (style.faceted && !style.cells) for (const part of shaped) part.normal = flatNormals(part.position);
  if (style.brush && look) shaped = paintForm(shaped, style.brush, { ...look, bare: look.bare || style.cells !== null, plain: style.color.plain ?? false, palette: style.palette });
  if (style.sewing && look) {
    const extra = sew(shaped.filter((part) => !look.isPlain(part)), style.sewing, size, look.threadOf(style.sewing.color));
    if (extra) shaped = [...shaped, extra];
  }
  return shaped.map((part) => ({
    ...part,
    hull: style.outline > 0 ? outline(part, style.outline * size * lineOf(part)) : null,
    creases: style.creases ? creases(part.position) : null,
  }));
}
