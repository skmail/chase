import type * as MATHS from "../../maths/index.ts";
import { choice, color, defineGenerator, num, toggle } from "../../kit/contract.ts";
import type { Tint } from "../../kit/shape.ts";
import { addCut } from "./parts/cut.ts";
import { addTheme, tagOf } from "./parts/extras.ts";
import { clamp, makeOf, mix, Piece, type Role } from "./parts/forms.ts";
import { gathered, type Hung, layAlone, layOnRing, type Solid, shapesOf } from "./parts/lay.ts";
import { lookOf, type Settings } from "./parts/look.ts";
import { addCard, addFuture } from "./parts/modern.ts";
import { addWarded } from "./parts/warded.ts";
import { leatherPixel, metalPixel, nothing, plasticPixel } from "./textures/surfaces.ts";

/** Forged, brass and dark keys hang on the same ring. */
const TONES: readonly Tint[] = [[1, 1, 1], [1.12, 1.04, 0.86], [0.8, 0.77, 0.74], [0.94, 0.94, 0.96]];

export default defineGenerator({
  // Lying down, the key points to -x and its bit to the front. Standing, it stands on its tip and shows its flat side to the front.
  params: {
    length: num("Length", 0.135, 0.05, 0.16, 0.001),
    count: num("Keys", 1, 1, 7, 1),
    different: num("How different the keys are", 0.6, 0, 1, 0.01),
    ringSize: num("Size of the ring", 0.35, 0, 1, 0.01),
    stand: num("Stands up", 0, 0, 1, 0.01),

    kind: choice("Kind", "old key", ["old key", "flat key", "card", "science fiction"]),
    shank: num("Thickness of the shank", 0.034, 0.02, 0.06, 0.001),
    taper: num("Thinner at the end", 0.3, 0, 1, 0.01),
    hollow: num("Hollow end", 0.6, 0, 1, 0.01),
    plasticHead: toggle("Plastic head", false),

    bowSize: num("Size of the bow", 0.31, 0.2, 0.46, 0.005),
    bowWidth: num("Width of the bow", 1.12, 0.6, 1.6, 0.01),
    bowSquare: num("Square bow", 0.05, 0, 1, 0.01),
    bowThick: num("Thickness of the bow", 0.095, 0.05, 0.14, 0.001),
    lobes: num("Lobes", 0, 0, 1, 0.01),
    lobeCount: num("Number of lobes", 3, 3, 8, 1),

    collars: num("Collars", 2, 0, 5, 1),
    collarSize: num("Size of the collars", 0.5, 0, 1, 0.01),
    bitWidth: num("Width of the bit", 0.17, 0.08, 0.3, 0.005),
    bitHeight: num("Height of the bit", 0.2, 0.1, 0.34, 0.005),
    teeth: num("Teeth", 3, 1, 6, 1),
    cuts: num("Depth of the cuts", 0.75, 0, 1, 0.01),
    doubleBit: toggle("Bit on both sides", false),

    pierced: num("Pattern in the bow", 0, 0, 1, 0.01),
    beads: num("Beads on the bow", 0, 0, 1, 0.01),
    finial: num("Finial", 0, 0, 1, 0.01),
    tag: num("Leather tag", 0, 0, 1, 0.01),
    tagForm: num("Width of the tag", 0.4, 0, 1, 0.01),

    rust: num("Rust", 0.1, 0, 1, 0.01),
    uneven: num("Uneven, hand forged", 0.25, 0, 1, 0.01),
    bent: num("Bent", 0, 0, 1, 0.01),

    metalColor: color("Key", "#6f6a63"),
    ringColor: color("Ring and fittings", "#7d766a"),
    plasticColor: color("Plastic", "#d8d5cc"),
    tagColor: color("Leather", "#7a4f33"),
    lightColor: color("Light", "#7fd8d2"),
  },
  groups: {
    Size: ["length", "count", "different", "ringSize", "stand"],
    Shape: ["kind", "shank", "taper", "hollow", "plasticHead"],
    Handles: ["bowSize", "bowWidth", "bowSquare", "bowThick", "lobes", "lobeCount"],
    Details: ["collars", "collarSize", "bitWidth", "bitHeight", "teeth", "cuts", "doubleBit"],
    Ornament: ["pierced", "beads", "finial", "tag", "tagForm"],
    Age: ["rust", "uneven", "bent"],
  },
  presets: {
    "old iron key": {},
    "ornate gold key": { length: 0.15, stand: 1, shank: 0.03, taper: 0.45, bowSize: 0.36, bowWidth: 1.06, bowThick: 0.07, lobes: 0.85, lobeCount: 4, collars: 4, collarSize: 0.85, bitWidth: 0.15, bitHeight: 0.18, teeth: 4, cuts: 0.9, pierced: 0.6, beads: 0.45, finial: 0.7, rust: 0, uneven: 0.05, metalColor: "#b8924c", ringColor: "#a8854a" },
    "modern flat key": { length: 0.068, kind: "flat key", shank: 0.052, bowSize: 0.4, bowWidth: 1.12, bowSquare: 0.28, lobes: 0.3, lobeCount: 3, bitWidth: 0.2, teeth: 3, cuts: 0.85, pierced: 0.4, rust: 0, uneven: 0, metalColor: "#a89f88", ringColor: "#98989a" },
    "small padlock key": { length: 0.05, kind: "flat key", ringSize: 0.7, shank: 0.056, bowSize: 0.46, bowWidth: 1, bowSquare: 0, bitWidth: 0.24, teeth: 1, cuts: 0.7, pierced: 1, tag: 0.7, tagForm: 0.6, rust: 0.05, uneven: 0, metalColor: "#b0a27e", ringColor: "#98989a", tagColor: "#8a3f35" },
    "ring of keys": { length: 0.105, count: 5, different: 0.85, ringSize: 1, bowSize: 0.29, bowThick: 0.085, lobes: 0.2, rust: 0.2, uneven: 0.35 },
    "key card": { length: 0.088, kind: "card", collars: 3, teeth: 3, shank: 0.05, cuts: 0.5, bowWidth: 1, rust: 0, uneven: 0, metalColor: "#b59a5c", ringColor: "#3f6f8c" },
    "science fiction key": { length: 0.14, kind: "science fiction", shank: 0.04, bowSize: 0.36, bowWidth: 0.96, bowSquare: 0.4, bowThick: 0.08, collars: 2, collarSize: 0.6, bitWidth: 0.2, bitHeight: 0.24, teeth: 4, cuts: 0.9, doubleBit: true, pierced: 0.3, rust: 0, uneven: 0, metalColor: "#8b9092", ringColor: "#6f777b", plasticColor: "#3c4246" },
    "rusty key": { length: 0.12, shank: 0.042, taper: 0, hollow: 1, bowSize: 0.36, bowWidth: 0.86, bowSquare: 0.75, bowThick: 0.115, collars: 1, collarSize: 0.8, bitWidth: 0.2, bitHeight: 0.26, teeth: 2, cuts: 0.6, rust: 0.8, uneven: 0.9, bent: 0.55 },
  },
  build(p, { rng, style, theme, surface }) {
    const make = makeOf(style.detail, style.exaggeration, p.count);
    const rust = Math.round(clamp(p.rust + theme.decay * 0.4 + (style.wear - 0.35) * 0.2, 0, 1) * 20) / 20;
    // A card is stiff.
    const age = p.kind === "card" ? { bent: 0, uneven: 0 } : { bent: Math.max(p.bent, theme.decay * 0.2), uneven: p.uneven };

    const hung: Hung[] = Array.from({ length: p.count }, (_, i) => {
      const own = rng.fork(`key ${i}`);
      const change = p.count > 1 ? p.different : 0;
      const other = (value: number, spread: number, low: number, high: number) => clamp(value * (1 + own.range(-spread, spread) * change), low, high);
      const settings: Settings = change === 0 ? p : {
        ...p,
        length: other(p.length, 0.24, 0.045, 0.17), bowSize: other(p.bowSize, 0.2, 0.2, 0.46), bowWidth: other(p.bowWidth, 0.25, 0.6, 1.6), bowSquare: clamp(p.bowSquare + own.range(-0.2, 0.9) * change, 0, 1),
        lobes: clamp(p.lobes + own.range(-0.6, 0.8) * change, 0, 1), lobeCount: own.chance(change) ? own.int(3, 5) : p.lobeCount, collars: Math.round(clamp(p.collars + own.range(-1.4, 1.4) * change, 0, 5)),
        teeth: Math.round(clamp(p.teeth + own.range(-1.6, 1.6) * change, 1, 6)), bitWidth: other(p.bitWidth, 0.25, 0.08, 0.3), bitHeight: other(p.bitHeight, 0.3, 0.1, 0.34),
      };
      const look = lookOf(settings, style.exaggeration);
      const [r, g, b] = own.pick(TONES);
      const piece = new Piece([mix(1, r, change), mix(1, g, change), mix(1, b, change)], [own.range(0, 0.12), own.range(0, 0.12)]);
      const addKey = { "old key": addWarded, "flat key": addCut, card: addCard, "science fiction": addFuture }[p.kind];
      addKey(piece, look, make, own.fork("cuts"));
      if (i === 0) addTheme(piece, theme, look.length, make, own.fork("theme"));
      return { piece, shapes: shapesOf(piece, look.length, age, own.fork("age")) };
    });
    if (p.tag > 0.05) {
      const piece = tagOf(p.tag, p.tagForm, Math.max(p.length, 0.06), make, rng.fork("tag"));
      hung.push({ piece, shapes: shapesOf(piece, p.length, { bent: 0, uneven: 0 }, rng.fork("tag bend")) });
    }

    const solid: Solid = new Map();
    if (hung.length > 1) layOnRing(solid, hung, { size: p.ringSize, length: p.length, isSplit: p.kind !== "old key" }, make, rng.fork("fan"));
    else layAlone(solid, hung[0]!.shapes, p.stand);

    const plain = { draw: nothing, relief: nothing };
    const tuning = { wear: 0.15 + rust * 0.6, gaps: 0.05 + rust * 0.3 };
    const metal = (name: string, own: string) => surface({ name, color: own, texture: { pixel: metalPixel, metres: 0.14, reliefDepth: 0.0004, ...plain, vars: { rust }, tuning } });
    const materials: Record<Role, () => MATHS.Material> = {
      metal: () => metal("key", p.metalColor),
      ring: () => metal("fittings", p.ringColor),
      plastic: () => surface({ name: "plastic", color: p.plasticColor, texture: { pixel: plasticPixel, calm: 0.7, metres: 0.12, reliefDepth: 0.0001, ...plain, vars: { rust }, tuning: { wear: 0.1, gaps: 0 } } }),
      cloth: () => surface({ name: "leather", color: p.tagColor, texture: { pixel: leatherPixel, metres: 0.09, reliefDepth: 0.0004, ...plain, tuning: { wear: 0.2, gaps: 0.1 } } }),
      light: () => surface({ name: "light", color: p.lightColor, burns: "evenly", texture: { pixel: plasticPixel, calm: 0.7, metres: 0.12, reliefDepth: 0.0001, ...plain, vars: { rust: 0 }, tuning: { wear: 0.05, gaps: 0 } } }),
    };
    return gathered(solid, materials);
  },
});
