/** Builds objects and paints their textures away from the page, so the page never stops responding. */
import * as MATHS from "../maths/index.ts";
import { type Shapes, type BuildOptions, type Filling, type ParamValue, type Places } from "./contract.ts";
import { findEntry, gather, type WorldObject } from "./library.ts";
import { copyPart, type Part, type Used } from "./mesh.ts";
import { buffersOf } from "./buffers.ts";
import { TRIANGLES } from "./budget.ts";
import { facesOf, Fewer } from "./fewer.ts";
import { NO_GRIPS, type Grips } from "./grips.ts";
import { growParts } from "./moves.ts";
import type { MoveWish, Rig } from "./rig.ts";
import { dress, groundOf, hidesDrawing, isDressed, isEye, trimOf } from "./dress.ts";
import { sizeOf as longest } from "./form.ts";
import { formStyle, keepsShapes, shapeParts, shapeRig, type Shape } from "./stylise.ts";
import type { FormShade } from "./shade.ts";
import { chainOf, lookOf, nameOf, slim, type Chain } from "./slim.ts";
import { showsLaid, showsStrands, STYLES, THEMES, type Style } from "./styles.ts";
import { describeSurface, type SurfaceInfo, type SurfaceSpec } from "./describe.ts";
import { knobsOf } from "./knobs.ts";
import { paintLayers, seedOf, tuned, tuningOf, type Inside, type Tunings } from "./layers.ts";
import type { Space } from "./places.ts";
import { packed, startValues, type RawObject, type RawWish } from "./raw.ts";
import { hasCard, paintLater } from "./drawing/tints.ts";
import { finish, mapsSize, paintHeights, paintMaps, textureKey, type Maps } from "./texture.ts";
import { finishElsewhere, several, shareHelpers, start, type Sheet } from "./together.ts";
import { beginEarly, isBegun, takeEarly, takeReady } from "./ahead.ts";

export interface Variant {
  object: string;
  values: Record<string, ParamValue>;
  options: BuildOptions;
  places: Places;
  textures: Tunings;
  /**
   * `slim` takes away triangles that do not change the picture, `sight` also those that nobody can see, which takes longer,
   * and `chain` sends simpler forms for longer distances in the place of the shapes. See slim.ts and crowd.ts.
   */
  thin?: "slim" | "sight" | "chain";
  /** At most so many. Patterns go into a picture. Without a number about 8,000, and more when the form would break. See fewer.ts. */
  triangles?: number;
  /** Show the full mesh first and report whether it exceeds this target. */
  previewTarget?: number;
  /** With bones for the `moves` of its generator, or only these. See rig.ts. */
  moves?: MoveWish;
  /** The number is a wish: more stay when the form would break without them. */
  gentle?: true;
  /** For a page that draws with plain WebGPU. `values` are then only what differs from the preset. */
  raw?: RawWish;
}
export interface Request {
  id: number;
  variants: Variant[];
  /** Keys of the finished pictures that the page still has. */
  have: string[];
  /** The kinds of surface that have any picture. Their shapes need not wait for a new one. */
  kinds: string[];
  /**
   * A game keeps all its objects, so it says this and a new request does not end the painting of an older one. While `more` are
   * coming the sharp textures wait, because a world can begin with the shapes.
   */
  more?: boolean;
  /**
   * For a game that waits for `done`: each picture comes once, at its full size, and never a small one before it. Such orders wait
   * in a line and each one is answered, so a game can send all of them at once to one worker, which paints equal pictures only once.
   */
  final?: true;
}

/** Asks for the layers of one texture. It does not disturb a build. */
export interface LayersRequest {
  ticket: number;
  variant: Variant;
  surface: string;
}

/** The painters that several workers of one page share. Without them a worker starts its own. */
export interface PaintersRequest {
  painters: MessagePort[];
}
/** Another worker paints these textures already. */
export interface DropRequest {
  drop: readonly string[] | "all";
}

export interface SentMaps {
  surface: SurfaceInfo & { mapsKey: string };
  crisp: boolean;
  maps: Maps<ImageBitmap>;
  final: boolean;
}
export interface SentObject {
  shapes: SentShape[];
  rig: Rig | null;
  grips: Grips;
  /** Only with `thin: "chain"`: what the object consists of. An object with bones has none. */
  members: SentMember[] | null;
  /** Only with `raw`, in the place of the shapes. */
  raw: RawObject | null;
}
export interface SentMember {
  form: string;
  surfaces: SurfaceInfo[];
  /** 16 numbers for each copy. */
  matrices: Float32Array;
}
export type SentShape = Omit<Shape, "material"> & { surface: SurfaceInfo };
export type Reply =
  /** The complete objects. Large pictures are still small ones here. */
  | { id: number; kind: "shapes"; needsReduction: boolean; objects: SentObject[]; forms: [name: string, chain: Chain][]; maps: SentMaps[]; notes: string[]; spaces: Record<string, Space> }
  /** One more object of several is built. */
  | { id: number; kind: "built"; count: number }
  | { id: number; kind: "maps"; maps: SentMaps }
  | { id: number; kind: "done" }
  | { kind: "layers"; ticket: number; inside: Inside | null }
  | { id: number; kind: "failed"; reason: string };

/** Small enough to paint at once, large enough to show the material until the real picture is ready. */
const FIRST_SIZE = 256;
/** What follows a moving slider. */
const LIVE_SIZE = 512;
/** One helper needs a moment for this. A larger one is painted by all of them, strip by strip. */
const EARLY_SIZE = 1024;
/** The sheets of the texture inspector. */
const LAYER_SIZE = 256;
/** How long the worker works before it looks for a newer request. */
const TURN_MS = 25;

const page = self as unknown as { postMessage(reply: Reply, transfer: Transferable[]): void };
const channel = new MessageChannel();
let latest = 0;
let turnStarted = 0;

/** Lets waiting messages in. A timer would add 4 ms each time. */
async function nextTurn(): Promise<void> {
  await new Promise<void>((resolve) => {
    channel.port1.addEventListener("message", () => resolve(), { once: true });
    channel.port1.start();
    channel.port2.postMessage(null);
  });
  turnStarted = performance.now();
}

interface Build {
  parts: Part[];
  /** What other generators made, when it stays apart. */
  used: Used[];
  notes: string[];
  free: Parameters<Filling["free"]>[];
  rig: Rig | null;
  grips: Grips;
  /** Stays with the build, so that a slider need not begin anew. */
  lighter: { fewer?: Fewer; painted: Map<string, { shade?: FormShade }> };
}
/** The last builds, the oldest first. Many changes, such as another texture size, do not change the shape. */
const KEPT_BUILDS = 6;
const builds = new Map<string, Build>();
/** One stand-in material per surface: parts with the same material become one mesh. */
const materials = new Map<string, MATHS.Material>();
const specs = new Map<MATHS.Material, SurfaceSpec>();
/** Windows, doors and other parts of the last objects. */
const shapes: Shapes = new Map();
const KEPT_SHAPES = 300;

/** A fresh copy of what the generator made. The caller may change it and give it away. `others` stand on the stage with it. */
function buildOf(object: WorldObject, values: Variant["values"], options: BuildOptions, filling: Filling, others: number, how: Parameters<typeof growParts>[0] = { isSplit: false }): Build {
  const style = STYLES[options.style] as Style;
  const { detail, exaggeration, wear, form, few, asks, round, head, cord } = style;
  const shows = [showsStrands(STYLES[options.style]), showsLaid(STYLES[options.style])];
  const { machinery, ornament, decay } = THEMES[options.theme];
  // Everything that a generator can read, see BuildContext.
  const key = JSON.stringify([how, object.name, values, filling.places, options.seed, detail, exaggeration, wear, form, few, asks, round, head, cord, shows, machinery, ornament, decay]);
  let build = builds.get(key);
  if (!build) {
    if ([...shapes.values()].reduce((sum, { size }) => sum + size, 0) > KEPT_SHAPES) {
      for (const store of [shapes, materials]) store.clear();
      const alive = new Set([...builds.values()].flatMap(({ parts, used }) => [...parts, ...used.flatMap((one) => one.parts)]).map(({ material }) => material));
      for (const material of specs.keys()) if (!alive.has(material)) specs.delete(material);
    }
    const make = (spec: SurfaceSpec) => {
      const surface = `${spec.doubleSided} ${spec.clear ?? 0} ${spec.burns} ${JSON.stringify(spec.flows)} ${spec.furred} ${textureKey(spec.name, spec.color, spec.texture)}`;
      const material = materials.get(surface) ?? Object.assign(new MATHS.Material(), { name: spec.name });
      materials.set(surface, material);
      specs.set(material, spec);
      return material;
    };
    const notes: string[] = [];
    const free: Parameters<Filling["free"]>[] = [];
    let grips = NO_GRIPS;
    const heard = { ...filling, note: (text: string) => void notes.push(text), free: (...ground: Parameters<Filling["free"]>) => void free.push(ground), grips: (found: Grips) => void (grips = found) };
    const { own, used, rig, without } = growParts(how, object, values, options, make, heard, shapes);
    notes.push(...without);
    const isBody = ({ material }: Part) => !specs.get(material)!.doubleSided && !specs.get(material)!.texture.strands;
    const formed = (some: Part[]) => formStyle(some, style, rig !== null, isBody);
    build = { parts: formed(own), used: used.map((one) => ({ ...one, parts: formed(one.parts) })), notes, free, rig, grips, lighter: { painted: new Map() } };
  }
  builds.delete(key);
  builds.set(key, build);
  if (builds.size > KEPT_BUILDS + others) builds.delete(builds.keys().next().value!);
  // A build from the store tells the same about its places as a new one.
  build.notes.forEach(filling.note);
  build.free.forEach((ground) => filling.free(...ground));
  return { ...build, parts: build.parts.map(copyPart) };
}

/** The shapes with fewer triangles, before the style adds its lines to them. */
function thinned({ parts: built, lighter }: Build, { thin, triangles, gentle, raw, options: { style } }: Variant, isLater: boolean): Part[] {
  // Without the shader of laid walls their corners need no place, so a wall becomes a few large faces.
  const parts = raw ? built.map(({ run: _run, place: _place, ...part }) => part) : built;
  if ((triangles ?? TRIANGLES) < facesOf(parts)) return Object.assign((lighter.fewer ??= new Fewer(parts, parts.map(({ material }) => lookOf(specs.get(material)!)), keepsShapes(STYLES[style]))), { isLater }).within(triangles ?? TRIANGLES, gentle ?? triangles === undefined);
  const sight = thin === "sight" ? { sight: {} } : {};
  return thin === undefined || thin === "chain" ? parts : slim(parts, parts.map(({ material }) => lookOf(specs.get(material)!)), sight);
}

/** What a style measured on a build. The same build with fewer triangles goes on from there. */
function keptFor({ lighter: { painted } }: Build, style: string): { shade?: FormShade } {
  const kept = painted.get(style) ?? {};
  painted.set(style, kept);
  return kept;
}

/** The thread of a style, or its glue tabs. */
function threadOf(color: string): MATHS.Material {
  const material = materials.get(color) ?? Object.assign(new MATHS.Material(), { name: "trim" });
  materials.set(color, material);
  specs.set(material, trimOf(color));
  return material;
}

/** The forms that the page has already. */
const sent = new Set<string>();
type Formed = Omit<Used, "parts"> & { parts: readonly Part[] };
/** Each form of an object under its name, with levels when the page does not have it yet. */
function formsOf(members: readonly Formed[]): { names: string[]; forms: [string, Chain][] } {
  const forms: [string, Chain][] = [];
  const names: string[] = [];
  for (const { parts } of members) {
    const name = nameOf(parts);
    names.push(name);
    if (sent.has(name)) continue;
    sent.add(name);
    // Only bones have no levels, and nothing with bones comes here.
    forms.push([name, chainOf([...parts], parts.map(({ material }) => lookOf(specs.get(material)!)))!]);
  }
  return { names, forms };
}

interface Surface extends Variant {
  info: SurfaceInfo;
  spec: SurfaceSpec;
}

/** From this size on, the helpers paint a texture. */
const SHARED_SIZE = 512;

function* paint({ spec, options, raw }: Surface, size: number) {
  const style = STYLES[options.style];
  const { color, normal, heights } = yield* (raw?.fine ? paintHeights : paintMaps)(seedOf(spec), spec.color, spec.texture, style.wear, style.texture!, size);
  return { color: color.transferToImageBitmap(), normal: normal && normal.transferToImageBitmap(), ...(heights && { heights }) };
}

function toSend({ info, options }: Surface, maps: Maps<ImageBitmap>, final: boolean): SentMaps {
  return { surface: { ...info, mapsKey: info.mapsKey! }, crisp: STYLES[options.style].texture!.crisp, maps, final };
}
const picturesIn = ({ maps }: SentMaps) => [maps.color, ...(maps.sheets ? [maps.sheets.numbers.buffer, maps.sheets.relief.buffer, maps.sheets.strokes.buffer, maps.sheets.plain] : []), ...(maps.normal ? [maps.normal] : []), ...(maps.heights ? [maps.heights.values.buffer] : [])];

/** The textures of the newest shapes on the page. */
interface Job {
  id: number;
  surfaces: Surface[];
  /** It is painted to its end, also when newer ones come. */
  stays: boolean;
}
let waiting: Job | undefined;
let painting = false;
let running: { job: Job; left: Set<Surface> } | undefined;
/** The jobs of a game, and if its next shapes go first. */
const owed: Job[] = [];
let isBuilding = false;
const sizeOf = ({ options, spec }: Surface) => mapsSize(STYLES[options.style].texture!, options, spec.texture);

/** Null when it is not wanted any more. */
const sheetOf = ({ object, values, options, places, spec, raw }: Surface, size: number): Sheet => ({ made: { object, values, options, places }, spec, style: options.style, size, fine: raw?.fine === true, here: raw?.here === true });

async function painted(surface: Surface, size: number, isWanted: () => boolean): Promise<Maps<ImageBitmap> | null> {
  const early = takeEarly(surface.info.mapsKey!, size);
  const elsewhere = early ? await early : size >= SHARED_SIZE ? await finishElsewhere(sheetOf(surface, size), isWanted) : null;
  if (elsewhere) return elsewhere;
  const steps = paint(surface, size);
  for (;;) {
    if (performance.now() - turnStarted > TURN_MS) await nextTurn();
    if (!isWanted()) return null;
    const step = steps.next();
    if (step.done) return step.value;
  }
}

async function paintJob(job: Job): Promise<void> {
  const { surfaces, stays } = job;
  const isEnded = () => (stays ? isBuilding : waiting !== undefined);
  const send = (surface: Surface, maps: Maps<ImageBitmap>, final: boolean) => {
    const finished = toSend(surface, maps, final);
    page.postMessage({ id: job.id, kind: "maps", maps: finished }, picturesIn(finished));
  };
  const left = new Set(surfaces);
  running = { job, left };
  // Always painted to the end, so the texture follows a slider that moves without a stop.
  await several(stays ? [] : surfaces.filter((surface) => sizeOf(surface) > LIVE_SIZE && !isBegun(surface.info.mapsKey!, sizeOf(surface))), () => LIVE_SIZE, async (surface) => send(surface, (await painted(surface, LIVE_SIZE, () => true))!, false));
  await several(surfaces, sizeOf, async (surface) => {
    const maps = isEnded() ? null : await painted(surface, sizeOf(surface), () => !isEnded());
    if (!maps) return;
    send(surface, maps, true);
    left.delete(surface);
  });
  running = undefined;
  if (left.size > 0) {
    if (stays) owed.unshift({ ...job, surfaces: [...left] });
    return;
  }
  page.postMessage({ id: job.id, kind: "done" }, []);
}

/** The same textures for another shape: what is painted now goes on for the newer request, and nothing begins anew. */
function goesOn({ id, surfaces }: Job): boolean {
  if (!running || running.job.stays || waiting) return false;
  const left = new Set([...running.left].map(({ info }) => info.mapsKey));
  if (left.size !== surfaces.length || !surfaces.every(({ info }) => left.has(info.mapsKey))) return false;
  running.job.id = id;
  return true;
}

function nextJob(): Job | undefined {
  if (!waiting) return isBuilding ? undefined : owed.shift();
  const job = waiting;
  waiting = undefined;
  return job;
}

/** One job at a time. A newer one replaces the one that waits, and ends the sharp part of the one that is painted. */
async function paintWaiting(): Promise<void> {
  if (painting) return;
  for (let job = nextJob(); job; job = nextJob()) {
    painting = true;
    await paintJob(job).catch((error: unknown) => fail(job.id, error));
  }
  painting = false;
}

function fail(id: number, error: unknown): void {
  page.postMessage({ id, kind: "failed", reason: error instanceof Error ? (error.stack ?? error.message) : String(error) }, []);
}

/** A game wants every answer. The viewer only wants the newest one. */
const isOwed = ({ more, final }: Request) => more !== undefined || final === true;

/** A surface as its style and the user want it, on an object of this size. */
function surfaceFor(variant: Variant, material: MATHS.Material, size: number): Surface {
  const { options, textures } = variant;
  const style = STYLES[options.style] as Style;
  const made = specs.get(material);
  if (!made) throw new Error(`"${material.name}" was not made with context.surface()`);
  const wanted = tuned(dress(made, style, size), tuningOf(textures, made.name));
  // Laid walls need the shader of the viewer. Without it they have their painted picture.
  const spec = variant.raw ? { ...wanted, laid: undefined } : wanted;
  return { ...variant, info: describeSurface(spec, style, options), spec };
}

async function answer(request: Request): Promise<void> {
  const { id, variants, have, kinds, more, final } = request;
  await nextTurn();
  if (id !== latest && !isOwed(request)) return;
  if (!isOwed(request)) start();
  const toPaint = new Map<string, Surface>();
  const notes = new Set<string>();
  const spaces: Record<string, Space> = {};
  const ready = await Promise.all(
    variants.map(async (variant, i) => {
      const { object: name, places, raw } = variant;
      const object = await findEntry(name).load();
      if (raw) variant.values = startValues(object, raw, variant);
      // The sidebar works with the places of the first object.
      return { object, filling: await gather(object, places, notes, i === 0 ? spaces : {}) };
    })
  );
  const forms: [string, Chain][] = [];
  if (id !== latest && !isOwed(request)) return;
  let needsReduction = false;
  /** The textures need only the first shape. All that follows takes longer, and the helpers have time. */
  const beginTextures = (variant: Variant, { parts }: Build) => {
    const size = longest(parts);
    const surfaces = [...new Set(parts.map(({ material }) => material))].map((material) => surfaceFor(variant, material, size));
    const wanted = surfaces.filter(({ info }) => info.mapsKey && !have.includes(info.mapsKey));
    beginEarly(new Map(wanted.map((surface) => [surface.info.mapsKey!, sheetOf(surface, Math.min(sizeOf(surface), EARLY_SIZE))])));
  };
  const [isLater, drawn] = [await hasCard(), [] as Part[]];
  const buildOne = (variant: Variant, i: number): SentObject => {
    const { values, options } = variant;
    const style = STYLES[options.style] as Style;
    const isChain = variant.thin === "chain";
    const build = buildOf(ready[i]!.object, values, options, ready[i]!.filling, variants.length, { isSplit: isChain && keepsShapes(style), moves: variant.moves });
    const { rig } = build;
    if (variants.length === 1 && !isOwed(request)) beginTextures(variant, build);
    if (variant.previewTarget !== undefined && facesOf(build.parts) > variant.previewTarget) needsReduction = true;
    const parts = thinned(build, variant, isLater);
    const styledRig = rig && shapeRig(rig, parts, style);
    const size = longest(parts);
    const dressedOf = (material: MATHS.Material) => dress(specs.get(material)!, style, size);
    const styled = shapeParts(parts, style, {
      colorOf: ({ material }) => { const spec = specs.get(material)!; return new MATHS.Color(hidesDrawing(spec, style) ? groundOf(spec) : spec.color); }, metresOf: ({ material }) => dressedOf(material).texture.metres, bare: isChain, threadOf, kept: keptFor(build, options.style),
      isPlain: ({ material }) => { const spec = specs.get(material)!; return !isDressed(spec) || isEye(spec) || Boolean(spec.texture.strands && showsStrands(style)); },
    });
    drawn.push(...styled);
    const pixel = style.pixels && 2 ** Math.round(Math.log2(size / style.pixels));
    const surfaceOf = (material: MATHS.Material): SurfaceInfo => {
      const surface = surfaceFor(variant, material, size);
      const { info } = surface;
      if (info.mapsKey && !have.includes(info.mapsKey)) toPaint.set(info.mapsKey, surface);
      return info;
    };
    const all: Formed[] = [...(styled.length > 0 ? [{ parts: styled, matrices: [new MATHS.Matrix4()] }] : []), ...build.used];
    const formed = isChain && !rig ? formsOf(all) : null;
    if (formed) forms.push(...formed.forms);
    const members = formed && all.map(({ parts: own, matrices }, k): SentMember => ({
      form: formed.names[k]!, surfaces: own.map(({ material }) => surfaceOf(material)), matrices: new Float32Array(matrices.flatMap(({ elements }) => elements)),
    }));
    // The lines of a style have no levels, so they come as they are.
    const shapes = (members ? styled.filter(({ hull, creases }) => hull || creases) : styled).map(({ material, ...shape }, k): SentShape => ({
      ...shape, surface: { ...surfaceOf(material), ...(pixel && { pixel }), ...(shape.patches && { patches: `${more === undefined ? i : JSON.stringify([options.seed, values])} ${variant.object} ${k} ${material.name}` }) },
    }));
    page.postMessage({ id, kind: "built", count: i + 1 }, []);
    if (variant.raw) return { shapes: [], rig: null, grips: build.grips, members, raw: packed(styled, styled.map(({ material }) => surfaceOf(material)), styledRig, options, variant.raw.fine) };
    return { shapes, rig: styledRig, grips: build.grips, members, raw: null };
  };
  const objects: SentObject[] = [];
  for (const [i, variant] of variants.entries()) {
    objects.push(buildOne(variant, i));
    if (variants.length === 1) break;
    // Many objects take seconds, and somebody who chose something else must not wait for them. What is built stays in the store.
    await nextTurn();
    if (id !== latest && !isOwed(request)) return;
  }

  await paintLater(drawn);
  // The helpers can have finished meanwhile. Their answers wait at the door.
  await nextTurn();
  const maps = (final ? [] : [...toPaint.values()])
    .flatMap((surface) => {
      const size = sizeOf(surface);
      const ready = takeReady(surface.info.mapsKey!, size);
      if (ready) return toSend(surface, ready, true);
      if (kinds.includes(surface.info.kind)) return [];
      return toSend(surface, finish(paint(surface, Math.min(size, FIRST_SIZE))), size <= FIRST_SIZE);
    });
  const buffers = objects.flatMap(({ shapes }) => shapes).flatMap((shape) => [shape.position, shape.normal, shape.uv, shape.color, shape.hull, shape.creases, shape.bones, shape.weights, shape.patches?.uv, shape.patches?.pixels].flatMap((array) => (array ? [array.buffer] : [])));
  const chains = forms.flatMap(([, { corners, levels }]) => [...corners, ...levels.flatMap(({ index }) => index)].map(({ buffer }) => buffer));
  page.postMessage({ id, kind: "shapes", needsReduction, objects, forms, maps, notes: [...notes], spaces }, [...new Set([...buffers, ...chains, ...objects.flatMap(({ raw }) => (raw ? buffersOf(raw) : []))]), ...maps.flatMap(picturesIn)]);
  for (const { surface, final } of maps) if (final) toPaint.delete(surface.mapsKey);
  const job = { id, surfaces: [...toPaint.values()], stays: isOwed(request) };
  if (job.stays) owed.push(job);
  else if (!goesOn(job)) waiting = job;
  isBuilding = more === true;
  await paintWaiting();
}

async function answerLayers({ ticket, variant: { object: name, values, options, places, textures }, surface }: LayersRequest): Promise<void> {
  const object = await findEntry(name).load();
  const { parts } = buildOf(object, values, options, await gather(object, places, new Set(), {}), 0);
  const made = parts.map(({ material }) => specs.get(material)!).find((spec) => spec.name === surface);
  const { wear, texture } = STYLES[options.style];
  // The inspector shows a map also while the material does without it.
  const painted = made && texture && paintLayers(tuned(made, { ...tuningOf(textures, surface), off: [] }), wear, texture, LAYER_SIZE);
  const inside = painted ? { ...painted, knobs: knobsOf(made), color: made.color, own: made.texture.tuning ?? {} } : null;
  page.postMessage({ kind: "layers", ticket, inside }, painted ? [...painted.layers.map(({ picture }) => picture), ...Object.values(painted.maps)] : []);
}

export function receive(data: Request | LayersRequest | PaintersRequest | DropRequest): void {
  if ("painters" in data) {
    shareHelpers(data.painters);
    return;
  }
  if ("drop" in data) {
    const { drop } = data;
    if (drop === "all") owed.length = 0;
    else for (const job of owed) job.surfaces = job.surfaces.filter(({ info }) => !drop.includes(info.mapsKey!));
    return;
  }
  if ("ticket" in data) {
    void answerLayers(data);
    return;
  }
  latest = data.id;
  isBuilding = isOwed(data);
  answer(data).catch((error: unknown) => {
    fail(data.id, error);
    isBuilding = data.more === true;
    void paintWaiting();
  });
}
