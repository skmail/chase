import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { SPECIES, type Genes, type Species } from "./genes.ts";
import { clamp, lerp } from "./growth.ts";

type Name = keyof typeof SPECIES;
type Trait = keyof Genes;

/** Traits that belong together in nature come from the same parents, so a new species still looks possible. */
const FORM: Trait[] = ["height", "width", "clear", "peak", "flat", "girth", "bottle", "lean"];
const BRANCHES: Trait[] = ["leader", "boughs", "whorl", "angle", "curve", "forks", "layers", "weep", "crook"];
const LEAVES: Trait[] = ["leaf", "leafWidth", "cover"];
const FOOT: Trait[] = ["flare", "stilts"];

const TALL: Name[] = ["oak", "spruce", "scotsPine", "birch", "willow", "cypress", "acacia", "cherry", "baobab", "mangrove"];

const blendColors = (a: string, b: string, share: number) => `#${new MATHS.Color(a).lerp(new MATHS.Color(b), share).getHexString()}`;

function shifted(hex: string, rng: Rng, hue: number, light: number): string {
  return `#${new MATHS.Color(hex).offsetHSL(rng.range(-hue, hue), rng.range(-0.08, 0.08), rng.range(-light, light)).getHexString()}`;
}

/** A species that does not exist, put together from the traits of real ones. */
export function invent(rng: Rng): Species {
  const child: Species = { ...SPECIES.oak };
  const inherit = (traits: Trait[], from: readonly Name[], loose: number) => {
    const [a, b]: Species[] = [SPECIES[rng.pick(from)], SPECIES[rng.pick(from)]];
    const share = rng.range(0, 1);
    for (const trait of traits) child[trait] = lerp(a![trait], b![trait], share) * rng.range(1 - loose, 1 + loose);
    return [a!, b!, share] as const;
  };

  // Palms and bamboo are built in another way than all other trees, so they only vary in themselves.
  const kind = rng.range(0, 1);
  if (kind < 0.09) {
    Object.assign(child, SPECIES.coconutPalm);
    inherit([...FORM, "leaf", "boughs", "angle", "curve"], ["coconutPalm"], 0.45);
    child.clear = clamp(child.clear, 0.55, 0.95);
    child.bottle = rng.chance(0.35) ? rng.range(0.3, 1) : 0;
    child.stems = rng.chance(0.25) ? rng.int(2, 5) : 1;
  } else if (kind < 0.14) {
    Object.assign(child, SPECIES.bamboo);
    inherit([...FORM, ...BRANCHES, "leaf", "stems"], ["bamboo"], 0.4);
  } else {
    inherit(FORM, TALL, 0.2);
    inherit(BRANCHES, TALL, 0.2);
    const [a, b, share] = inherit(LEAVES, TALL, 0.25);
    child.foliage = blendColors(a.foliage, b.foliage, share);
    const [c, d, part] = inherit(FOOT, TALL, 0.3);
    child.bark = blendColors(c.bark, d.bark, part);
    child.stems = rng.chance(0.15) ? rng.int(2, 4) : 1;
    child.bloom = rng.chance(0.22) ? rng.range(0.15, 0.95) : 0;
    child.flower = rng.pick(["#f4bfd0", "#f3efe2", "#c9a3dc", "#e9c95a", "#d9604f"]);
    // Red and golden leaves exist too, but most trees are green.
    if (rng.chance(0.14)) child.foliage = rng.pick(["#8d4a35", "#b8923c", "#6d4a55"]);
  }
  if (child.stilts < 0.35) child.stilts = 0;
  child.foliage = shifted(child.foliage, rng, 0.035, 0.05);
  child.bark = shifted(child.bark, rng, 0.02, 0.07);
  return child;
}
