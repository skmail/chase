import * as MATHS from "../../maths/index.ts";
import { choice, color, defineGenerator, num, toggle, type BuildContext, type Values } from "../../kit/contract.ts";
import type { Skin } from "../../kit/shape.ts";
import { groundSurface, KINDS as GROUND_KINDS } from "../ground/generator.ts";
import { withoutChips } from "./parts/chips.ts";
import { largestOf, meshOf, part, rub, unfold, type Shell } from "./parts/mesher.ts";
import { clamp, mix } from "./parts/noise.ts";
import { fallen, growing, hanging, spilled, trianglesOf } from "./parts/placed.ts";
import { bentBy, COLORS, gridOf, rockOf, runOf, tinted } from "./parts/plan.ts";
import type { Rock } from "./parts/rock.ts";
import type { RunRock } from "./parts/run.ts";
import { cutAt } from "./parts/seam.ts";
import { fewer, fewerInside, skinOf, SURFACES, type Bent, type Skinned, type Spot } from "./parts/skin.ts";
import { carving, deadRoots, ironWay } from "./parts/themed.ts";
import { linesOf } from "./parts/tone.ts";
import { colorOf, towards, turfOf, type Towards, type Turf } from "./parts/turf.ts";
import { waterOf, waterTexture } from "./parts/water.ts";
import { looseTexture, rockTexture, topTexture } from "./textures/rock.ts";
import { ironTexture, rootTexture } from "./textures/themed.ts";

const KINDS = ["sandstone", "granite", "basalt", "chalk", "slate", "red sandstone", "limestone", "lava", "ice"] as const;
/** Triangles of the whole object as it is drawn, with what lies at its foot. */
const BUDGET = 7600;

/**
 * An endless line of pieces, with `piece: "joins everything"`. Think of a pen on the line of the face, with a heading `a` (rotation about y). For each piece:
 * `a += bend / 2`, then `chord = length * sin(bend / 2) / (bend / 2)` (just `length` without a bend). The piece gets `rotation.y = a`, its origin half a
 * chord ahead of the pen and `depth / 2` behind it. The pen goes on by the chord, and `a += bend / 2` again.
 * At a seam `rightHeight` and `rightSeam` of one piece equal `leftHeight` and `leftSeam` of the next one, and `start` grows by `length` (it may
 * begin again at every multiple of 6). `depth`, `form` and all of Body are the same in the whole line. The rest is free, and so is the seed.
 * Tiles of `ground` lie on top at the height of the piece, against its back edge, and at y = 0 at the foot, from the back edge outwards.
 * A corner of 90 degrees is two to four times as long as it is deep. Outside of that a piece turns less: `turnOf` in plan.ts has the real angle. For a gorge, a second line looks at the first.
 */
const params = {
  piece: choice("Piece", "stands alone", ["stands alone", "joins everything"]),
  length: num("Length along the face (m)", 10, 3, 24, 0.1),
  height: num("Height (m)", 5, 1, 14, 0.1),
  depth: num("Depth (m)", 3, 1.2, 8, 0.1),
  bend: num("Bend: inner to outer corner (degrees)", 0, -120, 120, 1),
  leftHeight: num("Left end: height, 0 runs out into the ground (m)", 5, 0, 14, 0.1),
  rightHeight: num("Right end: height, 0 runs out into the ground (m)", 5, 0, 14, 0.1),
  leftSeam: num("Left end: seam number, equal ones fit", 1, 1, 99, 1),
  rightSeam: num("Right end: seam number, equal ones fit", 1, 1, 99, 1),
  start: num("Metres of the line before this piece", 0, 0, 600, 0.1),
  riseAtOnce: toggle("From one height to the other in one step", false),
  joins: toggle("Joins the next piece at both ends", false),
  form: choice("Stands", "in a wall", ["in a wall", "free on all sides", "with two faces"]),
  lean: num("Leans back to hangs over (degrees)", -6, -30, 20, 1),
  undercut: num("Hollow at the foot", 0.15, 0, 1, 0.01),
  uneven: num("Even to winding face", 0.5, 0, 1, 0.01),
  gullies: num("Gullies", 0, 0, 5, 1),
  ledges: num("Ledges", 1, 0, 5, 1),
  ledgeDepth: num("Depth of a ledge (m)", 0.8, 0.2, 2.5, 0.05),
  opening: choice("Opening", "none", ["none", "cave", "arch"]),
  openingWidth: num("Opening: width (m)", 3, 0.8, 9, 0.1),
  openingHeight: num("Opening: height (m)", 2.8, 0.8, 9, 0.1),
  openingAt: num("Opening: left to right", 0, -1, 1, 0.01),
  rock: choice("Rock", "sandstone", KINDS),
  tint: color("Tint of the rock", "#ffffff"),
  layers: num("Thickness of a layer (m)", 0.6, 0.15, 2.5, 0.05),
  strong: num("Strength of the layers", 0.6, 0, 1, 0.01),
  tilt: num("Tilt of the layers (degrees)", 3, -45, 45, 1),
  blocks: num("Size of a block (m)", 1.2, 0.5, 3, 0.05),
  broken: num("Smooth to blocky", 0.6, 0, 1, 0.01),
  cracks: num("Open cracks", 0.3, 0, 1, 0.01),
  worn: num("Sharp to worn soft", 0.35, 0, 1, 0.01),
  stains: num("Stains of water", 0.5, 0, 1, 0.01),
  damp: num("Damp foot", 0.3, 0, 1, 0.01),
  moss: num("Moss", 0.1, 0, 1, 0.01),
  crust: num("Lichen on top", 0.4, 0, 1, 0.01),
  scree: num("Slope of loose stones", 0, 0, 1, 0.01),
  fallen: num("Fallen blocks", 3, 0, 12, 1),
  grass: num("Tufts of grass", 0, 0, 30, 1),
  ferns: num("Ferns", 0, 0, 12, 1),
  hanging: num("Hanging ivy", 0, 0, 9, 1),
  way: choice("Way up along the face", "none", ["none", "path", "steps"]),
  wayWidth: num("Width of the way (m)", 1.3, 0.6, 2.5, 0.05),
  wayLeft: toggle("Way goes up to the left", false),
  channel: num("Bed of a waterfall (m wide)", 0, 0, 5, 0.1),
  water: toggle("Falling water", false),
  ground: choice("Ground on top", "grass", GROUND_KINDS),
  groundTone: num("Ground: dark to light", 0, -1, 1, 0.01),
  cover: num("Ground: at the back to up to the edge", 0.75, 0, 1, 0.01),
  footGround: choice("Ground at the foot", "earth", GROUND_KINDS),
  tide: num("Dark line of the tide (m)", 0, 0, 3, 0.05),
};
export type Settings = Values<typeof params>;
type Surface = BuildContext["surface"];

const joinsAll = (p: Settings) => p.piece === "joins everything" && p.form !== "free on all sides";

/** The rock with fewer triangles and without what a small mesh cannot show. */
function shellOf(rock: Rock, bent: Bent, p: Settings, { detail, worn, most }: { detail: number; worn: number; most: number }): Shell {
  const { settings: r, run } = rock;
  const whole = largestOf(meshOf(rock, gridOf(rock, p, detail)));
  rub(whole, mix(0.02, 0.45, worn), worn > 0.5 ? 2 : 1, (s, y, z) => z < 0.05 - (run?.back(s) ?? r.depth) || y < 0.05 - r.foot || (r.joins && Math.abs(s) > r.length / 2 - 1e-3));
  const reduced = (run ? fewerInside : fewer)(whole, bent, Math.round(most));
  unfold(reduced);
  const light = withoutChips(reduced, run !== undefined);
  unfold(light);
  part(light);
  return linesOf(rock, p.tide).reduce((shell, { at, line }) => cutAt(shell, at, line), light);
}

/** Triangles of a joining piece with everything on it. A plain low one needs far fewer than a high one. */
const budgetOf = (rock: Rock): number => {
  if (!rock.run) return BUDGET;
  const { length, height, left, right } = rock.run.settings;
  return clamp(3000 + length * Math.max((left.height + right.height) / 2, height * 0.6) * 95, 3800, Math.min(8300 * Math.max(length / 12, 0.8), 15000));
};

/** The thin things that a theme adds to a plant would be lost with less detail. */
const isDressed = ({ machinery, ornament, decay }: BuildContext["theme"]) => machinery + ornament + decay > 0;

/** Ground, water, small stones and hanging plants: only pieces that join have them. */
function dress(rock: RunRock, bent: Bent, p: Settings, { surface, use, rng, theme }: BuildContext, { stone, turf }: { stone: MATHS.Material; turf: Turf }): MATHS.Group {
  const group = new MATHS.Group();
  if (turf.geometry.getAttribute("position").count > 0) group.add(new MATHS.Mesh(turf.geometry, surface(groundSurface(p.ground))));
  if (p.water && p.channel > 0 && rock.run.crest(0) > 0.8) group.add(new MATHS.Mesh(waterOf(rock, bent, Math.min(p.channel, p.length * 0.4)), surface({ name: "water", color: "#c2d0ce", doubleSided: true, clear: 0.2, texture: waterTexture })));
  group.add(spilled(rock, bent, use, stone));
  if (p.hanging > 0) group.add(hanging(rock, bent, use, { count: p.hanging, share: isDressed(theme) ? 0.3 : 0.12 }, rng.fork("hanging")));
  return group;
}

const groundOn = (run: RunRock, bent: Bent, p: Settings, detail: number): Turf =>
  turfOf(run.run, bent, { start: p.start + p.length / 2, tone: p.groundTone, rock: towards(colorOf(p.ground), tinted(COLORS[p.rock][1], p.tint)), detail });

interface Look {
  detail: number;
  worn: number;
  most: number;
  seed: number;
  decay: number;
}
function skinned(rock: Rock, bent: Bent, p: Settings, look: Look): Skinned {
  const tones = { stains: p.stains, moss: clamp(p.moss + look.decay * 0.3), damp: p.damp, worn: look.worn, seed: look.seed % 9973 };
  const [foot, loose] = COLORS[p.rock].map((own) => towards(tinted(own, p.tint), colorOf(p.footGround))) as [Towards, Towards];
  return skinOf(rock, shellOf(rock, bent, p, look), bent, rock.run ? { ...tones, run: { start: p.start + p.length / 2, tide: p.tide, foot, loose } } : tones);
}

/** Tufts and ferns. Under the ground on top nothing can grow out of the rock. */
function plantsOf(run: RunRock | null, bent: Bent, p: Settings, { rng, theme, use }: BuildContext, places: readonly Spot[]): MATHS.Group {
  // With ornament a fern has a ring of stones round it, which needs more room than a ledge has. Grass grows there instead.
  const ferns = theme.ornament > 0 ? 0 : p.ferns;
  return growing(bent, places, use, { grass: p.grass + p.ferns - ferns, ferns, share: run && !isDressed(theme) ? 0.3 : 1, sunk: run ? 0.09 : 0.05 }, rng.fork("plants"));
}

function meshesOf(geometry: Skinned["geometry"], stone: MATHS.Material, p: Settings, surface: Surface): MATHS.Mesh[] {
  const top = tinted(COLORS[p.rock][1], p.tint);
  const materials = {
    face: () => stone,
    level: () => surface({ name: "rock top", color: top, texture: topTexture(p.crust) }),
    loose: () => surface({ name: "loose stones", color: top, texture: looseTexture }),
  };
  return SURFACES.flatMap((name) => (geometry[name] ? [new MATHS.Mesh(geometry[name], materials[name]())] : []));
}

/** What the themes add. */
function themedOf(rock: Rock, bent: Bent, p: Settings, { rng, style, theme, surface }: BuildContext, stone: MATHS.Material): MATHS.Mesh[] {
  const { detail } = style;
  const made: MATHS.Mesh[] = [];
  const add = (skin: Skin, material: () => MATHS.Material) => {
  if (skin.triangles > 0) made.push(new MATHS.Mesh(skin.geometry(), material()));
  };
  if (theme.machinery > 0) add(ironWay(rock, bent, theme.machinery, detail, rng.fork("iron")), () => surface({ name: "iron", color: "#6f655d", texture: ironTexture }));
  if (theme.ornament > 0 && rock.settings.height > 1.15) add(carving(rock, bent, theme.ornament, detail), () => stone);
  // Behind falling water nobody sees roots.
  if (theme.decay > 0 && rock.settings.height > 1.15 && !(rock.run && p.water)) add(deadRoots(rock, bent, theme.decay, detail, rng.fork("roots")), () => surface({ name: "root", color: "#7d6e5c", texture: rootTexture }));
  return made;
}

export default defineGenerator({
  params,
  presets: {
    "sandstone wall": { joins: true, length: 12, height: 5, layers: 0.7, strong: 0.85, tilt: 4, fallen: 4 },
    "granite face": { rock: "granite", length: 9, height: 7.5, depth: 4, lean: -10, ledges: 3, ledgeDepth: 1, blocks: 1.7, layers: 1.1, strong: 0.2, broken: 0.85, worn: 0.2, cracks: 0.6, tilt: 8, fallen: 5, uneven: 0.6 },
    "basalt columns": { rock: "basalt", length: 8, height: 4.6, depth: 3.4, lean: -17, ledges: 1, ledgeDepth: 0.9, blocks: 1.15, layers: 0.7, broken: 0.75, worn: 0.1, tilt: 0, fallen: 4, uneven: 0.6, undercut: 0 },
    "chalk coast": { rock: "chalk", length: 14, height: 9, depth: 4, lean: 0, undercut: 0.75, gullies: 3, ledges: 0, blocks: 2.2, layers: 1.3, strong: 0.35, broken: 0.6, worn: 0.3, tilt: 2, scree: 0.22, fallen: 5, uneven: 0.75, damp: 0.7 },
    "canyon corner": { joins: true, length: 11, height: 6.5, depth: 3.2, bend: -90, ledges: 2, ledgeDepth: 0.7, layers: 0.85, strong: 1, worn: 0.6, scree: 0.4, fallen: 3, uneven: 0.7, tint: "#ffe2d0" },
    "sea arch": { rock: "chalk", length: 11, height: 6.4, depth: 2.6, lean: -3, opening: "arch", openingWidth: 5, openingHeight: 4.4, openingAt: -0.25, ledges: 0, blocks: 1.5, layers: 0.8, strong: 0.7, broken: 0.6, undercut: 0.35, worn: 0.5, fallen: 3, uneven: 0.6, damp: 0.9, tint: "#f3e6cf" },
    "rock stack": { form: "free on all sides", length: 3.6, height: 8, depth: 3.2, undercut: 0.6, layers: 0.8, strong: 0.9, blocks: 1.3, broken: 0.6, worn: 0.45, tilt: 7, fallen: 4, uneven: 0.7, tint: "#ffe6d4" },
    "cave mouth": { rock: "slate", length: 10, height: 6, depth: 5, lean: -4, opening: "cave", openingWidth: 5, openingHeight: 4, ledges: 0, layers: 0.45, strong: 0.7, blocks: 1.4, broken: 0.75, worn: 0.1, tilt: 16, scree: 0.2, fallen: 4, uneven: 0.35, moss: 0.35 },
    "low step": { rock: "granite", joins: true, length: 6, height: 1.5, depth: 1.8, lean: -8, ledges: 1, ledgeDepth: 0.5, blocks: 0.95, layers: 0.5, strong: 0.35, broken: 0.75, worn: 0.45, tilt: 5, fallen: 3, moss: 0.4, tint: "#f1ead9" },
    "canyon path": { piece: "joins everything", rock: "red sandstone", length: 14, depth: 3.6, leftHeight: 5, rightHeight: 5, way: "path", wayWidth: 1.5, ledges: 0, undercut: 0, layers: 0.8, strong: 0.9, blocks: 1.7, broken: 0.7, worn: 0.4, tilt: 0, lean: -5, fallen: 4, ground: "sand", cover: 0.8, footGround: "sand", moss: 0, damp: 0, crust: 0.1 },
    "limestone steps": { piece: "joins everything", rock: "limestone", length: 9, depth: 3.4, leftHeight: 3.4, rightHeight: 3.4, way: "steps", wayWidth: 1.4, wayLeft: true, ledges: 0, undercut: 0, layers: 1.1, strong: 0.5, blocks: 1.4, broken: 0.62, worn: 0.5, tilt: 0, lean: -5, fallen: 2, grass: 9, cover: 0.9, moss: 0.2 },
    "jungle waterfall": { piece: "joins everything", rock: "slate", length: 11, depth: 4.2, leftHeight: 7, rightHeight: 7, channel: 2.8, water: true, ledges: 2, ledgeDepth: 0.6, undercut: 0.2, layers: 0.7, strong: 0.5, blocks: 1.7, broken: 0.75, worn: 0.45, tilt: 5, lean: -7, uneven: 0.9, fallen: 5, moss: 0.75, damp: 1, hanging: 5, ferns: 7, grass: 4, ground: "forest floor", footGround: "mud", cover: 0.9, tint: "#dfe6d4" },
    "natural bridge": { piece: "joins everything", rock: "sandstone", form: "with two faces", length: 15, depth: 2.4, leftHeight: 5.6, rightHeight: 5.6, opening: "arch", openingWidth: 6.7, openingHeight: 4.2, ledges: 0, undercut: 0.3, layers: 0.8, strong: 0.7, blocks: 1.5, broken: 0.6, worn: 0.7, tilt: 0, lean: -6, uneven: 0.7, fallen: 4, ground: "sand", footGround: "sand", cover: 0.5, tint: "#f6dcc0", moss: 0, damp: 0 },
    "sea overhang": { piece: "joins everything", rock: "chalk", length: 12, depth: 4.5, leftHeight: 6.5, rightHeight: 6.5, lean: 15, undercut: 1, uneven: 0.5, ledges: 0, layers: 1, strong: 0.4, blocks: 1.6, broken: 0.6, worn: 0.35, tilt: 0, tide: 1.6, damp: 0.7, fallen: 3, cover: 1, grass: 6, footGround: "pebbles" },
    "gorge wall": { piece: "joins everything", rock: "red sandstone", length: 9, depth: 3, leftHeight: 12, rightHeight: 12, lean: 4, uneven: 1, undercut: 0.3, ledges: 0, gullies: 2, layers: 1.1, strong: 0.9, blocks: 2.2, broken: 0.3, worn: 1, tilt: 0, fallen: 1, ground: "rock", footGround: "sand", cover: 0.6, moss: 0, damp: 0, stains: 0.8 },
    "corner in": { piece: "joins everything", rock: "lava", length: 9, depth: 3, bend: -90, leftHeight: 4.5, rightHeight: 4.5, lean: -12, ledges: 1, ledgeDepth: 0.7, layers: 1.5, strong: 0.5, blocks: 1.3, broken: 0.9, worn: 0.1, cracks: 0.4, tilt: 0, undercut: 0, fallen: 4, ground: "ash", footGround: "ash", cover: 0.7, moss: 0, damp: 0 },
    "corner out": { piece: "joins everything", rock: "limestone", length: 9, depth: 3, bend: 90, leftHeight: 5, rightHeight: 5, lean: -4, ledges: 2, ledgeDepth: 0.4, layers: 1.1, strong: 0.7, blocks: 1.6, broken: 0.7, worn: 0.4, tilt: 0, undercut: 0.2, fallen: 3, cover: 0.8, grass: 6, moss: 0.2 },
    "glacier front": { piece: "joins everything", rock: "ice", length: 14, depth: 4, leftHeight: 9, rightHeight: 9, lean: 0, uneven: 1, undercut: 0.35, gullies: 2, ledges: 2, ledgeDepth: 0.8, layers: 1.4, strong: 0.5, blocks: 1.15, broken: 0.9, worn: 0.3, cracks: 0.9, tilt: 0, fallen: 7, scree: 0.15, stains: 0, ground: "snow", footGround: "gravel", cover: 0.6, moss: 0, damp: 0, crust: 0 },
    "end piece": { piece: "joins everything", rock: "granite", length: 10, depth: 3, leftHeight: 3.6, rightHeight: 0, lean: -9, ledges: 1, ledgeDepth: 0.6, layers: 1, strong: 0.2, blocks: 1.4, broken: 0.85, worn: 0.3, cracks: 0.4, tilt: 0, undercut: 0, fallen: 7, cover: 0.85, grass: 10, moss: 0.3 },
    "high to low": { piece: "joins everything", rock: "basalt", length: 11, depth: 3.4, leftHeight: 7, rightHeight: 2.6, riseAtOnce: true, lean: -12, ledges: 1, ledgeDepth: 0.5, layers: 0.7, blocks: 1.2, broken: 0.75, worn: 0.1, tilt: 0, undercut: 0, fallen: 5, cover: 0.75, grass: 6 },
    "desert domes": { piece: "joins everything", rock: "sandstone", length: 13, depth: 4.4, leftHeight: 4.2, rightHeight: 4.2, lean: -20, uneven: 1, undercut: 0.6, gullies: 4, ledges: 0, layers: 1.3, strong: 1, blocks: 2.6, broken: 0.2, worn: 1, tilt: 0, fallen: 2, ground: "sand", footGround: "sand", cover: 0.25, tint: "#ffd9b8", moss: 0, damp: 0, stains: 0.2 },
  },
  groups: {
    Size: ["piece", "length", "height", "depth", "bend", "joins"],
    Ends: ["leftHeight", "rightHeight", "leftSeam", "rightSeam", "start", "riseAtOnce"],
    Shape: ["form", "lean", "undercut", "uneven", "gullies", "ledges", "ledgeDepth"],
    Doors: ["opening", "openingWidth", "openingHeight", "openingAt"],
    Stairs: ["way", "wayWidth", "wayLeft"],
    Water: ["channel", "water"],
    Body: ["rock", "tint", "layers", "strong", "tilt", "blocks", "broken", "cracks"],
    Top: ["ground", "groundTone", "cover"],
    Age: ["worn", "stains", "damp", "moss", "crust", "tide"],
    Ground: ["scree", "fallen", "footGround"],
    Plants: ["grass", "ferns", "hanging"],
  },
  build(p, context) {
    const { rng, style, theme, surface, use } = context;
    const { detail } = style;
    const seed = Math.floor(rng.fork("rock").range(1, 1e9));
    const rock = (joinsAll(p) ? runOf : rockOf)(p, seed, theme.decay);
    const run = rock.run ? (rock as RunRock) : null;
    const bent = bentBy(p, rock);
    const group = new MATHS.Group();
    const worn = clamp(p.worn + style.exaggeration * 0.25);

    const stone = surface({ name: "rock", color: tinted(COLORS[p.rock][0], p.tint), texture: rockTexture(p.rock, p.strong, p.stains) });
    const count = p.fallen + Math.round(theme.decay * 2);
    const pieces = fallen(rock, bent, use, stone, count, rng.fork("fallen"));

    const turf = run && groundOn(run, bent, p, detail);
    const taken = trianglesOf(pieces) + (turf ? turf.geometry.getAttribute("position").count / 3 : 0);
    const most = Math.max(budgetOf(rock) - taken, run ? 3000 : 4200) * clamp(detail, 0.25, 1);
    const { geometry, level } = skinned(rock, bent, p, { detail, worn, most, seed, decay: theme.decay });
    group.add(...meshesOf(geometry, stone, p, surface), pieces);
    if (run && turf) group.add(dress(run, bent, p, context, { stone, turf }));
    const places = run && turf ? [...level.filter(({ s, z }) => z > run.run.ground(s)[1]), ...turf.spots] : level;
    if (p.grass + p.ferns > 0) group.add(plantsOf(run, bent, p, context, places));

    if (theme.machinery + theme.ornament + theme.decay > 0) group.add(...themedOf(rock, bent, p, context, stone));
    return group;
  },
});
