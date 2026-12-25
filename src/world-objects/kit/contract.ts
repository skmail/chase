import type { Tunings } from "./layers.ts";
import type { SectionName } from "./sections.ts";
import { Group, type Material, type Object3D } from "../maths/index.ts";
import type { Grips } from "./grips.ts";
import type { Moves } from "./moves.ts";
import { layOut, plantOut, type Ground } from "./places.ts";
import { markUsed, toMesh, toParts, type Part } from "./mesh.ts";
import { type MoveWish, type Plays, type Rig, rigOf, setRig } from "./rig.ts";
import { createRng, type Rng } from "./rng.ts";
import { lookOf, slim, type Look } from "./slim.ts";
import { showsLaid, showsStrands, STYLES, THEMES, type Style, type StyleName, type Theme, type ThemeName } from "./styles.ts";
import type { SurfaceSpec } from "./describe.ts";

export type Param =
  | { kind: "number"; label: string; value: number; min: number; max: number; step: number }
  | { kind: "choice"; label: string; value: string; options: readonly string[] }
  | { kind: "toggle"; label: string; value: boolean }
  | { kind: "color"; label: string; value: string }
  /** A list in JSON that a person, a program or an agent writes. The generator says what may stand in it. */
  | { kind: "list"; label: string; value: string; help: string };

export type Schema = Record<string, Param>;
export type ParamValue = number | string | boolean;

type ValueOf<P extends Param> = P extends { kind: "choice"; options: readonly (infer O)[] }
  ? O
  : P["value"];
export type Values<S extends Schema> = { -readonly [K in keyof S]: ValueOf<S[K]> };

export function num(label: string, value: number, min: number, max: number, step: number) {
  return { kind: "number" as const, label, value, min, max, step };
}
export function choice<const O extends readonly string[]>(label: string, value: O[number], options: O) {
  return { kind: "choice" as const, label, value: value as string, options };
}
export function toggle(label: string, value: boolean) {
  return { kind: "toggle" as const, label, value };
}
export function color(label: string, value: string) {
  return { kind: "color" as const, label, value };
}

/** `help` tells a person or an agent how to write it. */
export function list(label: string, help: string, value = "") {
  return { kind: "list" as const, label, value, help };
}

/** One object with its settings, as plain data. So it can be saved, sent to a worker, and written by a person or an agent. */
export interface Recipe {
  object: string;
  preset?: string;
  /** Only what differs from the preset. */
  settings?: Record<string, ParamValue>;
  seed?: number;
  /** How many of them. Each gets a seed of its own. */
  count?: number;
  places?: Places;
  /** How strong the layers of its textures are. Only for the object itself, not for things in its places. */
  textures?: Tunings;
  /** With bones for its `moves`, such as a chest that opens. It then stands as they begin. Animals have theirs without it. A list has only these. */
  moves?: MoveWish;
}
/** What stands in the places of an object. A place that is not named keeps what the object puts there itself. */
export type Places = Record<string, Recipe[]>;

export interface BuildContext {
  /** The only source of randomness. */
  rng: Rng;
  /** Generators read `detail`, `exaggeration` and `wear`. The kit applies the rest. */
  style: Pick<Style, "detail" | "exaggeration" | "wear"> & {
    /** Hair is made of cards with `strands` in their texture. Without it, of solid locks. */
    strands: boolean;
    /** Walls and roofs of `laidSurface` lie by their rule. Without it they are a plain picture, and `LaidSkin` stays bare. */
    laid: boolean;
  };
  /** Generators read `machinery`, `ornament` and `decay`, and add parts to match. */
  theme: Pick<Theme, "machinery" | "ornament" | "decay">;
  /** The only source of materials. */
  surface(spec: SurfaceSpec): Material;
  /**
   * Another object of the world as a part of this one: the tree of a tree house, the chairs of a café. Move and turn what
   * comes back. With the same settings and seed it is the same shape, so many copies cost little.
   * `detail` is a share: 0.6 is enough for a part that one never sees close by, such as the tenth window of a house. Its
   * surface may then be up to 1.6 mm off, and flat faces and round edges need fewer triangles.
   */
  use<S extends Schema>(generator: Generator<S>, settings?: Partial<Values<S>>, seed?: number, detail?: number): Object3D;
  /**
   * What stands in one of the `places`, on its free ground. Several grounds, such as the balconies of a house, each get the
   * whole list. `own` stands there until somebody chooses other things. A place called `soil` is for plants: only their
   * stems need room, and the leaves may reach over its edge. `detail` is the same share as in `use`, for a place that one
   * never sees close by, such as a roof.
   */
  fill(place: string, grounds: readonly Ground[], own?: readonly Own[], detail?: number): Object3D;
  /**
   * The object is built to move, see `moves`: every stance needs the same mesh, so build also what a closed lid hides, and never less of
   * it because the setting is 0.
   */
  moving: boolean;
  /** The movements that somebody asked for. Only an object with bones of its own reads it: what nobody plays is not made. */
  plays: Plays;
  /** Tells what a hand can take and move, for an object with a blueprint. */
  grips(all: Grips): void;
}

export interface Generator<S extends Schema> {
  params: S;
  /** Each preset overrides the defaults and must have its own silhouette. */
  presets: Record<string, Partial<Values<S>>>;
  /** Settings that belong together, under a name from sections.ts: `{ Windows: ["windowWidth", "windowArch"] }`. */
  groups?: Partial<Record<SectionName, readonly (keyof S & string)[]>>;
  /** Where any other object can stand, with a name from sections.ts: `{ roof: "Roof" }`. `build` gives each one to `context.fill()`. */
  places?: Record<string, SectionName>;
  /** Settings of a new variation, where a mix of two presets does not suit the object. The kit mixes the rest. */
  vary?: (rng: Rng) => Partial<Values<S>>;
  /**
   * It is fixed to something in one of its settings: a wall, a sloping roof, the edge of a pot. It then holds on at the
   * origin, may hang below y = 0, and its middle may be off.
   */
  mounted?: true;
  /** It stands in a wall whose face is z = 0, and is seen from +z only. As a part with less `detail` it has no back then. */
  inWall?: true;
  /** Settings that a game can play as movements: `{ Open: { setting: "open", seconds: 0.9, way: "lid" } }`. The kit makes the bones, see moves.ts. */
  moves?: Moves<keyof S & string>;
  /** Metres, y up, standing on y = 0, centred on x and z. An object that moves gets its bones with `setRig`, see rig.ts. */
  build(params: Values<S>, context: BuildContext): Object3D;
}

/** A generator whose parameter types are erased, as the viewer and the checks use it. */
export interface AnyGenerator {
  params: Schema;
  presets: Record<string, Record<string, ParamValue | undefined>>;
  groups?: Partial<Record<SectionName, readonly string[]>>;
  places?: Record<string, SectionName>;
  vary?: (rng: Rng) => Record<string, ParamValue | undefined>;
  mounted?: true;
  inWall?: true;
  moves?: Moves;
  build(params: never, context: BuildContext): Object3D;
}

export function defineGenerator<const S extends Schema>(generator: Generator<S>): Generator<S> {
  return generator;
}

export function presetValues(generator: AnyGenerator, preset: string): Record<string, ParamValue> {
  const values: Record<string, ParamValue> = {};
  for (const [key, param] of Object.entries(generator.params)) {
    values[key] = generator.presets[preset]?.[key] ?? param.value;
  }
  return values;
}

export interface BuildOptions {
  seed: number;
  style: StyleName;
  theme: ThemeName;
  /** Points along one side of each texture, or the most of them when there is a density. */
  resolution: number;
  /** Points for each metre of a surface. A small part then has a small texture, and everything is equally sharp. */
  density?: number;
}
/** What decides the size of a texture. */
export type Sharpness = Pick<BuildOptions, "resolution" | "density">;

/** Copies in a place are of this many kinds, so many of them still cost little. */
const KINDS = 4;

/** The parts in the places of one object, with their generators. See `gather` in library.ts. */
/** A thing that belongs in a place from the start. */
export interface Own extends Omit<Recipe, "places"> {
  generator: AnyGenerator;
}
export interface Filling {
  places: Places;
  generators: ReadonlyMap<string, AnyGenerator>;
  /** Hears of parts that found no room. */
  note(text: string): void;
  /** Hears of the free ground of the object itself, not of the things on it. */
  free(place: string, grounds: readonly Ground[], own: readonly Recipe[]): void;
  /** See `BuildContext.moving` and `plays`. */
  moving?: true;
  plays?: Plays;
  /** Hears of the bones of the object itself. Used objects stand still. */
  rig?(rig: Rig): void;
  /** Hears what a hand can take on the object itself. */
  grips?(all: Grips): void;
}

/** How far the surface of a used part may move, in metres, when its share of detail is close to 0. */
const COARSEST = 0.004;
/** What was used before, so the windows of the next house are ready. The materials must live as long. */
export type Shapes = Map<unknown, Map<string, Object3D>>;

/** Runs the generator with any kind of surface, so a worker can build without a GPU. What it used is still apart. */
export function growObject(
  generator: AnyGenerator,
  values: Record<string, ParamValue>,
  options: BuildOptions,
  surface: BuildContext["surface"],
  filling?: Filling,
  made: Shapes = new Map()
): Object3D {
  const style: Style = STYLES[options.style];
  const theme: Theme = THEMES[options.theme];
  const looks = new Map<Material, Look>();
  const look = [style.detail, style.exaggeration, style.wear, showsStrands(style), showsLaid(style), theme.machinery, theme.ornament, theme.decay, ...(filling?.moving ? ["moving"] : [])];
  const make = (other: AnyGenerator, values: Record<string, ParamValue>, seed: number, places?: Places, share = 1, within = 1): Object3D => {
    const shapes = made.get(other) ?? new Map<string, Object3D>();
    made.set(other, shapes);
    const key = JSON.stringify([look, seed, values, places, share, within]);
    let shape = shapes.get(key);
    if (!shape) {
      shape = other.build(values as never, contextFor(seed, places, share));
      // A part of a part becomes simpler together with it.
      if (share < 1 && within === 1) {
        const parts = toParts(shape);
        const rig = rigOf(shape);
        shape = new Group().add(...slim(parts, parts.map(({ material }) => looks.get(material)!), { error: (1 - share) * COARSEST, inWall: other.inWall }).map((part) => toMesh(part)));
        // Its bones stay, so the object that takes it can still bring it into a pose.
        if (rig) setRig(shape, rig);
      }
      shapes.set(key, markUsed(shape));
    }
    return shape.clone();
  };
  const contextFor = (seed: number, places: Places = {}, share = 1, isWhole = false): BuildContext => ({
    rng: createRng(seed),
    style: { detail: style.detail * share, exaggeration: style.exaggeration, wear: style.wear, strands: showsStrands(style), laid: showsLaid(style) },
    theme: { machinery: theme.machinery, ornament: theme.ornament, decay: theme.decay },
    surface(spec) {
      const material = surface(spec);
      looks.set(material, lookOf(spec));
      return material;
    },
    use: (other, settings = {}, own = 1, detail = 1) =>
      make(other, Object.fromEntries(Object.entries(other.params).map(([name, param]) => [name, settings[name] ?? param.value])), own, {}, share * detail, share),
    moving: filling?.moving === true,
    plays: (isWhole && filling?.plays) || "usual",
    grips: (all) => void (isWhole && filling?.grips?.(all)),
    fill(place, grounds, own = [], detail = 1) {
      const { [place]: chosen } = places;
      if (isWhole) filling?.free(place, grounds, own.map(({ generator: _generator, ...recipe }) => recipe));
      const wanted: (Recipe & { generator?: AnyGenerator })[] = chosen ?? [...own];
      if (wanted.length === 0) return new Group();
      // Only what somebody chose is missed when it finds no room.
      const note = (text: string) => chosen && filling?.note(text);
      if (grounds.length === 0) note(`${place}: no free ground`);
      return (place === "soil" ? plantOut : layOut)(grounds, createRng(seed).fork(`place ${place}`), note, (spot) =>
        wanted.flatMap(({ object, preset, settings, seed: first = 1, count = 1, places: inside, generator: mine }) => {
          const other = mine ?? filling!.generators.get(object)!;
          const values = { ...presetValues(other, preset ?? Object.keys(other.presets)[0]!), ...settings };
          return Array.from({ length: count }, (_, i) => ({ name: object, shape: make(other, values, first + ((spot * count + i) % KINDS), inside, share * detail, share) }));
        })
      );
    },
  });
  const object = generator.build(values as never, contextFor(options.seed, filling?.places, 1, true));
  const rig = rigOf(object);
  if (rig) filling?.rig?.(rig);
  return object;
}

/** One list of triangles for each material. */
export function runGenerator(...how: Parameters<typeof growObject>): Part[] {
  return toParts(growObject(...how));
}
