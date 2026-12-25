import * as MATHS from "../../maths/index.ts";
import { type BuildContext, color, defineGenerator, num } from "../../kit/contract.ts";
import { addCrown } from "./parts/crown.ts";
import type { Rng } from "../../kit/rng.ts";
import { Skin } from "../../kit/shape.ts";
import { addFoliage } from "./parts/foliage.ts";
import { SPECIES, type Genes, type Species } from "./parts/genes.ts";
import { clamp, growTree, lerp, type Limb } from "./parts/growth.ts";
import { invent } from "./parts/invent.ts";
import { Mesh } from "./parts/mesh.ts";
import { addLightWood, addWood } from "./parts/wood.ts";
import { addLimbs, addRoots, addTrunk, type Work } from "./parts/snag.ts";
import { isDead, wither } from "./parts/wither.ts";
import { deadTexture, splinterTexture } from "./textures/dead.ts";
import { barkTexture } from "./textures/bark.ts";
import { leafTexture } from "./textures/leaf.ts";

const { oak } = SPECIES;

/** Triangles of a whole tree whose twigs are pictures, and the part of them that wood may take. */
const LIGHT = 7_900;
const WOOD = 3_600;

/** Bark and broken wood of a dead tree, and the limbs that it still has. */
function buildDead(g: Genes, grown: readonly Limb[], detail: number, rng: Rng): Work & { limbs: Limb[] } {
  const dead = wither(grown, g, rng);
  const trunks = dead.limbs.filter(({ order }) => order === 0);
  const share = lerp(0.5, 1, detail) / Math.sqrt(trunks.length);
  const work: Work = { g, bark: new Skin(), wood: new Skin(), share };
  trunks.forEach((trunk, i) => addTrunk(trunk, dead.broken.has(trunk), work, rng.fork(`trunk${i}`)));
  const feet = grown.filter(({ order }) => order === 0).map(({ path }) => path[0]!);
  feet.forEach((foot, i) => addRoots(dead, foot, work, rng.fork(`roots${i}`)));
  addLimbs(dead, { ...work, share: clamp(Math.sqrt(130 / dead.limbs.length), 0.4, 1) * lerp(0.6, 1, detail) }, rng.fork("limbs"));
  return { ...work, limbs: dead.limbs };
}

type Tools = Pick<BuildContext, "rng" | "style" | "surface">;
const scaleOf = (s: Species) => Math.min(Math.max(s.height / 11, 0.06), 1.4);

function addDead(group: MATHS.Group, s: Species, dead: Work, surface: Tools["surface"]): void {
  group.add(new MATHS.Mesh(dead.bark.geometry(), surface({ name: "dead bark", color: s.bark, texture: deadTexture(1.1 * scaleOf(s), s.bared, s.burnt) })));
  if (dead.wood.triangles) group.add(new MATHS.Mesh(dead.wood.geometry(), surface({ name: "broken wood", color: "#a18c6e", texture: splinterTexture(s.burnt) })));
}

/** A tree whose twigs are pictures on cards. */
function buildLight(s: Species, { rng, style, surface }: Tools): MATHS.Group {
  const group = new MATHS.Group();
  const bark = (wood: Mesh) => new MATHS.Mesh(wood.geometry(), surface({ name: "bark", color: s.bark, texture: barkTexture(1.1 * scaleOf(s)) }));
  const g = { ...s, boughs: Math.min(s.boughs, Math.max(Math.floor(220 / s.stems), 4)) };
  const ends = g.boughs * g.stems * Math.max(g.forks, 2);
  const depth = ends * Math.max(g.forks * 0.7, 2) < 1300 ? 3 : 2;
  const { limbs } = growTree(g, depth, rng.fork("growth"));
  if (isDead(s)) {
    const dead = buildDead(g, limbs, style.detail, rng.fork("death"));
    addDead(group, s, dead, surface);
    const crown = s.cover < 0.02 ? null : addCrown(dead.limbs, g, LIGHT * 0.5, rng.fork("crown"));
    return crown ? group.add(new MATHS.Mesh(crown.sprays.geometry(), surface(crown.spec))) : group;
  }
  let wood = new Mesh();
  if (s.cover < 0.02) {
    // Without leaves every branch is seen, so all of them are built where that is not too much.
    addWood(limbs, 0.8, wood);
    if (wood.triangles <= LIGHT) return group.add(bark(wood));
    wood = new Mesh();
  }
  const thick = limbs.filter(({ order }) => order < depth);
  addLightWood(thick, WOOD, wood);
  const crown = addCrown(limbs, g, LIGHT * lerp(0.6, 1, style.detail) - wood.triangles, rng.fork("crown"));
  group.add(bark(wood));
  if (crown) group.add(new MATHS.Mesh(crown.sprays.geometry(), surface(crown.spec)));
  return group;
}

export default defineGenerator({
  params: {
    height: num("Height", oak.height, 0.4, 32, 0.1),
    width: num("Crown width / height", oak.width, 0.08, 1.8, 0.01),
    clear: num("Clear trunk", oak.clear, 0.02, 0.96, 0.01),
    peak: num("Widest place", oak.peak, 0, 1, 0.01),
    flat: num("Crown top: point to table", oak.flat, 0, 1, 0.01),
    girth: num("Trunk girth", oak.girth, 0.004, 0.14, 0.001),
    bottle: num("Swollen trunk", oak.bottle, 0, 1, 0.01),
    flare: num("Root flare", oak.flare, 0, 1, 0.01),
    stilts: num("Stilt roots", oak.stilts, 0, 1, 0.01),
    stems: num("Stems", oak.stems, 1, 24, 1),
    lean: num("Lean", oak.lean, 0, 0.8, 0.01),
    crook: num("Crooked", oak.crook, 0, 1, 0.01),
    leader: num("Leading trunk", oak.leader, 0, 1, 0.01),
    boughs: num("Branches", oak.boughs, 3, 80, 1),
    whorl: num("Tiers", oak.whorl, 0, 1, 0.01),
    angle: num("Branch angle", oak.angle, 10, 120, 1),
    curve: num("Branches hang or climb", oak.curve, -1, 1, 0.01),
    forks: num("Side branches", oak.forks, 0, 14, 1),
    layers: num("Flat layers", oak.layers, 0, 1, 0.01),
    weep: num("Hanging twigs", oak.weep, 0, 1, 0.01),
    frond: num("Fronds", oak.frond, 0, 1, 1),
    leaf: num("Leaf length", oak.leaf, 0.01, 1.2, 0.005),
    leafWidth: num("Leaf width / length", oak.leafWidth, 0.03, 1, 0.01),
    cover: num("Leaf cover", oak.cover, 0, 1, 0.01),
    bloom: num("Flowers", oak.bloom, 0, 1, 0.01),
    room: num("Free room for a house", oak.room, 0, 6, 0.05),
    roomFrom: num("Room starts at", oak.roomFrom, 1, 12, 0.05),
    roomTo: num("Room ends at", oak.roomTo, 2, 18, 0.05),
    roomX: num("Room to the side", oak.roomX, -4, 4, 0.05),
    roomZ: num("Room to the front", oak.roomZ, -4, 4, 0.05),
    snap: num("Broken off", oak.snap, 0, 1, 0.01),
    splinters: num("Length of the splinters", oak.splinters, 0, 1, 0.01),
    hollow: num("Hollow", oak.hollow, 0, 1, 0.01),
    bared: num("Bark that came off", oak.bared, 0, 1, 0.01),
    burnt: num("Burnt", oak.burnt, 0, 1, 0.01),
    fallen: num("Fallen over", oak.fallen, 0, 1, 0.01),
    rootsOut: num("Roots in the air", oak.rootsOut, 0, 1, 0.01),
    bark: color("Bark", oak.bark),
    foliage: color("Leaves", oak.foliage),
    flower: color("Flowers", oak.flower),
  },
  presets: SPECIES,
  groups: {
    Size: ["height", "width", "stems", "peak", "flat"],
    Trunk: ["clear", "girth", "bottle", "flare", "stilts", "lean", "crook", "bark"],
    Branches: ["leader", "boughs", "whorl", "angle", "curve", "forks", "layers", "weep"],
    Leaves: ["frond", "leaf", "leafWidth", "cover", "bloom", "foliage", "flower"],
    Age: ["snap", "splinters", "hollow", "bared", "burnt", "fallen", "rootsOut"],
    Rooms: ["room", "roomFrom", "roomTo", "roomX", "roomZ"],
  },
  vary: invent,
  build(s, { rng, style, surface }) {
    if (style.strands && style.exaggeration < 0.3) return buildLight(s, { rng, style, surface });
    const group = new MATHS.Group();
    const [leaves, flowers, wood] = [new Mesh(), new Mesh(), new Mesh()];
    const scale = scaleOf(s);
    // At low detail a few large branches say more than many small ones.
    const g: Genes = style.detail > 0.5 ? s : { ...s, boughs: Math.min(s.boughs, 20), forks: Math.min(s.forks, 4), stems: Math.min(s.stems, 6) };
    const twigs = g.boughs * g.stems * Math.max(g.forks, 1) * Math.max(g.forks * 0.7, 2);
    const tree = growTree(g, style.detail > 0.5 && twigs < 1100 ? 3 : 2, rng.fork("growth"));
    const dead = isDead(s) ? buildDead(g, tree.limbs, style.detail, rng.fork("death")) : null;
    if (dead) addDead(group, s, dead, surface);
    else addWood(tree.limbs, style.detail, wood);
    addFoliage(dead?.limbs ?? tree.limbs, g, 62_000 * style.detail ** 2, rng.fork("foliage"), leaves, flowers);
    if (!dead) group.add(new MATHS.Mesh(wood.geometry(), surface({ name: "bark", color: s.bark, texture: barkTexture(1.1 * scale) })));
    if (!leaves.empty) group.add(new MATHS.Mesh(leaves.geometry(), surface({ name: "leaf", color: s.foliage, doubleSided: true, texture: leafTexture(0.6 * scale) })));
    if (!flowers.empty) group.add(new MATHS.Mesh(flowers.geometry(), surface({ name: "flower", color: s.flower, doubleSided: true, texture: leafTexture(0.5 * scale) })));
    return group;
  },
});
