/** One drawn plant as a generator of its own, so the many plants of a patch are copies of a few with `use()`. */
import * as MATHS from "../../../maths/index.ts";
import { choice, color, defineGenerator, num, type BuildContext } from "../../../kit/contract.ts";
import { Skin } from "../../../kit/shape.ts";
import { headTexture, leafTexture, plainTexture } from "../textures/leaf.ts";
import { stemTexture, velvetTexture } from "../textures/stem.ts";
import { KIND_NAMES, KINDS, leafLength, leafWidth, stemMetres, type KindName, type Look } from "./kinds.ts";
import { addReed, type Bodies, type Make } from "./plant.ts";
import { clamp } from "./strap.ts";

export interface Paint extends Look {
  tips: number;
  leaf: string;
  stem: string;
  head: string;
  straw: string;
}
/** Side of a picture, in steps, so plants of nearly the same size share it. */
const round = (metres: number) => Math.round(clamp(metres, 0.03, 4) * 200) / 200;
const aged = (green: string, straw: string, age: number) => `#${new MATHS.Color(green).lerp(new MATHS.Color(straw), clamp(age * 1.05)).getHexString()}`;

export function bodiesOf(paint: Paint, { style }: Pick<BuildContext, "style">): { bodies: Bodies; make: Make } {
  // A long leaf is a narrow strip: the picture lies between its length and its width.
  const kind = KINDS[paint.kind];
  const metres = round(Math.sqrt(leafLength(paint) * leafWidth(paint) * 9 * (1 + style.exaggeration * 0.7)));
  const headMetres = round(paint.height * kind.headLong * Math.sqrt(4 * (kind.head === "umbrella" ? 0.6 : Math.max(kind.headWide, 0.25))));
  return {
    bodies: { leaves: new Skin(), stems: new Skin(), heads: new Skin(), cobs: new Skin() },
    make: { look: paint, metres, headMetres, detail: style.detail, fat: style.exaggeration * 0.7, isPicture: style.strands },
  };
}

export function meshesOf({ leaves, stems, heads, cobs }: Bodies, { metres, headMetres, isPicture }: Make, paint: Paint, surface: BuildContext["surface"]): MATHS.Group {
  const group = new MATHS.Group();
  const kind = KINDS[paint.kind];
  const add = (skin: Skin, material: () => MATHS.Material) => {
    if (skin.triangles > 0) group.add(new MATHS.Mesh(skin.geometry(), material()));
  };
  const brown = new MATHS.Color(paint.head).getHex(MATHS.SRGBColorSpace);
  const part = (shift: number) => Math.round((((brown >> shift) & 255) / 255) * 100) / 100;
  const vars = { foot: kind.basal ? 0.85 : 0.34, tips: Math.round(clamp(paint.tips + paint.age * 0.3) * 20) / 20 };
  const green = aged(paint.leaf, paint.straw, paint.age);
  add(leaves, () => surface({ name: "reed leaf", color: green, doubleSided: true, texture: isPicture ? leafTexture(metres, vars) : plainTexture }));
  add(heads, () => surface({ name: "reed head", color: green, doubleSided: true, texture: headTexture(headMetres, { kind: KIND_NAMES.indexOf(paint.kind), red: part(16), green: part(8), blue: part(0) }) }));
  add(stems, () => surface({ name: "reed stem", color: aged(paint.stem, paint.straw, paint.age), texture: stemTexture(stemMetres(paint), kind.nodes) }));
  add(cobs, () => surface({ name: "cattail cob", color: paint.head, texture: velvetTexture }));
  return group;
}

export const plantCopy = defineGenerator({
  params: {
    kind: choice("Kind", "reed", KIND_NAMES), height: num("Height", 2, 0.2, 6, 0.01), leafLong: num("Length", 1, 0.3, 2, 0.01), leafWide: num("Width", 1, 0.3, 2.5, 0.01),
    bend: num("Bend", 0.5, 0, 1, 0.01), age: num("Age", 0, 0, 1, 0.01), windX: num("Wind x", 0, -1, 1, 0.001), windZ: num("Wind z", 0, -1, 1, 0.001), tips: num("Dry tips", 0.3, 0, 1, 0.01),
    leaf: color("Leaf", "#6c8a3a"), stem: color("Stem", "#8a9a4e"), head: color("Head", "#7a5a3c"), straw: color("Straw", "#b99d63"),
    hasHead: num("Head", 0, 0, 1, 1), leafy: num("Leaves", 1, 0.2, 1, 0.01), snap: num("Broken at", 0, 0, 1, 0.01), splay: num("Lean", 0, 0, 1, 0.01), tall: num("Part of the height", 1, 0.3, 1.2, 0.01),
  },
  presets: { one: {} },
  build(p, context) {
    const paint: Paint = { ...p, kind: p.kind as KindName };
    const { bodies, make } = bodiesOf(paint, context);
    // It leans to +x, and the patch turns it outwards.
    addReed(bodies, make, { root: new MATHS.Vector3(), tall: p.tall, lean: new MATHS.Vector3(p.splay, 0, 0), hasHead: p.hasHead > 0, leafy: p.leafy, snap: p.snap, lies: 0, fine: 0 }, context.rng);
    return meshesOf(bodies, make, paint, context.surface);
  },
});
