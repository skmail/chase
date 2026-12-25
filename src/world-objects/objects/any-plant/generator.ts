import * as MATHS from "../../maths/index.ts";
import { color, defineGenerator, num } from "../../kit/contract.ts";
import { Skin, type Tint } from "../../kit/shape.ts";
import { addBlossoms } from "./parts/blossom.ts";
import { addCrown, addDeadTwigs, addLabel, addSensor, addStick } from "./parts/extras.ts";
import { addFoliage, thinOut } from "./parts/foliage.ts";
import { addFruit } from "./parts/fruit.ts";
import { SPECIES, type Genes } from "./parts/genes.ts";
import { clamp, fit, grow, sizeOf } from "./parts/growth.ts";
import { invent } from "./parts/invent.ts";
import { metalTexture, woodTexture } from "./textures/extras.ts";
import { fruitTexture } from "./textures/fruit.ts";
import { leafTexture } from "./textures/leaf.ts";
import { petalTexture } from "./textures/petal.ts";
import { stemTexture } from "./textures/stem.ts";

const { tomato } = SPECIES;

const part = (from: number, to: number) => clamp(to / Math.max(from, 0.02), 0, 9);
/** The tint that turns one colour into another. */
function tintTo(from: string, to: string): Tint {
  const [a, b] = [new MATHS.Color(from), new MATHS.Color(to)];
  return [part(a.r, b.r), part(a.g, b.g), part(a.b, b.b)];
}

/** What would hang far below the ground gathers a little under it. */
function settled(geometry: MATHS.BufferGeometry, depth: number): MATHS.BufferGeometry {
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (y < 0) position.setY(i, y / (1 - y / depth));
  }
  return geometry;
}

export default defineGenerator({
  params: {
    height: num("Height", tomato.height, 0.05, 2.5, 0.01),
    spread: num("Spread", tomato.spread, 0.08, 1.8, 0.01),
    stems: num("Stems", tomato.stems, 1, 18, 1),
    stem: num("Rosette to tall stem", tomato.stem, 0, 1, 0.01),
    clear: num("Clear stem", tomato.clear, 0, 0.8, 0.01),
    girth: num("Stem girth", tomato.girth, 0.003, 0.07, 0.0005),
    lean: num("Stems lean apart", tomato.lean, 0, 1, 0.01),
    crook: num("Crooked", tomato.crook, 0, 1, 0.01),
    forks: num("Side branches", tomato.forks, 0, 6, 1),
    weep: num("Hanging stems", tomato.weep, 0, 1, 0.01),
    climb: num("Climbs on a stick", tomato.climb, 0, 1, 0.01),
    leaves: num("Leaves on a stem", tomato.leaves, 3, 40, 1),
    turn: num("Turn from leaf to leaf", tomato.turn, 60, 180, 1),
    angle: num("Leaf angle", tomato.angle, 5, 110, 1),
    curve: num("Leaves hang or climb", tomato.curve, -1, 1, 0.01),
    tilt: num("Blade hangs from its stalk", tomato.tilt, 0, 100, 1),
    leaf: num("Leaf length / plant size", tomato.leaf, 0.06, 1.1, 0.01),
    leafWidth: num("Leaf width / length", tomato.leafWidth, 0.05, 1, 0.01),
    stalk: num("Leaf stalk / length", tomato.stalk, 0, 1.6, 0.01),
    widest: num("Widest place of a leaf", tomato.widest, 0.1, 0.9, 0.01),
    tip: num("Leaf tip: round to pointed", tomato.tip, 0, 1, 0.01),
    foot: num("Leaf foot: narrow to broad", tomato.foot, 0, 1, 0.01),
    heart: num("Heart form", tomato.heart, 0, 1, 0.01),
    lobes: num("Lobes", tomato.lobes, 0, 0.85, 0.01),
    fingers: num("Lobes on each side", tomato.fingers, 1, 7, 1),
    holes: num("Holes", tomato.holes, 0, 1, 0.01),
    teeth: num("Teeth", tomato.teeth, 0, 1, 0.01),
    frond: num("Pairs of leaflets", tomato.frond, 0, 16, 1),
    fold: num("Leaf cup", tomato.fold, 0, 1, 0.01),
    thick: num("Fleshy leaves", tomato.thick, 0, 1, 0.01),
    stripes: num("Pale bands and edges", tomato.stripes, 0, 1, 0.01),
    bloom: num("Flower stalks", tomato.bloom, 0, 20, 1),
    cluster: num("Flowers on a stalk", tomato.cluster, 1, 24, 1),
    spike: num("Ball to spike of flowers", tomato.spike, 0, 1, 0.01),
    scape: num("Flower stalk / height", tomato.scape, 0, 1, 0.01),
    nod: num("Flowers nod", tomato.nod, 0, 1, 0.01),
    flowerSize: num("Flower / plant size", tomato.flowerSize, 0.02, 0.4, 0.002),
    petals: num("Petals", tomato.petals, 3, 34, 1),
    petalWidth: num("Petal width", tomato.petalWidth, 0.12, 0.9, 0.01),
    bell: num("Flower: flat to bell", tomato.bell, 0, 1, 0.01),
    disc: num("Middle of the flower", tomato.disc, 0.08, 0.7, 0.01),
    fruit: num("Fruit", tomato.fruit, 0, 24, 1),
    fruitSize: num("Fruit / plant size", tomato.fruitSize, 0.02, 0.2, 0.002),
    fruitLong: num("Fruit length / width", tomato.fruitLong, 0.6, 4, 0.05),
    age: num("Age", tomato.age, 0, 1, 0.01),
    thirst: num("Thirst", tomato.thirst, 0, 1, 0.01),
    season: num("Summer to autumn", tomato.season, 0, 1, 0.01),
    foliage: color("Leaves", tomato.foliage),
    bark: color("Stems", tomato.bark),
    flower: color("Flowers", tomato.flower),
    middle: color("Middle of the flower", tomato.middle),
    fruitColor: color("Fruit", tomato.fruitColor),
  },
  presets: SPECIES,
  groups: {
    Size: ["height", "spread", "stems", "stem"],
    Stem: ["clear", "girth", "lean", "crook", "climb", "bark"],
    Branches: ["forks", "weep", "scape", "cluster", "spike", "nod"],
    Leaves: ["leaves", "leaf", "leafWidth", "stalk", "turn", "angle", "curve", "tilt", "foliage"],
    Blade: ["widest", "tip", "foot", "heart", "fold", "thick"],
    Pattern: ["lobes", "fingers", "holes", "teeth", "frond", "stripes"],
    Flowers: ["bloom", "flowerSize", "petals", "petalWidth", "bell", "disc", "flower", "middle"],
    "Fruit and seeds": ["fruit", "fruitSize", "fruitLong", "fruitColor"],
    Age: ["age", "thirst", "season"],
  },
  vary: invent,
  build(s, { rng, style, theme, surface }) {
    const { detail, exaggeration: fat, wear } = style;
    const fine = detail > 0.5;
    const budget = 3300 * detail ** 1.35;
    // From far away a fern leaf is one long blade with teeth.
    const whole = detail < 0.45 && s.frond > 5 ? { frond: 0, lobes: 0, teeth: 1, leafWidth: s.leafWidth * 0.8 } : {};
    const g: Genes = thinOut(
      { ...s, ...whole, age: clamp(s.age + theme.decay * 0.35, 0, 1), thirst: clamp(s.thirst + theme.decay * 0.25, 0, 1), leafWidth: Math.min((whole.leafWidth ?? s.leafWidth) * (1 + fat * 0.25), 1.1), girth: s.girth * (1 + fat * 0.6) },
      Math.max(330 * detail ** (fine ? 0.4 : 1.6), 24)
    );
    if (!fine) [g.bloom, g.fruit] = [g.flowerSize < 0.06 && g.cluster < 5 ? 0 : Math.min(g.bloom, 9), Math.min(g.fruit, 4)];
    const size = sizeOf(g);
    const flowerRadius = (size * g.flowerSize * (1 + fat * 0.35)) / 2;
    const fruitRadius = (size * g.fruitSize * (1 + fat * 0.3)) / 2;
    const plant = grow(g, fine, rng.fork("growth"));
    const { wide, foot } = fit(plant, g, flowerRadius);
    const [leaf, stem, petal, fruit, wood, metal] = [new Skin(), new Skin(), new Skin(), new Skin(), new Skin(), new Skin()];
    const stalk = Math.max(size * Math.min(g.girth * 0.34, 0.006), 0.0005);

    if (g.stems > 1) addCrown(stem, plant.shoots.filter((_, i) => i % (1 + g.forks) === 0).map(({ path }) => path[0]!), size);
    const crowd = plant.shoots.length + plant.scapes.length > 10;
    for (const [i, { path, radius, taper }] of [...plant.shoots, ...plant.scapes].entries()) {
      stem.tube(crowd && fine && g.weep + g.climb < 0.3 ? path.filter((_, k) => k % 2 === 0 || k === path.length - 1) : path, (t) => Math.max(radius * (1 - (1 - taper) * t), 0.0006), { ends: [false, true], up: new MATHS.Vector3(Math.cos(i * 1.37), 0.2, Math.sin(i * 1.37)), sides: fine ? (crowd ? 5 : 7) : 3, tint: (_, t) => [1.08 - 0.12 * t, 0.94 + 0.08 * t, 1] });
    }
    addBlossoms(plant.scapes, g, { radius: flowerRadius, fine, middle: tintTo(s.flower, s.middle) }, rng.fork("flowers"), { petals: petal, green: stem });
    addFruit(plant.hangers, g, { radius: fruitRadius, fine, depth: Math.max(g.height, g.spread) * 0.06, stalk, unripe: tintTo(s.fruitColor, "#8a9a45") }, rng.fork("fruit"), { fruit, green: stem });
    const used = stem.triangles + petal.triangles + fruit.triangles;
    addFoliage(plant.leaves, g, { triangles: Math.max(budget - used, budget * 0.4), under: detail > 0.9, fine, wear, stalk }, rng.fork("leaves"), leaf, stem);

    if (g.climb > 0.03) addStick(wood, foot, g.height * Math.min(g.climb * 1.1, 0.98), Math.max(size * 0.012 * Math.min(wide, 1.3), 0.0015), fine, rng.fork("stick"));
    const beside = (turn: number) => ({ foot, at: new MATHS.Vector3(Math.cos(turn), 0, Math.sin(turn)).multiplyScalar(g.stem < 0.3 ? g.spread * 0.2 : Math.min(size * 0.13, g.spread * 0.2)).add(foot) });
    if (theme.machinery > 0) addSensor(metal, beside(1.1), size, theme.machinery, fine);
    if (theme.ornament > 0.15) addLabel(wood, beside(2.2), size, theme.ornament, rng.fork("label"));
    if (theme.decay > 0.3) addDeadTwigs(wood, foot, size, fine, rng.fork("twigs"));

    const length = size * g.leaf * (g.frond > 0 ? g.leafWidth * 0.5 : 1);
    const look = { long: clamp((0.3 - s.leafWidth) * 6, 0, 1) * (g.frond > 0 ? 0 : 1), bands: s.stripes, smooth: s.thick, spots: clamp(0.12 + g.age * 0.6 + g.season * 0.25, 0, 1) };
    const group = new MATHS.Group();
    const add = (skin: Skin, material: () => MATHS.Material) => skin.triangles > 0 && group.add(new MATHS.Mesh(settled(skin.geometry(), Math.max(g.height, g.spread) * 0.1), material()));
    add(leaf, () => surface({ name: "leaf", color: s.foliage, doubleSided: detail <= 0.9, texture: leafTexture(length, look) }));
    add(stem, () => surface({ name: "stem", color: s.bark, texture: stemTexture() }));
    add(petal, () => surface({ name: "petal", color: s.flower, doubleSided: true, texture: petalTexture() }));
    add(fruit, () => surface({ name: "fruit", color: s.fruitColor, texture: fruitTexture() }));
    add(wood, () => surface({ name: "stick", color: "#9a7c52", texture: woodTexture() }));
    add(metal, () => surface({ name: "metal", color: "#7d8284", texture: metalTexture() }));
    return group;
  },
});
