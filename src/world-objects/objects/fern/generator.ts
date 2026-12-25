import * as MATHS from "../../maths/index.ts";
import { color, defineGenerator, num } from "../../kit/contract.ts";
import { Skin, type Tint } from "../../kit/shape.ts";
import { Sprays } from "../../kit/spray.ts";
import riverStones from "../river-stones/generator.ts";
import type { Cut } from "./parts/blade.ts";
import { addCard, addCurl, addSolid, addStalk, arch, type Frond } from "./parts/grow.ts";
import { frondTexture, plainTexture, rowsOf, stalkTexture, trunkTexture } from "./textures/skins.ts";

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
/** Turns the green of a leaf into the brown of a dead one. */
const DEAD: Tint = [1.5, 0.68, 1.05];
const GOLDEN = 2.39996;

export default defineGenerator({
  params: {
    fronds: num("Fronds", 21, 3, 60, 1),
    long: num("Length of a frond", 0.8, 0.2, 3, 0.01),
    uneven: num("Different lengths", 0.4, 0, 1, 0.01),
    spread: num("Apart on the ground", 0.03, 0, 1.5, 0.01),
    trunk: num("Trunk", 0, 0, 5, 0.05),
    girth: num("Thickness of the trunk", 0.2, 0.08, 0.5, 0.01),
    rise: num("Upright", 0.72, 0, 1, 0.01),
    fall: num("Arching over", 0.55, 0, 1, 0.01),
    stalk: num("Bare stalk", 0.14, 0.05, 0.7, 0.01),
    wide: num("Width of a frond", 0.3, 0.08, 0.9, 0.01),
    widest: num("Widest place", 0.4, 0.04, 0.65, 0.01),
    pairs: num("Pairs of leaflets", 24, 8, 44, 1),
    feathered: num("Feathered leaflets", 0.9, 0, 1, 0.01),
    swept: num("Leaflets point forwards", 0.35, 0, 1, 0.01),
    young: num("Curled young shoots", 2, 0, 16, 1),
    dead: num("Dead fronds below", 1, 0, 24, 1),
    dry: num("Dried out", 0, 0, 1, 0.01),
    leaf: color("Leaf", "#5e7a38"),
    stem: color("Stalk", "#8a7a4e"),
  },
  presets: {
    lady: {},
    sword: { fronds: 26, long: 0.95, rise: 0.8, fall: 0.38, wide: 0.13, widest: 0.42, pairs: 40, feathered: 0, swept: 0.25, stalk: 0.1, young: 0, dead: 2, leaf: "#4c6b34" },
    bracken: { fronds: 9, long: 1.5, uneven: 0.6, spread: 0.55, rise: 0.95, fall: 0.8, stalk: 0.42, wide: 0.86, widest: 0.05, pairs: 12, feathered: 1, swept: 0.4, young: 1, dead: 0, leaf: "#66803a" },
    tree: { fronds: 24, long: 2, uneven: 0.25, trunk: 2.6, girth: 0.22, rise: 0.6, fall: 0.72, stalk: 0.1, wide: 0.34, widest: 0.42, pairs: 30, young: 3, dead: 7, leaf: "#527235" },
    young: { fronds: 3, long: 0.42, rise: 0.92, fall: 0.35, spread: 0.07, young: 9, dead: 0, wide: 0.26, leaf: "#7c9a42", stem: "#87904c" },
    cushion: { fronds: 52, long: 0.62, uneven: 0.75, rise: 0.62, fall: 1, wide: 0.15, widest: 0.3, pairs: 36, feathered: 0.15, swept: 0.15, young: 0, dead: 0, leaf: "#6f9040" },
    dry: { fronds: 13, long: 0.75, uneven: 0.6, rise: 0.5, fall: 0.95, dry: 0.95, dead: 5, young: 0, spread: 0.05 },
  },
  groups: {
    Size: ["fronds", "long", "uneven", "spread"],
    Trunk: ["trunk", "girth"],
    Shape: ["rise", "fall", "stalk"],
    Leaves: ["wide", "widest", "pairs", "feathered", "swept"],
    Age: ["young", "dead", "dry"],
  },
  build(p, { rng, style, theme, surface, use }) {
    const { detail, exaggeration, strands } = style;
    const group = new MATHS.Group();
    const add = (skin: Skin | Sprays, material: MATHS.Material) => {
      if (skin.triangles > 0) group.add(new MATHS.Mesh(skin.geometry(), material));
    };
    const [stalks, greens, trunk] = [new Skin(), new Skin(), new Skin()];
    // One picture for leaves of about the same length.
    const metres = Math.round(Math.min(Math.max(p.long * (1 - p.stalk), 0.03), 3) * 100) / 100;
    const cut: Cut = { wide: Math.min(p.wide * (1 + exaggeration * 0.25), 0.94), widest: p.widest, pairs: p.pairs, feathered: p.feathered, swept: p.swept };
    const rows = rowsOf(cut.wide);
    const cards = new Sprays({ metres, rows });
    const crown = new MATHS.Vector3(0, p.trunk, 0);
    const steps = detail > 0.5 ? Math.max(Math.round(14 * Math.min(Math.sqrt(32 / p.fronds), 1)), 9) : 7;

    const grow = (frond: Omit<Frond, "row" | "thick">, i: number, thick: number) => {
      const whole: Frond = { ...frond, thick, row: i % rows };
      addStalk(stalks, whole, detail, !strands);
      if (strands) addCard(cards, whole, metres, crown, frond.tint === DEAD ? 0.55 : mix(-0.16, 0.5, p.dry));
      else addSolid(greens, whole, cut, detail, rng.fork(`leaf ${i}`));
    };
    const count = Math.max(Math.round(p.fronds * mix(0.55, 1, clamp((detail - 0.2) / 0.8))), 3);
    // Many fronds need a wider crown.
    const foot = (p.trunk > 0 ? p.girth * 0.3 : p.long * 0.032) * Math.max((count / 21) ** 0.7, 1);
    const lying = p.trunk > 0.3 ? 0.03 : 0;
    for (let i = 0; i < count; i++) {
      const own = rng.fork(`frond ${i}`);
      // The youngest stand in the middle and are the steepest.
      const age = (i + 0.5) / count;
      const way = i * GOLDEN + own.range(-0.3, 0.3) * Math.min(26 / count, 1) ** 2;
      const long = p.long * (1 - p.uneven * own.range(0, 0.55)) * mix(0.82, 1, Math.sin(age * 2.6));
      const out = (p.trunk > 0 ? 0 : p.spread) * Math.sqrt(age) + foot * Math.sqrt(age);
      const root = crown.clone().add(new MATHS.Vector3(Math.cos(way) * out, lying - age * 0.006, Math.sin(way) * out));
      const rise = mix(1.5, mix(0.25, 1.32, p.rise), 0.35 + 0.65 * age) + own.range(-0.1, 0.1);
      const fall = p.fall * mix(1.4, 2.4, age) + own.range(-0.15, 0.15) + p.dry * 0.5;
      const light = own.range(0.86, 1.1) * mix(1.08, 0.94, age);
      const brown = clamp(p.dry * 1.15 - own.range(0, 0.22));
      const tint: Tint = [light * mix(1, DEAD[0], brown), light * mix(1, DEAD[1], brown), light * mix(1, DEAD[2], brown)];
      grow({ ...arch({ root, way, long, stalk: p.stalk, rise, fall, floor: 0, steps }, own), tint }, i, long * 0.0075 * Math.min((26 / count) ** 0.7, 1) * (1 + exaggeration * 0.3));
    }
    const dead = Math.round(p.dead * mix(0.6, 1, detail) + theme.decay * 5);
    for (let i = 0; i < dead; i++) {
      const own = rng.fork(`dead ${i}`);
      const way = i * GOLDEN + 1;
      const from = foot * 1.3 + p.long * 0.02;
      const root = crown.clone().add(new MATHS.Vector3(Math.cos(way) * from, lying * 0.4, Math.sin(way) * from));
      const habit = p.trunk > 0.3 ? { rise: own.range(0, 0.35), fall: own.range(1.9, 2.5) } : { rise: own.range(0.3, 0.6), fall: own.range(1.3, 1.8) };
      grow({ ...arch({ root, way, long: p.long * own.range(0.6, 0.85), stalk: p.stalk, floor: 0, steps, ...habit }, own), tint: DEAD }, 100 + i, p.long * 0.007);
    }
    for (let i = 0; i < Math.round(p.young); i++) {
      const own = rng.fork(`curl ${i}`);
      const way = i * GOLDEN + 0.6;
      const out = (p.trunk > 0 ? 0 : p.spread) * Math.sqrt((i + 0.4) / p.young) + foot * 1.12 + p.long * 0.012;
      addCurl(stalks, crown.clone().add(new MATHS.Vector3(Math.cos(way) * out, lying - Math.max(p.long * 0.01, 0.008), Math.sin(way) * out)), { way: way + own.range(-0.6, 0.6), high: p.long * own.range(0.28, 0.62), thick: Math.max(p.long * 0.0095, 0.0025) * (1 + exaggeration * 0.6), detail }, own);
    }

    const sides = Math.max(Math.round(22 * detail), 7);
    if (p.trunk > 0) {
      const [half, bend] = [p.girth / 2, rng.fork("trunk").range(-0.04, 0.04) * p.trunk];
      const path = Array.from({ length: 9 }, (_, i) => new MATHS.Vector3(Math.sin((i / 8) * Math.PI) * bend, -0.05 + (i / 8) * (p.trunk + 0.05 + p.girth * 0.2), 0));
      // A skirt of roots makes its foot wide, and old stalks its head.
      trunk.tube(path, (t) => half * (1 + 0.55 * (1 - t) ** 4 + 0.16 * t ** 6 - (t > 0.99 ? 0.45 : 0)), { sides, crease: 70, shape: (t, angle) => 1 + 0.05 * Math.sin(angle * 3 + t * 5) + 0.03 * Math.sin(angle * 7 - t * 11) });
    } else if (p.spread < 0.2) {
      const size = p.long * 0.05 + p.spread * 0.35;
      trunk.lathe(new MATHS.Vector3(0, -size * 0.3, 0), new MATHS.Vector3(0, 1, 0), [[size * 0.9, 0], [size * 1.05, size * 0.3], [size * 0.85, size * 0.62], [size * 0.3, size * 0.85]], { sides, crease: 80, shape: (_, angle) => 1 + 0.12 * Math.sin(angle * 5) });
    }

    const stalkMaterial = surface({ name: "fern stalk", color: p.stem, texture: stalkTexture });
    if (strands) {
      const rib = new MATHS.Color(p.stem).getHex(MATHS.SRGBColorSpace);
      const part = (shift: number) => Math.round((((rib >> shift) & 255) / 255) * 100) / 100;
      add(cards, surface({ name: "fern frond", color: p.leaf, doubleSided: true, texture: frondTexture(cut, metres, [part(16), part(8), part(0)]) }));
    } else add(greens, surface({ name: "fern leaf", color: p.leaf, doubleSided: true, texture: plainTexture }));
    add(stalks, stalkMaterial);
    add(trunk, surface({ name: "fern roots", color: "#5a4a3a", texture: trunkTexture }));

    if (theme.ornament > 0) {
      const size = Math.max(p.spread * 2 + p.long * 0.5, p.girth * 3, 0.3);
      group.add(use(riverStones, { count: 11, largest: size * 0.24, sizes: 0.2, width: size * 1.25, depth: size * 1.25, heap: 0, hollow: 0.93, flat: 0.3, veins: 0.2 }, 3, 0.4));
    }
    if (theme.machinery > 0) {
      // A pipe that waters the crown.
      const [high, out] = [p.trunk + p.long * 0.75, Math.max(p.long * 0.4, p.girth * 1.2)];
      const pipe = new Skin();
      const path = [[1, -0.03], [1, 0.5], [1, 0.86], [0.93, 0.96], [0.75, 1], [0.4, 0.985], [0.3, 0.95]].map(([x, y]) => new MATHS.Vector3(-out * x!, high * y!, out * x! * 0.2));
      const thick = p.long * 0.014 * (1 + exaggeration);
      pipe.tube(path, thick, { sides: detail > 0.5 ? 9 : 5, crease: 70 });
      pipe.lathe(path.at(-1)!, new MATHS.Vector3(0.25, -1, 0), [[thick * 0.9, -thick], [thick * 1.6, thick], [thick * 3, thick * 3.4], [thick * 2.6, thick * 3.9]], { sides: detail > 0.5 ? 12 : 6 });
      add(pipe, surface({ name: "water pipe", color: "#6d7470", texture: { ...stalkTexture, metres: 0.6, reliefDepth: 0.0004 } }));
    }
    const box = new MATHS.Box3().setFromObject(group);
    group.position.set(-(box.min.x + box.max.x) / 2, 0, -(box.min.z + box.max.z) / 2);
    return new MATHS.Group().add(group);
  },
});
