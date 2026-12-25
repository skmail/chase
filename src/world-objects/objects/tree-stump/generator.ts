import * as MATHS from "../../maths/index.ts";
import { color, defineGenerator, num, type BuildContext } from "../../kit/contract.ts";
import type { Ground } from "../../kit/places.ts";
import { Skin } from "../../kit/shape.ts";
import anyTree from "../any-tree/generator.ts";
import { addBark, addMoss } from "./parts/cover.ts";
import { addBand, addFungi, shootsOf } from "./parts/extras.ts";
import { addFace, addSplinters } from "./parts/face.ts";
import { bodyOf, planOf, type Plan } from "./parts/form.ts";
import { clamp, lerp } from "./parts/sheet.ts";
import { mossTexture, softTexture } from "./textures/growth.ts";
import { cutTexture, fibreTexture } from "./textures/wood.ts";

/** For other things of raw wood, such as a log: surfaces through a grid of points, and the drawings. */
export { addSheet, clamp, coatOf, createField, flowOf, lerp, normalsOf, smooth, type Field, type Grid } from "./parts/sheet.ts";
export { cutTexture, fibreTexture, mossTexture, softTexture };

/** The bark of the shared trees. The width of its drawing follows the height of the tree. */
export function barkOf(use: BuildContext["use"], color: string, metres: number): MATHS.Material {
  const tree = use(anyTree, { ...anyTree.presets.dead, height: clamp(metres * 10, 0.7, 15), boughs: 3, forks: 0, bark: color });
  let bark: MATHS.Material | undefined;
  tree.traverse((node) => (bark ??= node instanceof MATHS.Mesh ? (node.material as MATHS.Material) : undefined));
  return bark!;
}

/** Sizes of the tile with the rings: it must be wider than the cut. */
export const ringTile = (width: number) => [0.3, 0.45, 0.65, 0.95, 1.3, 1.8].find((size) => size >= width * 1.04) ?? 1.8;

/** The largest free square on the flat part of the cut. */
function groundOf(plan: Plan): Ground[] {
  const { shape: s, R, pith, front } = plan;
  if (s.hollow > 0.05 || s.broken > 0.25 || s.tilt > 0.35 || s.wedge > 0.2) return [];
  const back = s.hinge > 0.03 ? 0.3 : 0;
  const at = new MATHS.Vector3(pith.x * 0.3 - Math.cos(front) * R * back, 0, pith.z * 0.3 - Math.sin(front) * R * back);
  const size = R * (back ? 0.8 : 1.15) * (1 - s.oval * 0.15);
  at.y = Math.max(...[-1, 0, 1].flatMap((x) => [-1, 0, 1].map((z) => plan.top(at.x + (x * size) / 2, at.z + (z * size) / 2)))) + 0.003;
  return [{ at, width: size, depth: size }];
}

export default defineGenerator({
  params: {
    height: num("Height", 0.5, 0.3, 1.2, 0.01),
    width: num("Thickness", 0.56, 0.25, 1.4, 0.01),
    oval: num("Oval", 0.3, 0, 1, 0.01),
    lumps: num("Uneven trunk", 0.5, 0, 1, 0.01),
    roots: num("Roots", 6, 3, 10, 1),
    rootLength: num("Root length / thickness", 1.15, 0, 1.8, 0.01),
    rootThick: num("Root strength", 1, 0.5, 1.6, 0.01),
    flare: num("Wide foot", 0.5, 0, 1, 0.01),
    fork: num("Roots divide", 0.4, 0, 1, 0.01),
    wander: num("Crooked roots", 0.5, 0, 1, 0.01),
    tilt: num("Slanting cut", 0.06, 0, 1, 0.01),
    hinge: num("Step of the saw cut", 0.35, 0, 1, 0.01),
    wedge: num("Axe wedge", 0, 0, 1, 0.01),
    broken: num("Broken by a storm", 0, 0, 1, 0.01),
    splinters: num("Splinters", 0.4, 0, 1, 0.01),
    cracks: num("Cracks", 0.35, 0, 1, 0.01),
    hollow: num("Hollow", 0, 0, 1, 0.01),
    hollowDepth: num("Depth of the hollow", 0.7, 0, 1, 0.01),
    breach: num("Open side", 0, 0, 1, 0.01),
    barkThick: num("Bark thickness", 0.02, 0.01, 0.04, 0.001),
    furrows: num("Bark: fine to coarse", 0.5, 0, 1, 0.01),
    barkLoss: num("Bark that fell off", 0, 0, 1, 0.01),
    moss: num("Moss", 0.12, 0, 1, 0.01),
    fungi: num("Bracket fungus", 0, 0, 1, 0.01),
    shoots: num("Young shoots", 0, 0, 1, 0.01),
    shootHeight: num("Length of the shoots", 0.7, 0.4, 1.5, 0.01),
    age: num("Grey with age", 0.15, 0, 1, 0.01),
    bark: color("Bark", "#7c6a58"),
    wood: color("Wood", "#cdb18b"),
    mossColor: color("Moss", "#6a7046"),
    leaves: color("Leaves", "#7c9a48"),
  },
  presets: {
    freshSawCut: {},
    axeCut: { height: 0.62, width: 0.42, hinge: 0, wedge: 0.75, tilt: 0, splinters: 0.3, cracks: 0.12, roots: 5, rootLength: 0.8, flare: 0.35, moss: 0.05, age: 0.08, bark: "#75675a" },
    stormBroken: { height: 1.15, width: 0.5, hinge: 0, broken: 0.9, splinters: 0.85, cracks: 0.1, roots: 5, rootLength: 0.9, flare: 0.55, barkLoss: 0.2, moss: 0.1, age: 0.3 },
    hollowMossy: { height: 0.62, width: 0.86, hinge: 0, hollow: 0.72, hollowDepth: 0.95, breach: 0.8, splinters: 0.1, cracks: 0.5, roots: 7, rootLength: 0.7, flare: 0.6, barkLoss: 0.3, moss: 0.62, fungi: 0.5, age: 0.75, lumps: 0.9 },
    choppingBlock: { height: 0.46, width: 0.52, hinge: 0, tilt: 0.02, rootLength: 0, flare: 0, cracks: 0.75, splinters: 0, moss: 0, barkThick: 0.016, lumps: 0.35, age: 0.3, bark: "#83705c" },
    largeOldRoots: { height: 0.56, width: 1.2, hinge: 0.15, tilt: 0.1, roots: 8, rootLength: 0.8, rootThick: 1.15, flare: 0.8, fork: 0.95, wander: 0.85, lumps: 0.8, oval: 0.45, cracks: 0.9, splinters: 0.1, barkThick: 0.032, furrows: 0.8, barkLoss: 0.22, moss: 0.36, age: 0.85, bark: "#776b5e" },
    youngShoots: { height: 0.36, width: 0.44, hinge: 0.1, tilt: 0.16, roots: 6, rootLength: 0.9, flare: 0.4, shoots: 0.7, shootHeight: 0.8, moss: 0.25, cracks: 0.45, age: 0.5 },
  },
  groups: {
    Size: ["height", "width"],
    Shape: ["oval", "lumps"],
    Base: ["roots", "rootLength", "rootThick", "flare", "fork", "wander"],
    Top: ["tilt", "hinge", "wedge", "broken", "splinters", "cracks"],
    Body: ["hollow", "hollowDepth", "breach"],
    Trunk: ["barkThick", "furrows", "barkLoss"],
    Plants: ["shoots", "shootHeight", "fungi"],
    Age: ["age", "moss"],
  },
  places: { top: "Top" },
  build(p, { rng, style, theme, surface, use, fill }) {
    const { detail, exaggeration } = style;
    const shape = {
      ...p, roots: detail > 0.5 ? p.roots : Math.min(p.roots, 5), rootThick: p.rootThick * (1 + exaggeration * 0.35), fork: detail > 0.35 ? p.fork : 0,
      cracks: clamp(p.cracks + theme.decay * 0.2), barkThick: Math.min(p.barkThick * (1 + exaggeration * 0.3), p.width * 0.08),
    };
    const plan = planOf(shape, rng.fork("plan"));
    const [bark, cut, fibre, moss, fungus, iron] = [new Skin(), new Skin(), new Skin(), new Skin(), new Skin(), new Skin()];
    const metres = ringTile(p.width * 1.15);
    const around = Math.PI * 2 * plan.R;
    const tile = around / Math.max(1, Math.round(around / lerp(0.45, 1.4, p.furrows)));
    const body = bodyOf(plan, detail);
    const outside = addBark(bark, fibre, plan, body, { thick: shape.barkThick, loss: p.barkLoss, age: p.age, metres: tile });
    const face = addFace(cut, fibre, plan, { detail, age: p.age, metres }, rng.fork("face"));
    if (p.splinters > 0.01) addSplinters(fibre, plan, p.splinters, p.age, detail, rng.fork("splinters"));
    addMoss(moss, outside.slice(4), plan, p.moss, false, detail);
    addMoss(moss, face, plan, p.moss * 0.85, true, detail);
    const mushrooms = Math.max(p.fungi, theme.decay * 0.7);
    if (mushrooms > 0.02) addFungi(fungus, plan, mushrooms, shape.barkThick, detail, rng.fork("fungi"));
    if (theme.machinery > 0 || theme.ornament > 0.3) addBand(iron, plan, shape.barkThick, theme, detail);

    const group = new MATHS.Group();
    const add = (skin: Skin, material: () => MATHS.Material) => skin.triangles > 0 && group.add(new MATHS.Mesh(skin.geometry(), material()));
    add(bark, () => barkOf(use, p.bark, tile));
    add(cut, () => surface({ name: "cut wood", color: p.wood, texture: cutTexture(metres) }));
    add(fibre, () => surface({ name: "split wood", color: p.wood, texture: fibreTexture }));
    add(moss, () => surface({ name: "moss", color: p.mossColor, texture: mossTexture }));
    add(fungus, () => surface({ name: "fungus", color: "#c2ab8b", texture: softTexture }));
    add(iron, () => surface({ name: "iron", color: "#6a6561", texture: softTexture }));
    if (p.shoots > 0.04) group.add(shootsOf(use, plan, { amount: p.shoots, long: p.shootHeight, bark: p.bark, leaves: p.leaves }, detail, rng.fork("shoots")));
    group.add(fill("top", groundOf(plan)));
    return group;
  },
});
