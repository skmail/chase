import * as MATHS from "../../maths/index.ts";
import { choice, color, defineGenerator, num } from "../../kit/contract.ts";
import { Skin } from "../../kit/shape.ts";
import { addMachinery, addOrnament, addToadstools } from "./parts/extras.ts";
import { addCrown, addCulms, addThatch, addTillers, type Plant } from "./parts/plant.ts";
import { Sheet } from "./parts/sheet.ts";
import { addTufts, tuftVars } from "./parts/tufts.ts";
import { crownDraw, crownPixel, crownRelief } from "./textures/crown.ts";
import { LEAF_METRES, leafDraw, leafPixel, leafRelief } from "./textures/leaf.ts";
import { metalDraw, metalPixel, metalRelief } from "./textures/metal.ts";
import { tuftTexture } from "./textures/tuft.ts";
import { stemDraw, stemPixel, stemRelief } from "./textures/stem.ts";

/** Keeps the object near the middle. A clump that the wind lays to one side still stands close to its crown. */
function centre(group: MATHS.Group): void {
  const box = new MATHS.Box3().setFromObject(group);
  const [size, middle] = [box.getSize(new MATHS.Vector3()), box.getCenter(new MATHS.Vector3())];
  const off = Math.hypot(middle.x, middle.z);
  const allowed = Math.max(size.x, size.y, size.z) * 0.2;
  if (off <= allowed) return;
  const by = 1 - allowed / off;
  for (const child of group.children) if (child instanceof MATHS.Mesh) (child.geometry as MATHS.BufferGeometry).translate(-middle.x * by, 0, -middle.z * by);
}

export default defineGenerator({
  params: {
    height: num("Leaf height", 0.3, 0.1, 1.4, 0.01),
    tillers: num("Shoots", 90, 16, 140, 1),
    crown: num("Crown radius", 0.05, 0.02, 0.14, 0.005),
    width: num("Blade width", 0.005, 0.002, 0.014, 0.0005),
    splay: num("Splay", 0.6, 0, 1.2, 0.01),
    droop: num("Droop", 0.5, 0, 1, 0.01),
    twist: num("Twist", 0.4, 0, 1, 0.01),
    wind: num("Wind", 0, 0, 1, 0.01),
    windFrom: num("Wind direction", 180, 0, 315, 5),
    dead: num("Dead leaves", 0.12, 0, 1, 0.01),
    tips: num("Dry tips", 0.3, 0, 1, 0.01),
    broken: num("Broken leaves", 0.06, 0, 1, 0.01),
    grazed: num("Grazed ends", 0, 0, 1, 0.01),
    heads: num("Seed stems", 5, 0, 40, 1),
    head: choice("Seed head", "spike", ["spike", "panicle", "barley"]),
    headHeight: num("Stem height", 1.35, 0.7, 2, 0.01),
    leaf: color("Leaf", "#6c8a3a"),
    straw: color("Straw", "#b99d63"),
    seeds: color("Seeds", "#bfa676"),
  },
  presets: {
    shortMeadow: { height: 0.16, tillers: 120, crown: 0.06, width: 0.0038, splay: 0.8, droop: 0.42, grazed: 0.3, heads: 4, headHeight: 1.45, tips: 0.22 },
    tall: { height: 0.95, tillers: 85, crown: 0.06, width: 0.0085, splay: 0.34, droop: 0.6, twist: 0.6, heads: 6, head: "panicle", headHeight: 1.3, leaf: "#62853f", dead: 0.1 },
    dry: { height: 0.5, tillers: 75, crown: 0.06, width: 0.0048, splay: 0.75, droop: 0.62, twist: 1, dead: 0.86, tips: 0.85, broken: 0.42, heads: 9, head: "panicle", headHeight: 1.25, leaf: "#7f8240", seeds: "#b39a70" },
    windswept: { height: 0.5, tillers: 100, crown: 0.055, width: 0.0045, splay: 0.35, droop: 0.3, wind: 0.85, windFrom: 185, twist: 0.5, tips: 0.4, heads: 9, head: "barley", headHeight: 1.55, leaf: "#6b8440" },
    seeding: { height: 0.34, tillers: 70, crown: 0.045, width: 0.0045, splay: 0.6, droop: 0.65, heads: 26, head: "barley", headHeight: 1.95, tips: 0.45, dead: 0.2, seeds: "#cdb47f" },
  },
  groups: {
    Size: ["height", "tillers", "crown"],
    Leaves: ["width", "splay", "droop", "twist", "wind", "windFrom", "leaf"],
    "Fruit and seeds": ["heads", "head", "headHeight", "seeds"],
    Age: ["dead", "tips", "broken", "grazed", "straw"],
  },
  build(p, { rng, style, theme, surface }) {
    const plant: Plant = {
      ...p,
      kind: p.head,
      height: p.height * (1 - 0.15 * style.exaggeration),
      detail: style.detail,
      exaggeration: style.exaggeration,
      dead: Math.min(p.dead + theme.decay * 0.3 + style.wear * 0.06, 1),
      broken: Math.min(p.broken + theme.decay * 0.2 + style.wear * 0.05, 1),
      wind: new MATHS.Vector3(-Math.cos((p.windFrom * Math.PI) / 180), 0, -Math.sin((p.windFrom * Math.PI) / 180)).multiplyScalar(p.wind * 3),
      blades: new Sheet(),
      dry: new Sheet(),
      husks: new Sheet(),
      stems: new Skin(),
      mat: new Skin(),
    };
    // Games need hundreds of clumps, so whole tufts are pictures where a cut-out drawing shows.
    const isCards = style.strands && style.exaggeration < 0.3;
    addCrown(isCards ? { ...plant, detail: 0.42 } : plant, rng.fork("crown"));
    const vars = isCards ? tuftVars(plant, p.seeds) : null;
    const tufts = vars && addTufts(plant, vars, rng.fork("tufts"), theme.decay);
    if (!isCards) {
      addTillers(plant, rng.fork("tillers"));
      addThatch(plant, rng.fork("thatch"), theme.decay);
      addCulms(plant, rng.fork("culms"));
    }

    const [cord, metal, flesh] = [new Skin(), new Skin(), new Skin()];
    const site = { radius: p.crown, height: plant.height, detail: style.detail, wind: plant.wind };
    if (theme.machinery > 0) addMachinery(metal, rng.fork("machinery"), theme.machinery, site);
    if (theme.ornament > 0) addOrnament(cord, metal, rng.fork("ornament"), theme.ornament, site);
    if (theme.decay > 0) addToadstools(flesh, rng.fork("toadstools"), theme.decay, site);

    const leafDrawing = { metres: LEAF_METRES, reliefDepth: 0.0006, pixel: leafPixel, draw: leafDraw, relief: leafRelief };
    const stemDrawing = { pixel: stemPixel, draw: stemDraw, relief: stemRelief };
    const group = new MATHS.Group();
    const add = (parts: readonly { geometry(): MATHS.BufferGeometry }[], material: () => MATHS.Material) => {
      const filled = parts.map((part) => part.geometry()).filter((geometry) => geometry.getAttribute("position").count > 0);
      if (filled.length === 0) return;
      const shared = material();
      for (const geometry of filled) group.add(new MATHS.Mesh(geometry, shared));
    };
    if (vars && tufts) add([tufts], () => surface({ name: "tufts", color: p.leaf, doubleSided: true, texture: tuftTexture(vars) }));
    add([plant.blades], () => surface({ name: "blade", color: p.leaf, doubleSided: true, texture: { ...leafDrawing, vars: { dry: 0 } } }));
    add([plant.dry, cord], () => surface({ name: "straw", color: p.straw, doubleSided: true, texture: { ...leafDrawing, vars: { dry: 1 } } }));
    add([plant.stems], () => surface({ name: "stem", color: "#a5a765", texture: { ...stemDrawing, metres: 0.05, reliefDepth: 0.0006, vars: { ribs: 48 } } }));
    add([plant.husks, flesh], () => surface({ name: "husk", color: p.seeds, doubleSided: true, texture: { ...stemDrawing, metres: 0.03, reliefDepth: 0.0005, vars: { ribs: 40 } } }));
    add([plant.mat], () => surface({ name: "crown", color: "#5d482f", texture: { metres: 0.12, reliefDepth: 0.004, pixel: crownPixel, draw: crownDraw, relief: crownRelief } }));
    add([metal], () => surface({ name: "metal", color: "#8d8f8c", texture: { metres: 0.12, reliefDepth: 0.0008, pixel: metalPixel, draw: metalDraw, relief: metalRelief } }));
    centre(group);
    return group;
  },
});
