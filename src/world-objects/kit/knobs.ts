/**
 * What can be set in a texture besides the strength of its layers: its colour, and the values of its own drawing, such
 * as rows, joints, rust or grain. Each one is typed data with a range, so the sidebar, code and an agent use the same list.
 */
import type { Param } from "./contract.ts";
import type { TextureVars } from "./draw.ts";
import { createNoise } from "./noise.ts";
import type { SurfaceSpec } from "./describe.ts";

export type Knob = Extract<Param, { kind: "number" | "color" }>;
export type Knobs = Record<string, Knob>;

/** Short names of values that would tell nobody what they do. */
const NAMES: Record<string, string> = { metres: "Metres of one tile", lap: "Overlap", bare: "Bare places", half: "Half shift", irregular: "Unevenness", across: "Across", courses: "Rows of stones", m: "Mortar" };
/** The word for chance in a drawing. `variation` does the same for every texture. */
const HIDDEN = new Set(["salt"]);
/** Red, green and blue of one colour come as three numbers, because a drawing calculates with them. */
const THIRDS = [["R", "G", "B"], ["0", "1", "2"], ["r", "g", "b"], ["Red", "Green", "Blue"]] as const;
const hex = (parts: readonly number[]) => `#${parts.map((part) => Math.round(Math.min(Math.max(part, 0), 255)).toString(16).padStart(2, "0")).join("")}`;

/** The colours that three values make together, by their common beginning. */
function coloursIn(vars: TextureVars): { name: string; keys: string[]; value: string }[] {
  const channel = (key: string) => typeof vars[key] === "number" && vars[key] >= 0 && vars[key] <= 255;
  return Object.keys(vars).flatMap((key) => {
    const ends = THIRDS.find(([first]) => key.endsWith(first));
    if (!ends) return [];
    const name = key.slice(0, -ends[0].length);
    const keys = ends.map((end) => name + end);
    // Three shares of 0 to 1 are no colour.
    if (!keys.every(channel) || Math.max(...keys.map((third) => Number(vars[third]))) <= 1) return [];
    return [{ name, keys, value: hex(keys.map((third) => Number(vars[third]))) }];
  });
}

const labelOf = (key: string) => NAMES[key] ?? key.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/^./, (first) => first.toUpperCase());

function knobOf(key: string, value: number | string): Knob | null {
  const label = labelOf(key);
  if (typeof value === "string") return /^#[0-9a-f]{6}$/i.test(value) ? { kind: "color", label, value } : null;
  if (!Number.isFinite(value)) return null;
  // Whole numbers above 1 are counts, and a tile only closes with whole ones.
  if (Number.isInteger(value) && value > 1) return { kind: "number", label, value, min: 1, max: Math.max(value * 2, 8), step: 1 };
  if (value >= 0 && value <= 1) return { kind: "number", label, value, min: 0, max: 1, step: 0.01 };
  const far = Math.abs(value) * 2;
  return { kind: "number", label, value, min: value < 0 ? -far : 0, max: far, step: Number((far / 100).toPrecision(1)) };
}

const noise = createNoise(5, 64);
/** Whether the drawing can work with these values. Some cannot take a zero, or only a few whole numbers. */
function works({ texture: { pixel } }: SurfaceSpec, vars: TextureVars): boolean {
  try {
    return Array.from({ length: 12 }, (_, i) => pixel(((i * 211) % 1024) + 0.5, ((i * 397) % 1024) + 0.5, noise, [120, 100, 80], vars)).every((point) => point.every(Number.isFinite));
  } catch {
    return false;
  }
}

/** The range in which the drawing works, or nothing. */
function safe(spec: SurfaceSpec, key: string, knob: Knob): Knob | null {
  if (knob.kind === "color") return knob;
  const { min, max, step } = knob;
  const inside = Math.max(step, (max - min) / 50);
  const fits = (value: number) => works(spec, { ...spec.texture.vars, [key]: value });
  const low = [min, min + inside].find(fits);
  const high = [max, max - inside].find(fits);
  return low === undefined || high === undefined ? null : { ...knob, min: low, max: high };
}

/** The values of the drawing of a texture, as the object made them. */
export function knobsOf(spec: SurfaceSpec): Knobs {
  const { vars = {} } = spec.texture;
  const colours = coloursIn(vars);
  const taken = new Set([...HIDDEN, ...colours.flatMap(({ keys }) => keys)]);
  const single = Object.entries(vars).flatMap(([key, value]): [string, Knob][] => {
    // One or two letters would tell nobody what they do.
    const found = taken.has(key) || (key.length < 3 && !NAMES[key]) ? null : knobOf(key, value);
    const knob = found && safe(spec, key, found);
    return knob ? [[key, knob]] : [];
  });
  return Object.fromEntries([...colours.map(({ name, value }): [string, Knob] => [`${name}Colour`, { kind: "color", label: name.length < 2 && !NAMES[name] ? "Second colour" : `${labelOf(name)} colour`, value }]), ...single]);
}

/** The values with those that a person set. What the drawing does not have, or cannot be, is left out. */
export function setVars(spec: SurfaceSpec, own: TextureVars): TextureVars {
  const knobs = knobsOf(spec);
  const colours = new Map(coloursIn(spec.texture.vars ?? {}).map(({ name, keys }) => [`${name}Colour`, keys]));
  const known = Object.entries(own).flatMap(([key, value]): [string, number | string][] => {
    const knob = knobs[key];
    if (!knob || typeof value !== typeof knob.value) return [];
    const thirds = colours.get(key);
    if (thirds) return thirds.map((third, i) => [third, Number.parseInt(String(value).slice(1 + i * 2, 3 + i * 2), 16)]);
    if (knob.kind === "color") return [[key, value]];
    const { min, max, step } = knob;
    return [[key, step === 1 ? Math.round(Math.min(Math.max(Number(value), min), max)) : Math.min(Math.max(Number(value), min), max)]];
  });
  return { ...spec.texture.vars, ...Object.fromEntries(known) };
}
