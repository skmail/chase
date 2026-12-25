import * as MATHS from "../../maths/index.ts";
import { choice, defineGenerator, list, num, type Values } from "../../kit/contract.ts";
import type { SurfaceSpec } from "../../kit/describe.ts";
import type { Rng } from "../../kit/rng.ts";
import { Skin } from "../../kit/shape.ts";
import grassClump from "../grass-clump/generator.ts";
import { createField, type Settings } from "./parts/field.ts";
import { fringeSurface, groundSurface, KINDS, type Kind } from "./parts/kinds.ts";
import { addFringe } from "./parts/fringe.ts";
import { createClouds, createLayout, WHERE, type Plan, type Where } from "./parts/layout.ts";
import { addLeaf, addStone, addTwig, findSpots, standAt, type Scene } from "./parts/scatter.ts";
import { buildSheet, placeTexture } from "./parts/sheet.ts";
import { addCover, addSlabs } from "./parts/themed.ts";
import { mixedSurface } from "./textures/mixed.ts";
import { litter, metal } from "./textures/small.ts";
import { nothing } from "./textures/soil.ts";

// A cliff has the same ground on its top.
export { GROUNDS, groundSurface, KINDS, type Kind } from "./parts/kinds.ts";

/** Stones of these kinds were broken and not worn round by water. */
const BROKEN = new Set<Kind>(["gravel", "rock", "ash", "cracked earth"]);

/** Grass that grows out of trodden ground: few shoots and hardly any seed stems. */
const CLUMP = { height: 0.16, tillers: 16, crown: 0.03, width: 0.004, splay: 0.7, heads: 0, dead: 0, broken: 0, leaf: "#78844f", straw: "#a29a6c" };

/** A wider piece with two kinds and nothing else keeps two pictures that repeat, because one picture over all of it would be blurred. */
const WIDEST = 8;
const CORNERS = `The kinds at the four corners of a tile, in this order: back left, back right, front left, front right, for example ["sand", "sand", "grass", "snow"].
Tiles with the same seam number and the same kinds at the corners that they share join without a seam, whatever else they set. Take the kinds from a map with one kind
for each crossing of the grid. Empty: the neighbours have the same settings. The kinds are: ${KINDS.join(", ")}.`;

const params = {
  width: num("Width", 4, 0.5, 40, 0.1),
  depth: num("Depth", 4, 0.5, 40, 0.1),
  outline: choice("Outline", "tile", ["tile", "patch"]),
  relief: num("Relief", 0.3, 0, 1, 0.01),
  level: num("Flat middle", 0.6, 0, 1, 0.01),
  hollows: num("Puddle hollows", 0, 0, 1, 0.01),
  tracks: num("Cart tracks", 0, 0, 1, 0.01),
  footprints: num("Footprints", 0, 0, 1, 0.01),
  hooves: num("Hoof prints", 0, 0, 1, 0.01),
  kind: choice("Kind", "earth", KINDS),
  kindScale: num("Size of its stones and blades", 1, 0.5, 2, 0.05),
  kindTone: num("Tone of the first kind", 0, -1, 1, 0.01),
  second: choice("Second kind", "grass", KINDS),
  blend: num("Share of the second kind", 0, 0, 1, 0.01),
  secondWhere: choice("Where it lies", "patches", WHERE),
  secondScale: num("Size of its stones and blades", 1, 0.5, 2, 0.05),
  secondTone: num("Its tone", 0, -1, 1, 0.01),
  third: choice("Third kind", "moss", KINDS),
  thirdShare: num("Share of the third kind", 0, 0, 1, 0.01),
  thirdWhere: choice("Where it lies", "patches", WHERE),
  thirdScale: num("Size of its stones and blades", 1, 0.5, 2, 0.05),
  thirdTone: num("Its tone", 0, -1, 1, 0.01),
  fourth: choice("Fourth kind", "gravel", KINDS),
  fourthShare: num("Share of the fourth kind", 0, 0, 1, 0.01),
  fourthWhere: choice("Where it lies", "patches", WHERE),
  fourthScale: num("Size of its stones and blades", 1, 0.5, 2, 0.05),
  fourthTone: num("Its tone", 0, -1, 1, 0.01),
  border: num("Border, hard to wide", 0.35, 0, 1, 0.01),
  ragged: num("Ragged border", 0.5, 0, 1, 0.01),
  settle: num("On the high places, or in the low ones", 1, -1, 1, 0.01),
  tone: num("Tone, dark to light", 0, -1, 1, 0.01),
  wet: num("Wet", 0, 0, 1, 0.01),
  water: num("Standing water", 0, 0, 1, 0.01),
  glow: num("Glow in the cracks of lava", 0, 0, 1, 0.01),
  corners: list("Kinds at the corners", CORNERS),
  middle: num("Own kinds in the middle", 0.5, 0, 1, 0.01),
  seam: num("Seam number", 0, 0, 999, 1),
  placeX: num("Place in the world along x", 0, -2000, 2000, 0.1),
  placeZ: num("Place in the world along z", 0, -2000, 2000, 0.1),
  plants: num("Clumps of grass", 0.1, 0, 1, 0.01),
  leaves: num("Fallen leaves", 0, 0, 1, 0.01),
  stones: num("Larger stones", 0.1, 0, 1, 0.01),
  twigs: num("Twigs", 0, 0, 1, 0.01),
};
type Wishes = Values<typeof params>;

const isKind = (value: unknown): value is Kind => (KINDS as readonly unknown[]).includes(value);
/** The kinds at the corners, or null. A word that is no kind takes the first kind of the tile. */
function readCorners({ corners, kind }: Wishes): Kind[] | null {
  const read = parsed(corners);
  if (!Array.isArray(read) || read.length !== 4) return null;
  return read.map((value) => (isKind(value) ? value : (kind as Kind)));
}
/** The list as text, or as a program gives it. */
function parsed(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

const layer = (kind: string, share: number, where: string, scale: number, tone: number) => ({ kind: kind as Kind, share, where: where as Where, scale, tone });
/** What one picture for the whole piece shows, or null when a picture that repeats is enough. */
function planOf(p: Wishes, seed: number): Plan | null {
  const others = [layer(p.second, p.blend, p.secondWhere, p.secondScale, p.secondTone), layer(p.third, p.thirdShare, p.thirdWhere, p.thirdScale, p.thirdTone), layer(p.fourth, p.fourthShare, p.fourthWhere, p.fourthScale, p.fourthTone)];
  const corners = readCorners(p);
  const isTwo = p.blend > 0 && p.blend < 1 && (p.second !== p.kind || p.secondTone !== p.kindTone || p.secondScale !== p.kindScale);
  const isMore = p.thirdShare > 0 || p.fourthShare > 0 || (p.blend > 0 && p.secondWhere !== "patches") || corners !== null;
  const isUsed = Math.max(p.water, p.footprints, p.hooves, p.seam) > 0;
  if (!isMore && !isUsed && !(isTwo && Math.max(p.width, p.depth) <= WIDEST)) return null;
  const { width, depth, middle, border, ragged, settle, water, tracks, footprints, hooves, glow, seam } = p;
  return {
    width, depth, isPatch: p.outline === "patch", seed, seam, x: seam > 0 ? p.placeX : 0, z: seam > 0 ? p.placeZ : 0,
    layers: [layer(p.kind, 1, "patches", p.kindScale, p.kindTone), ...others.map((one) => (one.share > 0 ? one : { ...one, kind: p.kind as Kind, scale: 1, tone: 0, share: 0 }))],
    corners, middle, border, ragged, settle, water, tracks, footprints, hooves, glow,
  };
}

/** The settings of the mesh, with and without a picture of its own. */
function settingsOf(p: Wishes, plan: Plan | null, exaggeration: number): Settings {
  const alone = plan ? {} : { tone: p.tone + p.kindTone };
  return { ...p, kind: p.kind as Kind, second: p.second as Kind, blend: plan ? 0 : p.blend, isPatch: p.outline === "patch", exaggeration, isMixed: plan !== null, scale: p.kindScale, ...alone };
}

/** One kind, or two on a wide piece: their pictures repeat, and all ground of the same kind shares them. */
function addKinds(field: ReturnType<typeof createField>, detail: number, rng: Rng, add: (skin: Skin, spec: SurfaceSpec) => void, { glow, hasFringe }: { glow: number; hasFringe: boolean }): void {
  const { kind, second, blend, scale } = field.settings;
  const [main, other] = buildSheet(field, detail, placeTexture(field, rng.fork("turn").range(0, Math.PI * 2)));
  add(main, groundSurface(kind, { scale, glow }));
  if (other.triangles > 0) add(other, groundSurface(second, { scale, glow }));
  if (!hasFringe || blend <= 0 || blend >= 1 || kind === second) return;
  const loose = new Skin();
  addFringe(loose, field, detail, rng.fork("fringe").range(0, 1));
  if (loose.triangles > 0) add(loose, fringeSurface(second));
}

export default defineGenerator({
  params,
  presets: {
    earthTile: { stones: 0.12, plants: 0.04 },
    meadow: { kind: "grass", second: "earth", width: 6, depth: 4, relief: 0.5, plants: 0.35, stones: 0.02, blend: 0.12 },
    mudPuddles: { kind: "mud", width: 4, depth: 3, relief: 0.45, hollows: 0.7, wet: 0.55, tracks: 0.55, plants: 0, stones: 0.05 },
    beachSand: { kind: "sand", second: "pebbles", width: 6, depth: 3.2, relief: 0.4, plants: 0, stones: 0.03 },
    gravel: { kind: "gravel", second: "earth", outline: "patch", width: 3.6, depth: 2.4, relief: 0.35, plants: 0, stones: 0.15 },
    riverPebbles: { kind: "pebbles", second: "sand", blend: 0.3, width: 5, depth: 2.2, relief: 0.5, plants: 0, stones: 0.4 },
    forestFloor: { kind: "forest floor", width: 4, depth: 4.8, relief: 0.6, leaves: 0.4, twigs: 0.4, plants: 0.06, stones: 0.06, tone: -0.1 },
    crackedEarth: { kind: "cracked earth", second: "sand", width: 3, depth: 4.4, relief: 0.2, plants: 0, stones: 0.05 },
    bareRock: { kind: "rock", second: "grass", blend: 0.16, width: 3.2, depth: 5, relief: 0.8, plants: 0.05, stones: 0.12 },
    snow: { kind: "snow", second: "earth", width: 8, depth: 3.6, relief: 0.6, plants: 0, stones: 0.02 },
    earthPatch: { kind: "earth", second: "grass", outline: "patch", width: 3, depth: 2.7, relief: 0.35, blend: 0.36, plants: 0.4, stones: 0.12 },
    oldPath: { kind: "meadow", second: "dry grass", blend: 0.3, third: "earth", thirdShare: 0.4, thirdWhere: "path, winding", fourth: "gravel", fourthShare: 0.17, fourthWhere: "path, winding", seam: 3, width: 4, depth: 5.4, relief: 0.5, ragged: 0.8, border: 0.46, tracks: 0, footprints: 0.35, plants: 0.5, stones: 0.03 },
    driedStream: { kind: "dry grass", second: "cracked earth", blend: 0.7, secondWhere: "path, winding", third: "sand", thirdShare: 0.42, thirdWhere: "path, winding", fourth: "pebbles", fourthShare: 0.24, fourthWhere: "path, winding", width: 5, depth: 6.4, relief: 0.75, border: 0.5, ragged: 0.75, plants: 0.3, stones: 0.1 },
    firstSnow: { kind: "cobbles", second: "snow", blend: 0.52, border: 0.72, ragged: 0.6, settle: 1, width: 3.6, depth: 3, relief: 0.2, footprints: 0.5, plants: 0, stones: 0 },
    mossySlabs: { kind: "slabs", second: "moss", blend: 0.4, border: 0.62, ragged: 0.7, third: "grass", thirdShare: 0.24, thirdWhere: "both sides", width: 3, depth: 3.6, relief: 0.15, leaves: 0.06, plants: 0.4, stones: 0 },
    tideLine: { kind: "sand", second: "sand", blend: 0.42, secondWhere: "one side", secondTone: -0.95, third: "shell beach", thirdShare: 0.2, thirdWhere: "path, straight", border: 0.7, ragged: 0.6, width: 5.8, depth: 2.2, relief: 0.35, footprints: 0.4, plants: 0, stones: 0.02 },
    pineFloor: { kind: "needles", second: "forest floor", blend: 0.3, third: "moss", thirdShare: 0.34, thirdWhere: "high places", fourth: "rock", fourthShare: 0.07, fourthWhere: "islands", border: 0.5, ragged: 0.6, outline: "patch", level: 0, width: 3.4, depth: 4.6, relief: 0.8, twigs: 0.4, leaves: 0.05, plants: 0.05, stones: 0.04 },
    ploughedField: { kind: "field", second: "grass", blend: 0.24, secondWhere: "one side", third: "meadow", thirdShare: 0.12, thirdWhere: "one side", border: 0.4, ragged: 0.6, width: 6, depth: 4.6, relief: 0.4, plants: 0.4, stones: 0.02 },
    lavaField: { kind: "lava", second: "ash", blend: 0.36, secondWhere: "low places", third: "lava", thirdShare: 0.25, thirdWhere: "map", thirdTone: -0.5, thirdScale: 1.6, border: 0.6, ragged: 0.7, width: 5, depth: 4, relief: 1, plants: 0, stones: 0.08 },
    brokenAsphalt: { kind: "asphalt", second: "gravel", blend: 0.34, secondWhere: "map", third: "grass", thirdShare: 0.34, border: 0.45, ragged: 0.9, fourth: "moss", fourthShare: 0.22, fourthWhere: "low places", width: 4, depth: 3.2, relief: 0.4, plants: 0.5, stones: 0.04 },
    brickCourtyard: { kind: "bricks", second: "sand", blend: 0.42, border: 0.8, ragged: 0.4, third: "slabs", thirdShare: 0.3, thirdWhere: "ring", width: 3.6, depth: 6.6, relief: 0.12, leaves: 0.03, plants: 0.05, stones: 0 },
    frozenRoad: { kind: "mud", second: "ice", blend: 0.3, secondWhere: "low places", third: "snow", thirdShare: 0.36, thirdWhere: "both sides", fourth: "melting snow", fourthShare: 0.2, border: 0.45, ragged: 0.7, tracks: 0.9, hooves: 0.5, width: 2.8, depth: 6, relief: 0.5, plants: 0, stones: 0.04 },
  },
  groups: {
    Size: ["width", "depth"],
    Shape: ["outline", "relief", "level", "hollows"],
    Material: ["kind", "kindScale", "kindTone", "tone", "wet", "water", "glow"],
    "Second kind": ["second", "blend", "secondWhere", "secondScale", "secondTone"],
    "Third kind": ["third", "thirdShare", "thirdWhere", "thirdScale", "thirdTone"],
    "Fourth kind": ["fourth", "fourthShare", "fourthWhere", "fourthScale", "fourthTone"],
    Borders: ["border", "ragged", "settle"],
    Traces: ["tracks", "footprints", "hooves"],
    Neighbours: ["corners", "middle", "seam", "placeX", "placeZ"],
    Plants: ["plants", "leaves"],
    Details: ["stones", "twigs"],
  },
  build(p, { rng, style, theme, surface, use }) {
    const { detail, exaggeration, wear } = style;
    const kind = p.kind as Kind;
    const seed = rng.fork("clouds").int(1, 1e6);
    const plan = planOf(p, seed);
    const settings = settingsOf(p, plan, exaggeration);
    const layout = plan && createLayout(plan);
    const clouds = layout?.clouds ?? createClouds({ ...settings, seed, seam: 0, x: 0, z: 0 });
    const field = createField(settings, rng, clouds, layout);
    const scene: Scene = { field, detail, taken: [] };
    const area = p.width * p.depth * (p.outline === "patch" ? 0.7 : 1);
    /** Small pieces get small things. */
    const scale = Math.min(Math.sqrt(Math.min(p.width, p.depth) / 1.6), 1) * (1 + exaggeration * 0.35);
    const fewer = detail > 0.45 ? 1 : 0.6;
    /** The largest number of small parts, whatever the size is. */
    const most = (count: number) => Math.round(count * (detail > 0.9 ? 1 : detail > 0.45 ? 0.7 : 0.18));
    const group = new MATHS.Group();
    const add = (skin: Skin, material: MATHS.Material) => {
      if (skin.triangles > 0) group.add(new MATHS.Mesh(skin.geometry(), material));
    };

    if (plan) {
      const picture = mixedSurface(plan);
      const half = picture.texture.metres / 2;
      add(buildSheet(field, detail, (x, z) => [x + half, half - z])[0], surface(picture));
    } else addKinds(field, detail, rng, (skin, spec) => add(skin, surface(spec)), { glow: p.glow, hasFringe: style.strands });

    const rocks = new Skin();
    const iron = new Skin();
    const dead = new Skin();
    if (theme.ornament > 0) addSlabs(rocks, scene, theme.ornament, scale, rng.fork("slabs"));
    if (theme.machinery > 0) addCover(iron, scene, theme.machinery, scale, rng.fork("cover"));

    const stony = rng.fork("stones");
    const isBroken = BROKEN.has(kind) ? 1 : 0.35;
    const stones = Math.min(Math.round(p.stones * area * 1.1 * fewer), most(70)) + Math.round(theme.decay * 3);
    for (const [i, spot] of findSpots(scene, stones, () => scale * (0.028 + 0.085 * stony.range(0, 1) ** 2.2), 1.15, stony).entries()) {
      const own = stony.fork(`stone ${i}`);
      addStone(rocks, scene, spot, Math.min(isBroken * own.range(0.7, 1) + theme.decay * 0.3, 1), own);
    }

    const falling = rng.fork("twigs");
    const twigs = Math.min(Math.round((p.twigs * area * 1.1 + theme.decay * 2) * fewer), most(50));
    for (const [i, spot] of findSpots(scene, twigs, () => scale * falling.range(0.07, 0.16), 0.9, falling).entries()) addTwig(dead, scene, spot, falling.fork(`twig ${i}`));
    const drifting = rng.fork("leaves");
    const leaves = Math.min(Math.round((p.leaves * 9 + wear * p.leaves) * area * fewer), most(320));
    for (const [i, spot] of findSpots(scene, leaves, () => scale * drifting.range(0.026, 0.042), 1.1, drifting).entries()) addLeaf(dead, scene, spot, drifting.fork(`leaf ${i}`));

    if (rocks.triangles > 0) add(rocks, surface(groundSurface("rock")));
    if (dead.triangles > 0) add(dead, surface({ name: "fallen leaves", color: "#7d6a56", doubleSided: true, texture: { metres: 0.5, reliefDepth: 0.0015, pixel: litter, draw: nothing, relief: nothing, tuning: { wear: 0.2 } } }));
    if (iron.triangles > 0) add(iron, surface({ name: "old iron", color: "#6b6a66", texture: { metres: 0.6, reliefDepth: 0.0012, pixel: metal, draw: nothing, relief: nothing } }));

    const growing = rng.fork("plants");
    const clumps = Math.min(Math.round(p.plants * area * 0.8 * fewer), most(24));
    for (const spot of findSpots(scene, clumps, () => 0.07, 1.2, growing, true)) {
      // Two clumps that are turned and scaled, so many of them share one shape.
      const clump = use(grassClump, CLUMP, growing.int(4, 5));
      const size = growing.range(0.82, 0.96);
      clump.scale.setScalar(size);
      group.add(standAt(clump, field, spot, 0.001, growing.range(0, Math.PI * 2)));
    }
    return group;
  },
});
