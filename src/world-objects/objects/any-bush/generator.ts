import * as MATHS from "../../maths/index.ts";
import { color, defineGenerator, num } from "../../kit/contract.ts";
import type { Rng } from "../../kit/rng.ts";
import { Skin, type Tint } from "../../kit/shape.ts";
import { Sprays } from "../../kit/spray.ts";
import { twigTexture, type TwigVars } from "../../kit/twig.ts";
import { addBerries, addFlowers } from "./parts/blooms.ts";
import { addDomes, addTwigCards, cardVars } from "./parts/cards.ts";
import { addCore } from "./parts/core.ts";
import { addDeadTwigs, addHoops, addRoot, addWatering } from "./parts/extras.ts";
import { clamp, createForm, lerp, smooth, type Form, type Spot } from "./parts/form.ts";
import { growBranches, type Branch } from "./parts/grow.ts";
import { addLeaves, createTone } from "./parts/leaves.ts";
import { coreTexture } from "./textures/core.ts";
import { leafTexture } from "./textures/leaf.ts";
import { barkTexture, berryTexture, metalTexture, petalTexture } from "./textures/others.ts";

const part = (own: number, wanted: number) => clamp(wanted / Math.max(own, 0.02), 0, 8);
/** The tint that turns one colour into another. */
function tintTo(from: string, to: string): Tint {
  const [a, b] = [new MATHS.Color(from), new MATHS.Color(to)];
  return [part(a.r, b.r), part(a.g, b.g), part(a.b, b.b)];
}

/** Bends everything away from the wind, more at the top. */
function blow(geometry: MATHS.BufferGeometry, wind: number, height: number, under: number): MATHS.BufferGeometry {
  const position = geometry.getAttribute("position");
  // Slow waves, so a stalk stays on the long twig that carries it.
  const pitch = 0.08 / under;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const high = clamp(y / height, 0, 1.3);
    const push = wind * height * 0.34 * high ** 1.6 * (1 + 0.22 * Math.sin((z * 3 + x * 2 + y * 2) * pitch));
    const low = y - push * wind * 0.3 * high;
    // What would hang below the ground gathers a little under it.
    position.setXYZ(i, x + push, low < 0 ? low / (1 - low / under) : low, z + push * 0.2 * Math.sin((x * 2 + y * 2.5) * pitch));
  }
  return geometry;
}

function addWood(branches: readonly Branch[], fine: boolean, bare: number, areCards: boolean, skin: Skin): void {
  // A bush of one stem is so small that all of it is built.
  const isCards = areCards && branches.length > 60;
  const crowd = bare < 0.5;
  branches.forEach(({ path: all, from, to, level, twig }, i) => {
    // The twigs are in the pictures of the cards.
    if (isCards && twig) return;
    const path = isCards ? all.filter((_, k) => k % 2 === 0) : all;
    const sides = isCards ? (level === 0 ? 6 : level === 1 ? 4 : 3) : !fine ? 3 : level === 0 ? 9 : twig ? 3 : crowd ? 5 : 6;
    const up = new MATHS.Vector3(Math.cos(i * 1.7), 0.31, Math.sin(i * 1.7));
    // A stem gets thicker where it enters the ground.
    const flare = (t: number) => (level === 0 ? 1 + 0.45 * (1 - clamp(t * 5)) ** 2 : 1);
    const light = 0.86 + ((i * 37) % 20) / 70;
    skin.tube(path, (t) => lerp(from, to, t) * flare(t), { sides, up, crease: 80, ends: [false, twig], shift: [(i * 0.037) % 1, (i * 0.071) % 1], tint: (_, t) => (level === 0 ? [light * lerp(0.72, 1, clamp(t * 3)), light * lerp(0.72, 1, clamp(t * 3)), light * lerp(0.72, 1, clamp(t * 3))] : [light, light, light]) });
  });
}

/** Triangles of a bush whose twigs are pictures. */
const LIGHT = 7_600;

interface Bush { form: Form; branches: readonly Branch[]; solid: number; root: number; stalk: number; fine: boolean; fat: number }
/** Places for flowers and berries: over the core, or at the ends of the twigs where the bush is open. */
function spotsOf({ form, branches, solid }: Bush, count: number, own: Rng, share: { under: number; end: number }): Spot[] {
  const ends = branches.filter(({ twig }) => twig);
  return solid > 0.7 ? form.spots(count, own, share) : Array.from({ length: count }, (_, i) => {
    const { path } = ends[Math.floor(((i + own.range(0, 0.9)) / count) * ends.length)]!;
    const at = path.at(-2)!.clone().lerp(path.at(-1)!, count <= ends.length ? 1 : own.range(0.35, 1));
    return { at, normal: form.normalAt(at) };
  });
}

type BloomSettings = Record<"flowers" | "flowerSize" | "petals" | "head" | "berries" | "berrySize" | "bunch", number> & Record<"flower" | "berry", string>;

function addBlooms(p: BloomSettings, bush: Bush, rng: Rng, sprays: { cards: Sprays; vars: TwigVars } | null, { petal, berry, wood }: Record<"petal" | "berry" | "wood", Skin>): void {
  const { form, root, stalk, fine, fat } = bush;
  if (p.flowers > 0.005) {
    const radius = (p.flowerSize / 2) * (1 + fat * 0.6) * (fine ? 1 : 1.7);
    const head = fine ? p.head : Math.min(p.head, 3);
    const room = form.area / (radius * Math.sqrt(head) * 2.4) ** 2;
    const count = Math.max(Math.round(p.flowers * Math.min(room * 0.8, fine ? 420 / Math.sqrt(head) : 20)), 1);
    const spots = spotsOf(bush, count, rng.fork("flower spots"), { under: 0, end: 0.3 }).filter(({ at }) => at.y > radius * 2);
    if (sprays) addDomes(spots, { row: sprays.vars.rows - (p.berries > 0.005 ? 2 : 1), size: radius * (head > 1 ? Math.sqrt(head) * 1.15 + 2 : 2.1), hang: 0, vars: sprays.vars }, rng.fork("heads"), sprays.cards);
    else addFlowers(spots, { radius, petals: fine ? p.petals : Math.min(p.petals, 5), head, middle: tintTo(p.flower, "#b99a4e"), triangles: 12_000, stalk, root }, rng.fork("flowers"), petal, wood);
  }
  if (p.berries > 0.005) {
    const radius = (p.berrySize / 2) * (1 + fat * 0.7) * (fine ? 1 : 2.2);
    const bunch = fine ? p.bunch : Math.min(p.bunch, 2);
    const count = Math.max(Math.round(p.berries * (fine ? 85 * clamp(form.area / 4, 0.5, 1.5) : 22)), 1);
    const spots = spotsOf(bush, count, rng.fork("berry spots"), { under: 0.1, end: 0.3 });
    if (sprays) addDomes(spots, { row: sprays.vars.rows - 1, size: radius * (bunch > 1 ? 4.1 + Math.sqrt(bunch) : 2.8), hang: 0.5, vars: sprays.vars }, rng.fork("bunches"), sprays.cards);
    else addBerries(spots, { radius, bunch, triangles: fine ? 24_000 : 900, stalk, root, unripe: tintTo(p.berry, "#8a8f4a") }, rng.fork("berries"), berry, wood);
  }
}

export default defineGenerator({
  /** For `use()`: `ends: 1` with `lumps: 0` gives a hedge piece that is `width` long and joins the next one along x. */
  params: {
    height: num("Height", 1.08, 0.2, 3.2, 0.01),
    width: num("Width", 1.24, 0.25, 3, 0.01),
    depth: num("Depth", 1.2, 0.25, 3, 0.01),
    plan: num("Round to square from above", 0, 0, 1, 0.01),
    flat: num("Round to flat top and sides", 0.12, 0, 1, 0.01),
    top: num("Cone to wide top", 0.12, -1, 1, 0.01),
    ends: num("Free to joined ends", 0, 0, 1, 0.01),
    lift: num("Sits in the ground to bare foot", 0.03, -0.6, 0.45, 0.01),
    lumps: num("Even to lumpy", 0.75, 0, 1, 0.01),
    clip: num("Wild to clipped", 0.25, 0, 1, 0.01),
    stems: num("Stems", 8, 1, 24, 1),
    girth: num("Stem thickness (m)", 0.022, 0.006, 0.09, 0.001),
    forks: num("Forks", 3, 1, 5, 1),
    open: num("Dense to open", 0.12, 0, 1, 0.01),
    crook: num("Straight to crooked", 0.4, 0, 1, 0.01),
    droop: num("Upright to hanging", 0.08, 0, 1, 0.01),
    shoots: num("Free shoots", 0.35, 0, 1, 0.01),
    bark: color("Bark", "#786a5a"),
    cover: num("Leaves", 0.92, 0, 1, 0.01),
    leaf: num("Leaf length (m)", 0.07, 0.015, 0.16, 0.001),
    leafWidth: num("Leaf width / length", 0.52, 0.15, 0.95, 0.01),
    tip: num("Leaf tip: round to pointed", 0.5, 0, 1, 0.01),
    spread: num("Even to mixed colour", 0.55, 0, 1, 0.01),
    foliage: color("Leaves", "#6c8450"),
    flowers: num("Flowers", 0, 0, 1, 0.01),
    flowerSize: num("Flower width (m)", 0.05, 0.012, 0.14, 0.001),
    petals: num("Petals", 5, 4, 12, 1),
    head: num("Flowers in a head", 1, 1, 20, 1),
    flower: color("Flowers", "#c58a96"),
    berries: num("Berries", 0, 0, 1, 0.01),
    berrySize: num("Berry width (m)", 0.014, 0.006, 0.04, 0.001),
    bunch: num("Berries in a bunch", 4, 1, 9, 1),
    berry: color("Berries", "#a3443a"),
    season: num("Spring to late autumn", 0.4, 0, 1, 0.01),
    dead: num("Dead part", 0, 0, 1, 0.01),
    wind: num("Wind", 0, 0, 1, 0.01),
  },
  presets: {
    round: {},
    wild: { height: 1.7, width: 1.9, depth: 1.7, flat: 0, top: 0.6, lift: 0.18, lumps: 1, clip: 0, stems: 9, girth: 0.026, forks: 3, open: 0.9, crook: 0.75, droop: 0.12, shoots: 0.9, cover: 0.6, leaf: 0.07, leafWidth: 0.42, tip: 0.75, spread: 0.8, foliage: "#75854c", season: 0.36 },
    flowering: { height: 1.25, width: 1.55, depth: 1.45, flat: 0.1, top: 0.1, lift: 0, lumps: 0.75, clip: 0.3, stems: 10, shoots: 0.15, leaf: 0.1, leafWidth: 0.6, tip: 0.7, foliage: "#668452", flowers: 0.7, flowerSize: 0.062, petals: 4, head: 15, flower: "#d8b4bd" },
    berries: { height: 1.45, width: 1.2, depth: 1.15, top: 0.4, lift: 0.1, lumps: 0.7, clip: 0.1, stems: 6, girth: 0.028, open: 0.5, droop: 0.4, shoots: 0.6, cover: 0.68, leaf: 0.052, leafWidth: 0.45, tip: 0.65, foliage: "#627d4e", berries: 0.95, berrySize: 0.021, bunch: 5 },
    ball: { height: 0.95, width: 0.95, depth: 0.95, flat: 0, top: 0, lift: 0.02, lumps: 0, clip: 1, stems: 7, open: 0, droop: 0, shoots: 0, cover: 1, leaf: 0.034, leafWidth: 0.55, tip: 0.25, spread: 0.45, foliage: "#64804e" },
    cone: { height: 1.7, width: 0.95, depth: 0.95, flat: 0.62, top: -0.98, lift: 0.01, lumps: 0, clip: 1, stems: 4, girth: 0.03, open: 0, droop: 0, shoots: 0, cover: 1, leaf: 0.034, leafWidth: 0.5, tip: 0.4, spread: 0.45, foliage: "#5f7c50" },
    hedge: { height: 1.2, width: 1.8, depth: 0.6, plan: 1, flat: 0.92, top: -0.08, ends: 1, lift: 0.01, lumps: 0.05, clip: 0.95, stems: 10, girth: 0.02, open: 0, droop: 0, shoots: 0.04, cover: 1, leaf: 0.045, leafWidth: 0.5, tip: 0.6, foliage: "#66834f" },
    groundCover: { height: 0.3, width: 1.5, depth: 1.3, flat: 0.25, top: 0, lift: -0.55, lumps: 0.9, clip: 0.15, stems: 14, girth: 0.008, open: 0.15, crook: 0.7, shoots: 0.5, leaf: 0.04, leafWidth: 0.6, tip: 0.3, foliage: "#6f8a58", flowers: 0.12, flowerSize: 0.026 },
    hanging: { height: 2.3, width: 2.3, depth: 2.1, flat: 0.1, top: 0, lift: 0.04, lumps: 0.7, clip: 0, stems: 14, girth: 0.024, open: 0.86, crook: 0.3, droop: 1, shoots: 0.9, cover: 0.65, leaf: 0.075, leafWidth: 0.3, tip: 0.95, foliage: "#7a8a52", season: 0.25 },
    autumn: { height: 1.5, width: 1.35, depth: 1.3, top: 0.55, lift: 0.14, lumps: 0.8, clip: 0.05, stems: 7, girth: 0.026, open: 0.55, shoots: 0.6, cover: 0.55, leaf: 0.07, leafWidth: 0.62, tip: 0.6, spread: 1, foliage: "#74753c", season: 0.92 },
    winter: { height: 1.4, width: 1.5, depth: 1.4, top: 0.5, lift: 0.1, lumps: 0.6, clip: 0, stems: 11, girth: 0.024, forks: 4, open: 0.3, crook: 0.65, shoots: 0.6, cover: 0, season: 1 },
  },
  groups: {
    Size: ["height", "width", "depth"],
    Shape: ["plan", "flat", "top", "ends", "lift", "lumps", "clip"],
    Branches: ["stems", "girth", "forks", "open", "crook", "droop", "shoots", "bark"],
    Leaves: ["cover", "leaf", "leafWidth", "tip", "spread", "foliage"],
    Flowers: ["flowers", "flowerSize", "petals", "head", "flower"],
    "Fruit and seeds": ["berries", "berrySize", "bunch", "berry"],
    Age: ["season", "dead", "wind"],
  },
  build(p, { rng, style, theme, surface }) {
    const { detail, exaggeration: fat, wear } = style;
    const fine = detail > 0.5;
    const isCards = style.strands && fine && fat < 0.3;
    const shape = rng.fork("shape");
    const waves = Array.from({ length: 12 }, () => shape.range(0, 6.28));
    const longest = Math.max(p.height, p.width, p.depth);
    const leafLength = Math.min(p.leaf * (1 + fat * 0.7), longest * 0.22);
    const lumps = p.lumps * (1 - p.clip * 0.75) * clamp((Math.min(p.height, p.width, p.depth) / longest) * 5);
    // The leaves reach a little over the form, so the form itself is smaller.
    const over = leafLength * lerp(0.5, 0.18, p.clip);
    const spec = { width: Math.max(p.width - over * 2 * (1 - p.ends), 0.12), height: Math.max(p.height - over * 1.2, 0.1), depth: Math.max(p.depth - over * 2, 0.12), plan: p.plan, flat: p.flat, top: p.top, ends: p.ends, lift: p.lift, lumps };
    const form = createForm(spec, waves);
    const least = Math.min(form.half.x, form.half.y, form.half.z);
    const cover = p.cover * (1 - theme.decay * 0.35);
    const leafy = smooth(cover / 0.3);

    // The dense inside fades away in an open bush and when the leaves are gone.
    const solid = smooth((1 - p.open) / 0.65) * smooth((cover - 0.12) / 0.45);
    const gap = Math.min(lerp(least * 0.75, lerp(leafLength * 1.15, leafLength * 0.45, p.clip), solid), least * 0.8);
    const cored = solid > 0.2;
    const turn = shape.range(0, 6.28);
    const tone = createTone(form, { foliage: p.foliage, season: p.season, spread: p.spread, dead: Math.min(p.dead + theme.decay * 0.25, 1), side: new MATHS.Vector3(Math.cos(turn), 0.35, Math.sin(turn)).normalize(), wear });

    const bare = 1 - leafy;
    const large = clamp(Math.sqrt(form.area / 4), 0.6, 1.8);
    // A single stem that forks once carries only a few twigs.
    const twigs = Math.round(Math.min(lerp(lerp(58, 105, p.open), 190, bare) * (fine ? large : 0.3), p.stems * 5 * 2.6 ** p.forks));
    const thin = clamp(p.girth * 0.12, 0.0012, 0.005) * (fine ? 1 : 2.4) * (1 + fat * 0.6);
    const branches = growBranches(form, {
      stems: fine ? p.stems : Math.min(p.stems, 5), forks: fine ? p.forks : Math.min(p.forks, 2), twigs, root: longest * 0.045, girth: Math.min(p.girth * (1 + fat * 0.7), Math.min(p.width, p.depth) * 0.13), thin, crook: p.crook, droop: p.droop,
      sides: fine ? Math.round(isCards && twigs > 24 ? lerp(p.open, 1, bare) : lerp(lerp(0, 2, p.open), 3, bare)) : 0,
      shoots: Math.round(p.shoots * (1 - p.clip * 0.8) * lerp(1, 1.7, p.droop) * (fine ? 80 : 14)), shootLength: least * lerp(0.2, 0.55, p.shoots) * lerp(1, 1.8, p.droop) + leafLength, fine, steps: fine && bare > 0.5 ? 3 : 2,
    }, rng.fork("branches"));

    const [leaf, core, wood, petal, berry, metal] = [new Skin(), new Skin(), new Skin(), new Skin(), new Skin(), new Skin()];
    addWood(branches, fine, bare, isCards, wood);
    const box = cored ? addCore(form.inset(gap), tone, { cell: fine ? Math.max(least * 0.27, longest * 0.075) : longest * 0.3, dark: lerp(0.52, 0.72, p.clip), ends: p.ends, rough: gap * lerp(1.1, 0.35, p.clip) }, core) : null;
    const bush: Bush = { form, branches, solid, root: solid > 0.7 ? gap * 2.2 + leafLength * 0.5 : 0, stalk: Math.max(thin * 0.8, 0.0009), fine, fat };
    let sprays: { cards: Sprays; vars: TwigVars } | null = null;
    if (isCards) {
      const ends = branches.filter(({ twig }) => twig);
      const vars = cardVars({ ...p, leaf: leafLength, cover, thin }, ends);
      sprays = { cards: new Sprays(vars), vars };
      addBlooms(p, bush, rng, sprays, { petal, berry, wood });
      const room = LIGHT * lerp(0.6, 1, detail) - wood.triangles - core.triangles;
      addTwigCards(form, ends, { vars, tone, cover, clip: p.clip, ends: p.ends, droop: p.droop, gap: cored ? gap : null, box, budget: Math.max(room, 1500), late: p.season > 0.6 }, rng.fork("cards"), sprays.cards);
    } else {
      const budget = (fine ? 5200 : 760) * clamp(form.area / 3.9, 0.7, 2.2) * lerp(1, 1.45, Math.max(p.clip ** 3, p.open * (1 - solid))) * (fine ? lerp(0.6, 1, detail) : 1);
      addLeaves(form, branches, { shape: { length: leafLength, width: p.leafWidth, tip: p.tip, triangles: 4 }, cover, budget, clip: p.clip, ends: p.ends, droop: p.droop, gap: cored ? gap : null, box, fine }, tone, rng.fork("leaves"), leaf);
      addBlooms(p, bush, rng, null, { petal, berry, wood });
    }
    addRoot(branches, thin, wood);

    if (theme.ornament > 0.15) addHoops(form, theme.ornament, fine, rng.fork("hoops"), metal);
    if (theme.machinery > 0) addWatering(form, theme.machinery, fine, metal);
    if (theme.decay > 0) addDeadTwigs(form, branches, { amount: theme.decay, thin, fine }, rng.fork("dead twigs"), wood);

    const group = new MATHS.Group();
    const add = (skin: Pick<Skin, "triangles" | "geometry">, material: () => MATHS.Material, bends = true) => skin.triangles > 0 && group.add(new MATHS.Mesh(blow(skin.geometry(), bends ? p.wind : 0, p.height, longest * 0.08), material()));
    add(wood, () => surface({ name: "bark", color: p.bark, texture: barkTexture() }));
    add(core, () => surface({ name: "inside", color: p.foliage, texture: coreTexture(leafLength, p.leafWidth, p.tip) }));
    add(leaf, () => surface({ name: "leaf", color: p.foliage, doubleSided: true, texture: leafTexture(leafLength, clamp(p.season - 0.4 + p.dead * 0.3)) }));
    if (sprays) add(sprays.cards, () => surface({ name: "sprays", color: p.foliage, doubleSided: true, texture: twigTexture(sprays.vars) }));
    add(petal, () => surface({ name: "petal", color: p.flower, doubleSided: true, texture: petalTexture() }));
    add(berry, () => surface({ name: "berry", color: p.berry, texture: berryTexture() }));
    add(metal, () => surface({ name: "metal", color: "#59615a", texture: metalTexture() }), false);
    return group;
  },
});
