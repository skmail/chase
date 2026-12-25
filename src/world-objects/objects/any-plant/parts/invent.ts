import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { SPECIES, type Genes, type Species } from "./genes.ts";
import { lerp } from "./growth.ts";

type Name = keyof typeof SPECIES;
type Trait = keyof Genes;

/** Traits that belong together in nature come from the same parents, so a new plant still looks possible. */
const FORM: Trait[] = ["height", "spread", "stems", "stem", "clear", "girth", "lean", "crook", "forks", "weep", "climb", "leaves", "turn", "angle", "curve", "tilt", "leaf", "leafWidth", "stalk", "frond", "thick"];
const OUTLINE: Trait[] = ["widest", "tip", "foot", "heart", "lobes", "fingers", "holes", "teeth", "fold", "stripes"];
const FLOWER: Trait[] = ["cluster", "spike", "nod", "flowerSize", "petals", "petalWidth", "bell", "disc"];
const COUNTS = new Set<Trait>(["stems", "forks", "leaves", "fingers", "frond", "cluster", "petals"]);

/** Plants that grow in the same way. Only relatives mix their form. */
const HABITS: Name[][] = [
  ["tomato", "pepper"],
  ["fern"],
  ["monstera", "rubberPlant"],
  ["snakePlant", "tulip"],
  ["sunflower", "rubberPlant", "pepper"],
  ["lavender"],
  ["succulent"],
  ["trailingIvy"],
];
const PETALS = ["#e8c63c", "#eeeae0", "#cf5a50", "#8468b4", "#d98fa6", "#dd8a3c"];

function shifted(hex: string, rng: Rng, hue: number, light: number): string {
  return `#${new MATHS.Color(hex).offsetHSL(rng.range(-hue, hue), rng.range(-0.08, 0.08), rng.range(-light, light)).getHexString()}`;
}

/** A plant that does not exist, put together from the traits of real ones. */
export function invent(rng: Rng): Species {
  const habit = rng.pick(HABITS);
  const [a, b]: Species[] = [SPECIES[rng.pick(habit)], SPECIES[rng.pick(habit)]];
  const child: Species = { ...a! };
  const inherit = (traits: Trait[], one: Species, two: Species, loose: number) => {
    const share = rng.range(0, 1);
    for (const trait of traits) {
      const value = lerp(one[trait], two[trait], share) * rng.range(1 - loose, 1 + loose);
      child[trait] = COUNTS.has(trait) ? Math.round(value) : value;
    }
  };
  inherit(FORM, a!, b!, 0.22);
  inherit(OUTLINE, a!, b!, 0.25);
  // Small leaflets keep a simple outline. Broad single leaves can take a new one.
  if (child.frond === 0 && child.leafWidth > 0.35 && child.thick < 0.3 && rng.chance(0.5)) {
    child.lobes = rng.chance(0.5) ? rng.range(0.15, 0.65) : 0;
    child.fingers = rng.int(2, 6);
    child.teeth = rng.range(0, 0.8);
    child.heart = rng.range(0, 0.9);
    child.holes = child.lobes > 0.4 ? rng.range(0, 0.9) : 0;
  }
  const flowering: Name[] = ["tomato", "sunflower", "lavender", "tulip"];
  const [c, d]: Species[] = [SPECIES[rng.pick(flowering)], SPECIES[rng.pick(flowering)]];
  if (rng.chance(0.55) && child.frond < 6) {
    inherit(FLOWER, c!, d!, 0.25);
    child.bloom = child.stems > 3 ? child.stems : rng.int(1, 6);
    child.scape = child.stem < 0.3 ? rng.range(0.6, 0.95) : rng.range(0.08, 0.4);
    child.flowerSize *= child.bloom > 6 ? 0.8 : 1;
    child.flower = shifted(rng.pick(PETALS), rng, 0.02, 0.05);
    child.middle = rng.pick(["#4a2f1a", "#d8b13a", "#c99a2a"]);
  } else child.bloom = 0;
  child.fruit = child.stem > 0.6 && child.weep < 0.4 && rng.chance(0.45) ? rng.int(3, 12) : 0;
  child.fruitSize = rng.range(0.03, 0.09);
  child.fruitLong = rng.chance(0.5) ? rng.range(0.8, 1.2) : rng.range(1.4, 3.6);
  child.fruitColor = rng.pick(["#c43a24", "#d9822b", "#5a3a5e", "#c9472a"]);
  child.age = rng.range(0, 0.35);
  child.thirst = rng.chance(0.15) ? rng.range(0.2, 0.7) : 0;
  child.season = rng.chance(0.2) ? rng.range(0.2, 0.7) : rng.range(0, 0.1);
  child.foliage = shifted(child.foliage, rng, 0.03, 0.05);
  child.bark = shifted(child.bark, rng, 0.02, 0.05);
  return child;
}
