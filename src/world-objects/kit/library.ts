import type { Filling, Places } from "./contract.ts";
import { LIBRARY, type Entry, type WorldObject } from "./entries.ts";
import { spaceOf, type Space } from "./places.ts";

export { LIBRARY, type Entry, type Meta, type WorldObject } from "./entries.ts";

export function namesIn(family: string): string[] {
  return LIBRARY.filter((entry) => entry.family === family).map(({ name }) => name);
}

export function findEntry(name: string): Entry {
  const entry = LIBRARY.find((candidate) => candidate.name === name);
  if (!entry) throw new Error(`There is no object "${name}" with a generator.ts`);
  return entry;
}

const known = (names: string[]) => names.join(", ") || "none";

/** Loads every object that stands in a place, also inside other objects, and says clearly what is wrong with a name. */
export async function gather(owner: WorldObject, places: Places, notes: Set<string>, spaces: Record<string, Space>): Promise<Filling> {
  const generators = new Map<string, WorldObject>();
  const visit = async (object: WorldObject, inside: Places): Promise<void> => {
    for (const [place, recipes] of Object.entries(inside)) {
      const names = Object.keys(object.places ?? {});
      if (!names.includes(place)) throw new Error(`"${object.name}" has no place "${place}". It has: ${known(names)}`);
      for (const { object: name, preset, settings = {}, places: deeper = {}, textures } of recipes) {
        if (textures) throw new Error(`"${name}" stands in a place, and only the object itself can have "textures"`);
        const part = generators.get(name) ?? (await findEntry(name).load());
        generators.set(name, part);
        if (preset !== undefined && !part.presets[preset]) throw new Error(`"${name}" has no preset "${preset}". It has: ${known(Object.keys(part.presets))}`);
        for (const key of Object.keys(settings)) if (!part.params[key]) throw new Error(`"${name}" has no setting "${key}". It has: ${known(Object.keys(part.params))}`);
        await visit(part, deeper);
      }
    }
  };
  await visit(owner, places);
  return {
    places,
    generators,
    note: (text) => notes.add(text),
    free(place, grounds, own) {
      if (grounds.length > 0) spaces[place] = { ...spaceOf(grounds), own };
    },
  };
}
