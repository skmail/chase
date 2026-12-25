import type { AnyGenerator } from "./contract.ts";

/**
 * The names of sections in the sidebar, each with its own icon (Phosphor, fill, or drawn in `src/ui/icons.ts`), so two sections of an object never
 * look the same. A generator takes the names of its groups and places from this list.
 */
export const SECTIONS = {
  Compare: "square-split-horizontal",
  Designs: "images",
  Blueprint: "pencil-ruler",
  Size: "ruler",
  Shape: "cube",
  Body: "cylinder",
  Base: "align-bottom",
  Top: "align-top",
  Frame: "line-segments",
  Walls: "wall",
  Windows: "window",
  "Window form": "app-window",
  Doors: "door",
  Balconies: "balcony",
  Roof: "roof",
  "Roof covering": "solar-roof",
  Stairs: "stairs",
  Ends: "link-simple",
  Rooms: "door-open",
  Tower: "castle-turret",
  Cabin: "cable-car",
  Legs: "legs",
  Head: "cat",
  Ears: "ear",
  Eyes: "eye",
  Skin: "fingerprint",
  Belt: "belt",
  Nose: "mask-happy",
  Mouth: "smiley",
  Horns: "crown-simple",
  Hair: "scissors",
  Seat: "chair",
  Back: "office-chair",
  Arms: "couch",
  Shelves: "books",
  Drawers: "dresser",
  Worktop: "cooking-pot",
  Handles: "hand-palm",
  Basin: "bathtub",
  Bowls: "bowl-food",
  Stem: "columns",
  Rim: "circle-half",
  Water: "drop",
  Fire: "flame",
  "Fire and ropes": "campfire",
  Light: "lamp",
  Trunk: "tree",
  Branches: "git-branch",
  Leaves: "leaf",
  Flowers: "flower",
  "Fruit and seeds": "cherries",
  Plants: "potted-plant",
  Ground: "mountains",
  Around: "map-pin",
  Counter: "storefront",
  Goods: "shopping-bag",
  Load: "package",
  Basket: "basket",
  Envelope: "parachute",
  Sails: "sailboat",
  Wings: "airplane-tilt",
  Tail: "fish-simple",
  Wheels: "tire",
  Engine: "engine",
  Pipes: "pipe",
  Equipment: "toolbox",
  Blade: "knife",
  Ornament: "sparkle",
  Pattern: "checkerboard",
  Material: "paint-roller",
  "Second kind": "number-circle-two",
  "Third kind": "number-circle-three",
  "Fourth kind": "number-circle-four",
  Borders: "intersect",
  Traces: "footprints",
  Neighbours: "grid-nine",
  Look: "t-shirt",
  Movement: "person-simple-run",
  Age: "hourglass-medium",
  Details: "puzzle-piece",
  Colours: "palette",
  Patches: "palette",
  Textures: "swatches",
  Layers: "stack-simple",
  Maps: "circles-three",
  Style: "paint-brush-broad",
  Mesh: "polygon",
  Export: "download-simple",
} as const;
export type SectionName = keyof typeof SECTIONS;

/**
 * Sections that belong together share one icon on the rail, or it gets so many that they look alike. The first one that
 * an object has gives the icon and the name, and the others follow it on the page.
 */
const KIN: readonly (readonly string[])[] = [
  ["Size", "Shape", "Body"],
  ["Head", "Eyes", "Nose", "Mouth"],
  ["Roof", "Roof covering", "Tower"],
  ["Walls", "Frame"],
  ["Windows", "Window form", "Balconies"],
  ["Doors", "Rooms", "Stairs"],
  ["Seat", "Arms"],
  ["Legs", "Base", "Wheels"],
  ["Shelves", "Drawers"],
  ["Top", "Rim", "Worktop"],
  ["Stem", "Trunk", "Branches"],
  ["Leaves", "Flowers", "Fruit and seeds"],
  ["Water", "Pipes", "Basin"],
  ["Light", "Fire"],
  ["Wings", "Tail"],
  ["Cabin", "Engine"],
  ["Details", "Equipment", "Handles", "Ornament", "Pattern"],
  ["Goods", "Load", "Around", "Ground"],
  ["Colours", "Material", "Look", "Age"],
  ["Second kind", "Third kind", "Fourth kind", "Borders"],
  ["Mesh", "Export"],
];
/** How all of it looks, and the file. They have the same place at the end of every rail. */
const LAST = ["Colours", "Textures", "Style", "Mesh"];

/** The icons of the rail with the sections of each, in the order of the page. */
export function stopsOf<Name extends string>(names: readonly Name[]): Name[][] {
  const isHere = (name: string): name is Name => (names as readonly string[]).includes(name);
  const familyOf = (name: string) => (KIN.find((family) => family.includes(name)) ?? [name]).filter(isHere);
  const all = [...new Map(names.map((name) => [familyOf(name)[0], familyOf(name)])).values()];
  // The page of a thing that stands on the object, and that of a texture, keep their order.
  const heads = isHere("Textures") ? LAST.map((name) => familyOf(name)[0]) : [];
  const last = heads.flatMap((head) => all.filter((family) => family[0] === head));
  return [...all.filter((family) => !last.includes(family)), ...last];
}

/** Larger than the rule allows, from before the rule. */
const LARGE = new Set(["Basin"]);

/** What is wrong with the sections of an object: each number, choice and switch in one of them, and 2 to 9 in each. A list fills one alone. */
export function sectionFaults({ params, groups }: AnyGenerator): string[] {
  if (!groups) return [];
  const sorted = Object.values(groups).flat();
  const lost = Object.entries(params).flatMap(([key, { kind }]) => {
    const times = sorted.filter((other) => other === key).length;
    return times > 1 || (times === 0 && kind !== "color") ? [`"${key}" is in ${times} groups`] : [];
  });
  const uneven = Object.entries(groups).filter(([group, keys]) => (keys.length < 2 || keys.length > 9) && !LARGE.has(group) && params[keys[0]!]?.kind !== "list");
  return [...lost, ...uneven.map(([group, keys]) => `the group ${group} has ${keys.length} settings, and 2 to 9 are allowed`)];
}
