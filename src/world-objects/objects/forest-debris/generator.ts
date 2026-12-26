import * as MATHS from "../../maths/index.ts";
import { type BuildContext, choice, color, defineGenerator, num } from "../../kit/contract.ts";
import { Skin } from "../../kit/shape.ts";
import { addBarkPieces } from "./parts/bark-pieces.ts";
import { branchLimbs } from "./parts/branch.ts";
import { addCones } from "./parts/cones.ts";
import { addCushions, lostThings, mushroomsOf } from "./parts/extras.ts";
import { Drift, pictureSize, rowsFor } from "./parts/leaves.ts";
import { addNeedles, addSticks, addTwigs, headingOf } from "./parts/litter.ts";
import { addNuts } from "./parts/nuts.ts";
import { Pile, Places, shareOf } from "./parts/pile.ts";
import { type Settings, type Spec, specOf } from "./parts/spec.ts";
import { addBrackets, addLimb } from "./parts/timber.ts";
import { barkTexture } from "./textures/bark.ts";
import { leafTexture } from "./textures/leaf.ts";
import { coneTexture, mossTexture, nutTexture } from "./textures/small.ts";
import { woodTexture } from "./textures/wood.ts";

const newSkins = () => ({ bark: new Skin(), wood: new Skin(), leaf: new Skin(), cone: new Skin(), nut: new Skin(), moss: new Skin() });
type AllSkins = ReturnType<typeof newSkins>;

function addBranches(skins: AllSkins, s: Spec, places: Places, pile: Pile): void {
  for (let i = 0; i < s.branches; i++) {
    const rng = s.rng.fork(`branch ${i}`);
    const share = shareOf(s.branches);
    const at = places.any(rng.fork("place"), share * 0.6);
    const limbs = branchLimbs(s, rng, { ...at, heading: headingOf({ ...s, turned: s.turned * share }, rng.fork("heading")) }, pile);
    const tubes = limbs.map((limb, k) => addLimb(skins, limb, s, rng.fork(`limb ${k}`)));
    if (s.brackets > 0 && tubes[0]) addBrackets(skins.nut, tubes[0], Math.ceil(s.brackets / s.branches), s, rng.fork("brackets"));
  }
}

/** Everything in the order in which it fell: heavy pieces first, and the last leaves on top. */
function scatter(skins: AllSkins, s: Spec, context: BuildContext): MATHS.Object3D[] {
  const pile = new Pile(s.reach, s.sunk, s.detail);
  const places = new Places({ long: (s.spread / 2) * Math.sqrt(s.long), wide: s.spread / 2 / Math.sqrt(s.long), gather: s.gather }, pile);
  const drift = new Drift(s);
  const early = Math.round(s.leaves * 0.72);
  addBranches(skins, s, places, pile);
  addBarkPieces(skins, s, places, pile);
  addCushions(skins, s, places, pile);
  addSticks(skins, s, places, pile);
  drift.add(0, early, places, pile);
  addTwigs(skins, s, places, pile);
  addNeedles(skins.leaf, s, places, pile);
  addCones(skins.cone, s, places, pile);
  addNuts({ nut: skins.nut, cup: skins.cone }, s, places, pile);
  drift.add(early, s.leaves, places, pile);
  drift.addTo(skins.leaf, pile);
  return [...mushroomsOf(s, places, context), ...lostThings(s, places, context)];
}

function materialsOf(s: Spec, { surface }: BuildContext): Record<keyof AllSkins, () => MATHS.Material> {
  const { tones, size, rot } = s;
  return {
    bark: () => surface({ name: "bark", color: tones.bark, texture: barkTexture(s.barkKind, s.furrows, s.lichen, size) }),
    wood: () => surface({ name: "wood", color: tones.wood, texture: woodTexture(rot, size) }),
    leaf: () => surface({ name: "leaf", color: tones.leaf, doubleSided: true, layered: true, texture: leafTexture({ rows: rowsFor(s), metres: pictureSize(s), holes: s.holes, rot, isCut: s.strands }) }),
    cone: () => surface({ name: "cone", color: tones.cone, doubleSided: s.isLoose, texture: coneTexture(size, s.isLoose) }),
    nut: () => surface({ name: "nut", color: tones.nut, texture: nutTexture(size) }),
    moss: () => surface({ name: "moss", color: tones.moss, texture: mossTexture(size) }),
  };
}

export default defineGenerator({
  params: {
    size: num("Size of everything", 1, 0.5, 2, 0.05),
    spread: num("Width of the scatter", 1, 0.2, 2.5, 0.05),
    long: num("Longer than wide", 1, 1, 2.5, 0.1),
    gather: num("Close together in the middle", 0.4, 0, 1, 0.05),
    turned: num("Turned every way", 1, 0, 1, 0.05),
    sunk: num("Sunk into the ground", 0.25, 0, 1, 0.05),

    branches: num("Branches", 0, 0, 5, 1),
    branchLength: num("Branch length", 1.5, 0.4, 2.6, 0.05),
    branchThick: num("Branch thickness", 0.05, 0.015, 0.14, 0.005),
    branchTaper: num("Thinner to the tip", 0.75, 0, 1, 0.05),
    branchBend: num("Branch bend", 0.5, 0, 2, 0.05),
    branchCrook: num("Crooked", 0.55, 0, 1, 0.05),
    branchLift: num("Arched off the ground", 0.15, 0, 1, 0.05),
    fork: num("Fork", 0, 0, 1, 0.05),

    sideTwigs: num("Side twigs", 6, 0, 14, 1),
    sideLength: num("Side twig length", 0.32, 0.08, 0.6, 0.02),
    sideAngle: num("Side twig angle", 0.8, 0.3, 1.4, 0.05),
    fineTwigs: num("Fine twigs on each", 4, 0, 8, 1),
    stubs: num("Broken stubs", 2, 0, 8, 1),
    knots: num("Knots", 2, 0, 8, 1),

    splinters: num("Length of the splinters", 0.6, 0, 1.5, 0.05),
    snapSlant: num("Slanting break", 0.35, 0, 1, 0.05),
    snapped: num("Side twigs broken off", 0.2, 0, 1, 0.05),

    sticks: num("Sticks", 0, 0, 40, 1),
    stickLength: num("Stick length", 0.5, 0.12, 1.2, 0.02),
    stickThick: num("Stick thickness", 0.018, 0.006, 0.05, 0.001),
    stickBend: num("Stick bend", 0.6, 0, 2, 0.05),
    stickMixed: num("Different stick sizes", 0.6, 0, 1, 0.05),

    twigs: num("Small twigs", 0, 0, 160, 2),
    twigLength: num("Twig length", 0.12, 0.03, 0.3, 0.01),
    twigThick: num("Twig thickness", 0.0036, 0.0015, 0.008, 0.0005),
    twigForks: num("Shoots on each twig", 1.4, 0, 4, 0.2),
    needles: num("Needles", 0, 0, 500, 5),
    needleLength: num("Needle length", 0.055, 0.015, 0.12, 0.005),
    needlePairs: num("Needles in pairs", 1, 0, 1, 0.05),

    leaves: num("Leaves", 0, 0, 500, 5),
    leafKind: choice("Kind of leaf", "oak", ["oak", "beech", "birch", "maple", "mixed"]),
    leafSize: num("Leaf size", 1, 0.5, 2, 0.05),
    leafCurl: num("Curled leaves", 0.5, 0, 1, 0.05),
    leafCup: num("Hollow side up", 0.45, 0, 1, 0.05),
    drift: num("Height of the drift", 0.6, 0, 1, 0.05),
    holes: num("Eaten by insects", 0.2, 0, 1, 0.05),
    leafBlend: num("Leaves in the second colour", 0.3, 0, 1, 0.05),

    cones: num("Cones", 0, 0, 24, 1),
    coneKind: choice("Kind of cone", "pine", ["pine", "spruce", "larch", "mixed"]),
    coneSize: num("Cone size", 1, 0.6, 2, 0.05),
    coneOpen: num("Open scales", 0.8, 0, 1, 0.05),
    coneEaten: num("Eaten by squirrels", 0, 0, 1, 0.05),
    nuts: num("Nuts", 0, 0, 60, 1),
    nutKind: choice("Kind of nut", "acorn", ["acorn", "hazelnut", "beechnut", "mixed"]),
    nutSize: num("Nut size", 1, 0.6, 2, 0.05),
    nutCups: num("Nuts with a cup or husk", 0.5, 0, 1, 0.05),

    barkPieces: num("Pieces of bark", 0, 0, 14, 1),
    barkLength: num("Bark length", 0.26, 0.05, 0.7, 0.01),
    barkWidth: num("Bark width", 0.12, 0.03, 0.35, 0.01),
    barkCurl: num("Curled bark", 0.35, 0, 1, 0.05),
    barkThick: num("Bark thickness", 0.009, 0.003, 0.025, 0.001),
    barkRagged: num("Torn edges", 0.5, 0, 1, 0.05),
    barkTurned: num("Inner side up", 0.3, 0, 1, 0.05),

    moss: num("Moss on wood and bark", 0, 0, 1, 0.05),
    mossThick: num("Thickness of the moss", 0.007, 0.002, 0.018, 0.001),
    cushions: num("Moss cushions", 0, 0, 14, 1),
    lichen: num("Lichen", 0.15, 0, 1, 0.05),
    brackets: num("Shelf fungi on branches", 0, 0, 18, 1),
    mushrooms: num("Mushrooms", 0, 0, 10, 1),

    dry: num("Dry", 0.55, 0, 1, 0.05),
    rot: num("Rotten", 0.1, 0, 1, 0.05),
    peeled: num("Bark lost", 0, 0, 1, 0.05),
    grey: num("Grey from the weather", 0.1, 0, 1, 0.05),

    barkKind: choice("Kind of bark", "furrowed", ["furrowed", "smooth", "birch"]),
    furrows: num("Depth of the furrows", 0.65, 0, 1, 0.05),

    barkColor: color("Bark", "#6b5a4c"),
    woodColor: color("Bare wood", "#ab8f6d"),
    leafColor: color("Leaves", "#8d6a49"),
    leafColor2: color("Leaves, second colour", "#5d4433"),
    coneColor: color("Cones and cups", "#705746"),
    nutColor: color("Nuts and fungi", "#85603c"),
    mossColor: color("Moss", "#6a6c3b"),
  },
  presets: {
    "fallen branch": { branches: 1, branchLength: 1.6, branchThick: 0.052, sideTwigs: 7, fineTwigs: 5 },
    "bent sticks": { sticks: 7, spread: 0.7, stickLength: 0.58, stickThick: 0.02, stickBend: 0.95, gather: 0.3, stubs: 3, peeled: 0.15 },
    "twig scatter": { twigs: 64, spread: 0.85, twigLength: 0.13, gather: 0.35, barkColor: "#5d4a3d" },
    "leaf drift": { leaves: 380, spread: 1.15, gather: 0.7, drift: 0.8, long: 1.3, leafCurl: 0.75 },
    "cones": { cones: 9, spread: 0.42, coneKind: "mixed", coneOpen: 0.85, gather: 0.1 },
    "bark pieces": { barkPieces: 5, spread: 0.62, barkLength: 0.3, barkWidth: 0.13, gather: 0.1 },
    "mossy old branch": {
      branches: 1, branchLength: 1.25, branchThick: 0.095, branchTaper: 0.45, branchBend: 0.35, branchLift: 0, sideTwigs: 3, sideLength: 0.2, snapped: 0.9, fineTwigs: 1, stubs: 4, knots: 4,
      moss: 0.75, mossThick: 0.012, cushions: 3, spread: 0.7, lichen: 0.45, brackets: 9, rot: 0.6, peeled: 0.4, grey: 0.35, dry: 0.4, splinters: 0.35, sunk: 0.4,
    },
    "forked birch branch": {
      branches: 1, branchLength: 1.05, branchThick: 0.06, branchTaper: 0.4, fork: 0.95, sideTwigs: 2, snapped: 0.6, fineTwigs: 2, sideAngle: 0.95, stubs: 3, branchLift: 0.3, splinters: 1,
      barkKind: "birch", barkColor: "#cfc6b8", furrows: 0.5, lichen: 0.1, dry: 0.7, peeled: 0.12,
    },
    "brushwood heap": { sticks: 24, stickLength: 0.75, stickThick: 0.02, stickBend: 0.45, twigs: 34, twigLength: 0.22, twigThick: 0.005, spread: 0.55, gather: 0.9, turned: 0.45, long: 1.6, grey: 0.3 },
    "acorns under an oak": { nuts: 17, nutCups: 0.6, leaves: 10, spread: 0.32, gather: 0.2, drift: 0.3, leafCurl: 0.35 },
    "spruce needle litter": { needles: 500, needleLength: 0.02, needlePairs: 0, cones: 3, coneKind: "spruce", coneOpen: 0.5, twigs: 10, twigLength: 0.09, spread: 0.5, gather: 0.45 },
    "autumn leaves": { leaves: 120, leafKind: "mixed", spread: 1.5, gather: 0, drift: 0.3, leafCurl: 0.35, leafBlend: 0.55, leafColor: "#b3803a", leafColor2: "#8a3f1f", dry: 0.5, holes: 0.3 },
  },
  groups: {
    Size: ["size", "spread", "long", "gather", "turned", "sunk"],
    Branches: ["branches", "branchLength", "branchThick", "branchTaper", "branchBend", "branchCrook", "branchLift", "fork"],
    Details: ["sideTwigs", "sideLength", "sideAngle", "fineTwigs", "stubs", "knots"],
    Ends: ["splinters", "snapSlant", "snapped"],
    Stem: ["sticks", "stickLength", "stickThick", "stickBend", "stickMixed"],
    Ground: ["twigs", "twigLength", "twigThick", "twigForks", "needles", "needleLength", "needlePairs"],
    Leaves: ["leaves", "leafKind", "leafSize", "leafCurl", "leafCup", "drift", "holes", "leafBlend"],
    "Fruit and seeds": ["cones", "coneKind", "coneSize", "coneOpen", "coneEaten", "nuts", "nutKind", "nutSize", "nutCups"],
    Skin: ["barkPieces", "barkLength", "barkWidth", "barkCurl", "barkThick", "barkRagged", "barkTurned"],
    Plants: ["moss", "mossThick", "cushions", "lichen", "brackets", "mushrooms"],
    Age: ["dry", "rot", "peeled", "grey"],
    Material: ["barkKind", "furrows"],
    Colours: ["barkColor", "woodColor", "leafColor", "leafColor2", "coneColor", "nutColor", "mossColor"],
  },
  build(p: Settings, context) {
    // An empty wood floor is no object, so then one stick lies there.
    const isEmpty = p.branches + p.sticks + p.twigs + p.needles + p.leaves + p.cones + p.nuts + p.barkPieces + p.cushions + p.mushrooms < 1;
    const s = specOf(isEmpty ? { ...p, sticks: 1 } : p, context);
    const skins = newSkins();
    const used = scatter(skins, s, context);
    const materials = materialsOf(s, context);
    const inner = new MATHS.Group();
    for (const name of Object.keys(skins) as (keyof AllSkins)[]) if (skins[name].triangles > 0) inner.add(new MATHS.Mesh(skins[name].geometry(), materials[name]()));
    if (used.length > 0) inner.add(...used);
    const middle = new MATHS.Box3().setFromObject(inner).getCenter(new MATHS.Vector3());
    inner.position.set(-middle.x, 0, -middle.z);
    return new MATHS.Group().add(inner);
  },
});
