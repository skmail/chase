import * as MATHS from "../../maths/index.ts";
import { color, defineGenerator, num, toggle } from "../../kit/contract.ts";
import { Skin, type Tint } from "../../kit/shape.ts";
import { addStrings, addTrellis, addWall, addWatering } from "./parts/extras.ts";
import { addFlowers } from "./parts/flowers.ts";
import { grow, stringPlaces } from "./parts/grow.ts";
import { addLeaf, addLeaves, leafForm } from "./parts/leaves.ts";
import { addMass } from "./parts/mass.ts";
import { clamp, mix, siteOf, smooth } from "./parts/place.ts";
import { addDeadTwigs, addLitter, addStems } from "./parts/stems.ts";
import { leafTexture } from "./textures/leaf.ts";
import { massTexture } from "./textures/mass.ts";
import { barkTexture, flowerTexture, metalTexture, wallTexture } from "./textures/others.ts";

const part = (from: number, to: number) => clamp(to / Math.max(from, 0.012), 0, 7);
/** The tint that turns one colour into another. */
function tintTo(from: MATHS.Color, to: MATHS.Color): Tint {
  return [part(from.r, to.r), part(from.g, to.g), part(from.b, to.b)];
}

export default defineGenerator({
  /**
   * For `use()`: set `wall: false`. The wall is the plane z = 0, the plant is in front of it and stands on y = 0, centred in x. It goes round things: `windowWidth`, `windowHeight` and `windowSill` leave one opening free (0 is off), `corner` bends it back round a wall corner at x = width / 2, `over` folds it back over a wall that ends at y = height.
   * `hang: 1` starts at y = height and hangs down, without a stem at the foot. Then the wall also ends at y = height.
   */
  params: {
    width: num("Width", 2.4, 0.5, 8, 0.01),
    height: num("Height", 2.8, 0.5, 9, 0.01),
    density: num("Thin to dense", 0.46, 0, 1, 0.01),
    age: num("Young to old stems", 0.2, 0, 1, 0.01),
    stems: num("Stems at the foot", 2, 1, 7, 1),
    foot: num("Narrow to wide foot", 0.3, 0, 1, 0.01),
    bare: num("Bare foot", 0.05, 0, 1, 0.01),
    wander: num("Straight to wandering", 0.5, 0, 1, 0.01),
    thick: num("Stands off the wall (m)", 0.08, 0.02, 0.3, 0.005),
    hang: num("Climbs or hangs from above", 0, 0, 1, 0.01),
    shoots: num("Free shoots", 0.4, 0, 1, 0.01),
    strings: num("Strings", 0, 0, 9, 1),
    leaves: num("Leaves left", 1, 0, 1, 0.01),
    leaf: num("Leaf length (m)", 0.085, 0.04, 0.22, 0.001),
    long: num("Leaf: broad to long", 0.1, 0, 1, 0.01),
    lobes: num("Leaf: whole to three points", 0.8, 0, 1, 0.01),
    heart: num("Leaf: wedge to heart", 0.6, 0, 1, 0.01),
    season: num("Summer to autumn", 0, 0, 1, 0.01),
    fallen: num("Fallen leaves", 0.25, 0, 1, 0.01),
    flowers: num("Flowers", 0, 0, 1, 0.01),
    flowerSize: num("Flower size (m)", 0.075, 0.02, 0.15, 0.001),
    cluster: num("Open bloom to hanging cluster", 0, 0, 1, 0.01),
    windowWidth: num("Free window: width (m)", 0, 0, 3, 0.01),
    windowHeight: num("Free window: height (m)", 1.1, 0, 3, 0.01),
    windowSill: num("Free window: above the ground (m)", 0.95, 0, 6, 0.01),
    corner: num("Corner: round the right side (m)", 0, 0, 2, 0.01),
    over: num("Over the top (m)", 0, 0, 1, 0.01),
    wall: toggle("Wall behind", true),
    oldLeaf: color("Old leaves", "#36592c"),
    youngLeaf: color("Young leaves", "#7d9c45"),
    autumnLeaf: color("Autumn leaves", "#a04a22"),
    bark: color("Bark", "#76614c"),
    flower: color("Flowers", "#c95f74"),
  },
  presets: {
    "young ivy": {},
    "thick old ivy": { width: 3.6, height: 3.5, density: 1, age: 0.95, stems: 3, foot: 0.16, bare: 0.3, thick: 0.19, shoots: 0.7, leaf: 0.1, lobes: 0.7, oldLeaf: "#2c4a28", over: 0.4, corner: 0.75, windowWidth: 0.8, windowHeight: 1.1, windowSill: 1.25, fallen: 0.45 },
    "wild vine in autumn": { width: 4.8, height: 2.3, density: 0.72, age: 0.45, stems: 4, foot: 0.75, wander: 0.8, thick: 0.09, shoots: 0.9, leaf: 0.13, lobes: 1, heart: 0.8, season: 0.85, fallen: 0.9 },
    "climbing rose": { width: 2, height: 2.6, density: 0.45, age: 0.5, stems: 4, foot: 0.12, bare: 0.4, wander: 0.35, thick: 0.13, shoots: 1, leaf: 0.075, long: 0.38, lobes: 0, heart: 0.1, flowers: 0.75, flowerSize: 0.125, oldLeaf: "#40602f", fallen: 0.15 },
    wisteria: { width: 4.4, height: 2.9, windowWidth: 1.05, windowHeight: 2.05, windowSill: 0, density: 0.62, age: 1, stems: 1, foot: 0, bare: 0.95, wander: 0.7, thick: 0.13, shoots: 0.45, leaf: 0.12, long: 0.72, lobes: 0, heart: 0, flowers: 1, flowerSize: 0.045, cluster: 1, flower: "#8f7cbc", oldLeaf: "#587a38", youngLeaf: "#93aa50", bark: "#83715d", fallen: 0.1 },
    "dead creeper": { width: 1.8, height: 3.6, density: 0.95, age: 0.6, stems: 3, foot: 0.45, bare: 0.1, wander: 1, thick: 0.05, shoots: 0.8, leaves: 0.2, leaf: 0.075, season: 1, autumnLeaf: "#75604a", bark: "#80705e", fallen: 0.7 },
    "hanging from above": { width: 2.6, height: 2.5, density: 0.8, age: 0.3, hang: 1, over: 0.32, shoots: 0.3, thick: 0.1, wander: 0.4, leaf: 0.08, lobes: 0.6, fallen: 0 },
    "beans on strings": { width: 1.5, height: 2.3, density: 0.35, age: 0, stems: 6, strings: 6, thick: 0.05, shoots: 0.35, leaf: 0.12, long: 0.12, lobes: 0, heart: 1, flowers: 0.35, flowerSize: 0.034, cluster: 0.32, flower: "#b8432f", oldLeaf: "#4a7031", youngLeaf: "#84a548", fallen: 0 },
  },
  groups: {
    Size: ["width", "height", "density", "thick"],
    Stem: ["stems", "foot", "bare", "wander", "hang", "shoots", "strings", "bark"],
    Leaves: ["leaves", "leaf", "long", "lobes", "heart", "oldLeaf", "youngLeaf"],
    Flowers: ["flowers", "flowerSize", "cluster", "flower"],
    Walls: ["wall", "corner", "over"],
    Windows: ["windowWidth", "windowHeight", "windowSill"],
    Age: ["age", "season", "fallen", "autumnLeaf"],
  },
  vary: () => ({ wall: true }),
  build(p, { rng, style, theme, surface }) {
    const { detail, exaggeration: fat, wear } = style;
    const fine = detail > 0.5;
    const longest = Math.max(p.width, p.height);
    const over = Math.min(p.hang > 0.03 ? Math.max(p.over, 0.12) : p.over, longest * 0.4);
    const site = siteOf(p.width, p.height, Math.min(p.corner, longest * 0.42), over, { width: p.windowWidth, height: p.windowHeight, sill: p.windowSill });
    const area = (site.right - site.left) * site.top;
    const small = clamp(Math.sqrt(area) / 1.4, 0.35, 1);
    const length = p.leaf * small * (1 + fat * 0.35) * (1 + (1 - detail) * 0.75) * clamp(Math.sqrt(area) / 4, 1, 1.5);
    const leafy = p.leaves * (1 - theme.decay * 0.35);
    const cover = mix(0.05, 0.26, p.density) * clamp(Math.sqrt(area) / 2.4, 0.4, 1.4) * smooth(leafy * 1.5);
    const bare = p.bare * p.height * 0.62;
    const habit = { stems: p.stems, density: p.density, age: p.age, wander: p.wander, foot: p.foot, hang: p.hang, shoots: p.shoots, strings: p.strings, cover: Math.max(cover, 0.04), fat, fine };
    const runners = grow(site, habit, rng.fork("growth"));
    const [bark, leaf, group, flower, wall, metal] = [new Skin(), new Skin(), new Skin(), new Skin(), new Skin(), new Skin()];

    const [old, young, autumn] = [p.oldLeaf, p.youngLeaf, p.autumnLeaf].map((name) => new MATHS.Color(name)) as [MATHS.Color, MATHS.Color, MATHS.Color];
    const late = clamp(p.season + theme.decay * 0.25, 0, 1);
    const base = old.clone().lerp(autumn, late);
    const [greenTint, youngTint, autumnTint] = [tintTo(base, old), tintTo(base, young), tintTo(base, autumn)];
    const barkTint = tintTo(new MATHS.Color(p.bark), young.clone().lerp(new MATHS.Color(p.bark), 0.35 + late * 0.6));
    const tone = rng.fork("tones");
    const [a, b] = [tone.range(0, 6), tone.range(0, 6)];
    /** Autumn starts at the top and in patches. */
    const turned = (s: number, h: number) => clamp(late * 2.3 - 0.75 + 0.45 * Math.sin(s * 2.7 + a + Math.sin(h * 2.1)) + 0.35 * (h / site.height - 0.5) + 0.2 * Math.sin(h * 4 + b), 0, 1) * (late > 0 ? 1 : 0);
    const blend = (fresh: number, change: number, light: number): Tint => [0, 1, 2].map((i) => mix(mix(greenTint[i]!, youngTint[i]!, fresh), autumnTint[i]!, change) * light) as [number, number, number];

    const cell = clamp(Math.sqrt(area / (430 * detail ** 0.8)), 0.04, 0.4);
    const mass = addMass(site, runners, {
      closed: leafy > 0.22 && cover > cell * 1.2, cell, thick: p.thick * small * (1 + fat * 0.4), cover, leaf: length, bare,
      tint: (s, h, light) => blend(0.12 * light, turned(s, h), mix(0.55, 0.98, light)),
    }, rng.fork("mass"), group);
    const drawn = p.leaf;
    const form = leafForm(p.long, p.lobes, p.heart);
    const look = { form, drawn, full: detail > 0.8 };
    const spread = Math.min((area * mix(0.4, 1, p.density) * 0.95) / (length * length * form.half * 1.15), mix(230, 780, p.density));
    addLeaves(site, runners, {
      count: Math.max(Math.round(Math.max(spread, 60) * leafy * detail ** 1.2), 0), length, look, bare, mass, stalk: barkTint, fat,
      tint: (fresh, s, h, r) => blend(clamp(fresh * 0.9 + r.range(-0.12, 0.22), 0, 1), clamp(turned(s, h) + r.range(-0.4, 0.4) * smooth(late * 3), 0, 1), r.range(0.78, 1.16)),
    }, rng.fork("leaves"), leaf, bark);
    addStems(site, runners, { mass, age: p.age, leafy, fine, green: barkTint }, rng.fork("stems"), bark);
    if (p.flowers > 0.01) addFlowers(site, runners, { count: Math.round(p.flowers * mix(50, 24, p.cluster) * clamp(area / 6, 0.35, 1.5) * (fine ? 1 : 0.5)), size: p.flowerSize * small * (1 + fat * 0.4) * (fine ? 1 : 1.5), cluster: p.cluster, bare: bare * 0.9, mass, fine, stalk: barkTint }, rng.fork("flowers"), flower, bark);

    const rooted = runners.some(({ kind }) => kind === "trunk");
    const fallen = clamp(p.fallen + theme.decay * 0.4, 0, 1);
    if (fallen > 0.02 && (rooted || p.wall)) {
      const r = rng.fork("fallen");
      const brown = tintTo(base, autumn.clone().lerp(new MATHS.Color("#5f4c38"), 0.9));
      const pile = addLitter(site, fallen, fine, brown, r, group);
      const share = pile.spans.map(([from, to]) => to - from);
      const total = share.reduce((sum, one) => sum + one, 0);
      const loose = total > 0 ? Math.round(fallen * 75 * detail) : 0;
      for (let i = 0; i < loose; i++) {
        const span = share.length === 1 || r.range(0, total) < share[0]! ? pile.spans[0]! : pile.spans.at(-1)!;
        const room = Math.min(length * 0.3, (span[1] - span[0]) * 0.3);
        const [x, z] = [r.range(span[0] + room, span[1] - room), pile.deep * (0.08 + 0.72 * r.range(0, 1) ** 1.4)];
        const turn = r.range(0, 6.3);
        const light = r.range(0.75, 1.25);
        addLeaf(leaf, {
          base: new MATHS.Vector3(x, Math.max(pile.heightAt(x, z), 0) + r.range(0.001, 0.01), z),
          along: new MATHS.Vector3(Math.cos(turn), r.range(0, 0.25), Math.abs(Math.sin(turn))),
          facing: new MATHS.Vector3(r.range(-0.3, 0.3), 1, r.range(-0.3, 0.3)),
          length: length * r.range(0.7, 1), fold: r.range(0.1, 0.4), tint: [brown[0] * light, brown[1] * light, brown[2] * light],
        }, { ...look, full: false });
      }
    }
    if (p.strings > 0) addStrings(site, stringPlaces(site, p.strings), fat, rng.fork("strings"), bark);
    if (p.wall) addWall(site, runners, rng.fork("stones"), wall);
    if (theme.ornament > 0.15) addTrellis(site, theme.ornament, fat, fine, metal);
    if (theme.machinery > 0) addWatering(site, theme.machinery, fat, fine, metal);
    if (theme.decay > 0) addDeadTwigs(site, runners, { mass, count: Math.round(4 + theme.decay * 22 * (fine ? 1 : 0.5)), fat }, rng.fork("twigs"), bark);

    const made = new MATHS.Group();
    const add = (skin: Skin, material: () => MATHS.Material) => skin.triangles > 0 && made.add(new MATHS.Mesh(skin.geometry(), material()));
    const shade = `#${base.getHexString()}`;
    const season = clamp(late + wear * 0.1, 0, 1);
    add(bark, () => surface({ name: "bark", color: p.bark, texture: barkTexture() }));
    add(leaf, () => surface({ name: "leaf", color: shade, doubleSided: true, texture: leafTexture(drawn, p.long, season) }));
    add(group, () => surface({ name: "leaves", color: shade, doubleSided: true, texture: massTexture(length, form, season) }));
    add(flower, () => surface({ name: "flower", color: p.flower, doubleSided: true, texture: flowerTexture() }));
    add(wall, () => surface({ name: "wall", color: "#aaa294", texture: wallTexture(rng.fork("wall").int(1, 4)) }));
    add(metal, () => surface({ name: "metal", color: "#77756f", texture: metalTexture() }));
    return made;
  },
});
