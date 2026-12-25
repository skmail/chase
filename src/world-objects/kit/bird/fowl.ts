/** A whole bird of the farm from its settings: body, coat, wings, tail, head and legs. Hen and rooster are two sets of settings for it. */
import * as MATHS from "../../maths/index.ts";
import { addThemeParts, eyePixel, leatherPixel, nothing } from "../animal.ts";
import type { BuildContext } from "../contract.ts";
import { mix, type Place, smooth } from "../animal/skin.ts";
import { Skin, type Tint } from "../shape.ts";
import { type BirdBones, birdBones, birdUp, growBird, JAW, wingBone } from "./bones.ts";
import { addBristles } from "./bristles.ts";
import { type CoatLook, dyeOf, faceOf, growthOf, shadeAt } from "./coat.ts";
import { growPlumage, Hull } from "./feathers.ts";
import { underWing } from "./under.ts";
import { addHead, type CombKind } from "./head.ts";
import { addBirdLeg } from "./legs.ts";
import { legHolds } from "./moves.ts";
import { type Bird, type BirdMove, type BirdSpecies, shapeBird } from "./species.ts";
import { addTail } from "./tail.ts";
import { FEATHER_TILE, featherPixel, cerePixel, fleshPixel, hornPixel, padPixel, plumagePixel, scalePixel } from "./textures.ts";
import { addThighs } from "./thighs.ts";
import { addFlightWing } from "./flight.ts";
import { addWing, type WingLook } from "./wing.ts";

const LIGHT = "#d8d2c8";
const linear = (value: number) => Math.max((value / 255) ** 2.2, 0.002);
const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
/** A colour against that of its surface, in the light of the renderer. */
export const against = (hex: string, base: string): Tint => {
  const [own, under] = [rgb(hex).map(linear), rgb(base).map(linear)];
  return [own[0]! / under[0]!, own[1]! / under[1]!, own[2]! / under[2]!];
};
const mixed = (a: Tint, b: Tint, t: number): Tint => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const PATTERNS = ["plain", "speckled", "barred", "laced"] as const;
export type Numbers = "height" | "round" | "fluff" | "sit" | "neckLength" | "neckThickness" | "neckRaise" | "headSize" | "headTurn" | "combSize" | "combPoints" | "wattles" | "lobes" | "billLength" | "crest" | "faceFeathers" | "bareNeck" | "cape" | "featherSize" | "patternStrength" | "wingOpen" | "wingRaise" | "tailLength" | "tailRaise" | "tailSpread" | "tailUpright" | "sickles" | "legLength" | "legThickness" | "footFeathers";
export type Colours = "plumage" | "neck" | "belly" | "tail" | "mark" | "flesh" | "lobe" | "eye" | "bill" | "leg";
export type FowlSettings = Readonly<Record<Numbers, number> & Record<Colours, string>> & { readonly comb: CombKind; readonly pattern: (typeof PATTERNS)[number]; readonly down: boolean };
export type FowlSkins = Record<"plumage" | "feathers" | "flesh" | "scales" | "smooth" | "leather", Skin>;
/** What only one kind has: a crest, spurs. */
export interface More {
  skins: FowlSkins;
  bird: Bird;
  bones: BirdBones;
  look: CoatLook;
  detail: number;
  tile: number;
}
export interface Fowl {
  species: BirdSpecies;
  more?: (own: More) => void;
  /** Colours of a bird with fields of colour, against its plumage: see `CoatLook` and `WingLook`. */
  coat: Pick<CoatLook, "paint" | "sleek" | "waves" | "tips" | "shoulders" | "trousers" | "band" | "clear">;
  /** How far the dense coat stands out at a place, in metres: furrows on the neck of a goose, a fold at its belly. */
  swell?: (bird: Bird) => (place: Place) => number;
  wings?: Pick<WingLook, "small" | "large" | "flight" | "bar" | "barFrom" | "band" | "under" | "marks">;
  /** A band of another colour over the end of the tail. */
  tailBand?: string;
  nail?: string;
  cere?: string;
  /** The claws. Without it they are as the bill. */
  claw?: string;
  /** The section of the breast that the collars of the themes stand on. */
  chest?: number;
  /** On the water the legs are under it, and nobody sees them. */
  floats?: boolean;
  moves: (bird: Bird, bones: BirdBones) => Readonly<Record<string, BirdMove>>;
}

/** The size of the drawings for a bird of this height, in steps, so that birds share them. */
const fineness = (height: number) => [[0.05, 0.11], [0.09, 0.17], [0.14, 0.3], [0.2, 0.5], [0.26, 0.72], [0.36, 1]].find(([below]) => height < below!)?.[1] ?? 1.4;

/** Small birds have small feathers, and the drawing goes with them. The long feathers of a bird that flies are most of what one sees: there it goes with the height alone. */
function finenessOf({ height, down, featherSize }: FowlSettings, { wing }: BirdSpecies): number {
  if (wing.flies) return [[0.11, 0.34], [0.198, 0.5], [0.28, 0.72], [0.38, 1], [0.53, 1.4]].find(([below]) => height * Math.sqrt((wing.flight[1] / 0.97) * featherSize) < below!)?.[1] ?? 1.9;
  if (down) return fineness(height * 0.62);
  // Only the long feathers of wing and tail are cards there, and they do not change with the size of the others.
  return height > 0.56 ? 2 : fineness(height * 0.9);
}

/** The colours of the wing. A rooster has a dark band on it, and a bird with fields of colour brings its own. */
function wingTints({ cape }: FowlSettings, look: CoatLook, tail: Tint, own: Fowl["wings"]): NonNullable<Fowl["wings"]> {
  if (own) return own;
  const band = cape > 0 && { bar: mixed([1, 1, 1], tail, Math.min(cape * 1.2, 1)) };
  return { small: [1, 1, 1], large: mixed(shadeAt({ ...look, cape: 0 }, 3, 2), tail, cape * 0.3), flight: tail, ...band };
}

/** The coverts of a painted bird go over from its rump to its tail. */
const tailCoverts = ({ cape }: FowlSettings, { paint }: CoatLook, tail: Tint): Tint => (paint && mixed(paint(0, 1), tail, 0.75)) ?? mixed([1, 1, 1], tail, Math.min(cape * 1.2, 1));

/** Dense feathers stand out around the folded wing, so its front edge comes out from under them. */
function besideWing(bird: Bird, bones: BirdBones): (place: Place) => number {
  const wingAt = underWing(bird, bones.wings[0]);
  return ({ limb, key, at }) => {
    if (limb >= 0) return 0;
    const depth = key < 10 ? wingAt(at.x / bird.scale, (at.y - bird.lift) / bird.scale).depth : -1;
    return bird.scale * 0.016 * (1 - smooth(-0.01, 0.07, depth)) * (1 - (bird.species.wing.flies || !bird.species.head.feathered ? 1 : 0.7) * smooth(10, 13, key));
  };
}

const lookOf = (p: FowlSettings, coat: Fowl["coat"]): CoatLook => ({ ...coat, ...p, featherSize: 0.4 + 0.6 * p.featherSize, down: p.down ? 1 : 0, neck: against(p.neck, p.plumage), belly: against(p.belly, p.plumage), flesh: against(p.flesh, LIGHT), face: mixed(against(p.flesh, LIGHT), against("#b07a68", LIGHT), 0.5) });

/** How far a dense coat stands out: around the wing, and where the kind has folds of its own. */
function standsOut(bird: Bird, bones: BirdBones, swell: Fowl["swell"]): (place: Place) => number {
  const beside = besideWing(bird, bones);
  if (!swell) return beside;
  const folds = swell(bird);
  return (place) => beside(place) + folds(place);
}

/** The end and the root of the bill, where they have a colour of their own. */
const tintsOf = (nail: string | undefined, cere: string | undefined) => ({ ...(nail && { nail: against(nail, LIGHT) }), ...(cere && { cere: against(cere, LIGHT) }) });

/** What a bird is covered with. The drawings are as large as its feathers. */
function surfacesOf(p: FowlSettings, surface: BuildContext["surface"], { strands, tile, fine, waves, preys, hunts }: { strands: boolean; tile: number; fine: number; waves: number; preys: boolean; hunts: boolean }) {
  const plain = { draw: nothing, relief: nothing };
  const [r, g, b] = rgb(p.mark);
  const vars = { mode: PATTERNS.indexOf(p.pattern), amount: Math.round(p.patternStrength * 20) / 20, r, g, b, down: p.down ? 1 : 0 };
  const laid = { ...vars, waves, ...(hunts && { plain: 1 }) };
  return {
    plumage: surface({ name: "plumage", color: p.plumage, texture: { pixel: plumagePixel, metres: tile || FEATHER_TILE, reliefDepth: 0.008 * (tile || FEATHER_TILE), ...plain, vars: laid, tuning: { wear: 0.1, gaps: 0.08 } } }),
    feathers: surface({ name: "feathers", color: p.plumage, layered: true, ...(strands && { doubleSided: true }), texture: { pixel: featherPixel, metres: tile || FEATHER_TILE, reliefDepth: 0.0009, ...(strands && { strands: true }), ...plain, vars: laid, tuning: { wear: 0.1, gaps: 0.2 } } }),
    flesh: preys ? surface({ name: "flesh", color: LIGHT, texture: { pixel: cerePixel, metres: 0.05, reliefDepth: 0.00012, ...plain, tuning: { wear: 0.1, gaps: 0.2 } } }) : surface({ name: "flesh", color: LIGHT, texture: { pixel: fleshPixel, metres: 0.05, reliefDepth: 0.0005, ...plain, tuning: { wear: 0.1, gaps: 0.3 } } }),
    scales: surface({ name: "scales", color: p.leg, texture: { pixel: preys ? padPixel : scalePixel, metres: 0.06 * fine, reliefDepth: preys ? 0.0002 : 0.0004, ...plain, tuning: preys ? { wear: 0.2, gaps: 0.1 } : { wear: 0.3 } } }),
    smooth: preys ? surface({ name: "smooth", color: LIGHT, texture: { pixel: hornPixel, metres: 0.06, reliefDepth: 0.00005, ...plain, tuning: { wear: 0.1 } } }) : surface({ name: "smooth", color: LIGHT, texture: { pixel: eyePixel, metres: 0.06, reliefDepth: 0.0001, ...plain, tuning: { wear: 0.1 } } }),
    leather: surface({ name: "leather", color: "#5a3620", texture: { pixel: leatherPixel, metres: 0.2, reliefDepth: 0.0006, ...plain, tuning: { wear: 0.6 } } }),
  };
}

/** The coat is in the drawing. Real feathers are only those that break the outline: loose ones on neck and rump, bristles on a bare face, and those of the thighs. */
function addPlumage(feathers: Skin, hull: Hull, bird: Bird, bones: BirdBones, { p, look, tile, out }: { p: FowlSettings; look: CoatLook; tile: number; out: (place: Place) => number }, rng: BuildContext["rng"]): void {
  const { head, wing } = bird.species;
  const { tips = [], sleek = 0, trousers, shoulders } = look;
  const wingAt = underWing(bird, bones.wings[0]);
  const growth = growthOf(bird, look, wingAt);
  // The drawing has shade between its feathers, and a card has none. Down is dark at its roots.
  const lit = p.down ? 1.14 : 0.93;
  // They lie on the coat, and that stands out over the skin.
  const over = (key: number, angle: number) => {
    const own = growth(key, angle);
    const [r, g, b] = own.tint;
    return { ...own, tint: [r * lit, g * lit, b * lit] as const, rise: (own.rise ?? 0) + out({ limb: -1, key, level: -Math.cos(angle), along: 0, at: bird.spine.at(key, angle) }) + 0.003 * bird.scale };
  };
  // On a drawn coat loose feathers lie flat, or they look like scales that come off. At the edge of the belly their ends stand out a little.
  const isFlat = !wing.flies && !p.down;
  const loose = (beside?: number) => (key: number, angle: number) => {
    const own = over(key, angle);
    if (!isFlat) return own;
    if (beside === undefined) return { ...own, lift: own.lift * 0.3, rise: own.rise - 0.0018 * bird.scale };
    const far = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
    return { ...own, length: far > beside ? 0 : own.length * 0.62, lift: own.lift * 0.5 };
  };
  for (const [from, to, apart, beside] of tips) growPlumage(feathers, hull, { from, to, ...(isFlat && { mottle: 0.3 }), ...(beside !== undefined && { near: 0 }), ...(head.ridge && to > 12 && { even: 11.6 }), growth: loose(beside), hold: bones.body, shows: [0.8 * apart, Math.max(1.15 * apart, 0.56)], bends: 2, tile }, rng.fork(`tips ${from}`));
  if (shoulders && bones.open < 0.3) {
    const { shoulder } = wing;
    const beside = (key: number, angle: number) => {
      const own = over(key, angle);
      const at = bird.spine.at(key, angle);
      const x = at.x / bird.scale;
      const { depth, edge } = wingAt(x, (at.y - bird.lift) / bird.scale);
      // The root of the wing goes up to the shoulder, over the outline of its arm.
      const reach = mix(0.085, 0.16, smooth(shoulder[0] - 0.24, shoulder[0] - 0.12, x));
      const isNear = (edge === "front" || edge === "top") && depth > -reach && depth < 0.03;
      return { ...own, length: isNear ? own.length : 0, rise: own.rise + mix(0.034, 0.018, smooth(0.09, 0.15, reach)) * bird.scale * smooth(-reach, 0.05 - reach, depth) };
    };
    growPlumage(feathers, hull, { from: 3, to: 9.9, growth: beside, hold: bones.body, shows: [0.34, 0.6], bends: 3, tile }, rng.fork("shoulders"));
  }
  if (tips.length === 0 || (wing.flies && !trousers)) return;
  if (!p.down && !head.feathered && !head.ridge) addBristles(feathers, hull, { ...faceOf(bird, look), hold: bones.body, tile }, rng.fork("bristles"));
  addThighs(feathers, bird, { tint: mixed([1, 1, 1], look.belly, 0.6 + 0.4 * p.cape), kind: p.down ? "down" : "contour", fluff: p.fluff, size: p.featherSize * (1 - 0.3 * sleek), tile, long: 1 - 0.5 * sleek, hem: !trousers }, rng.fork("thighs"));
}

export function buildFowl(p: FowlSettings, { rng, style, theme, surface }: BuildContext, { species, more, moves, coat, wings, nail, cere, tailBand, claw = p.bill, chest = 8.3, floats, swell }: Fowl): MATHS.Group {
  const { detail, exaggeration, strands } = style;
  const fine = finenessOf(p, species);
  const tile = strands ? FEATHER_TILE * fine : 0;
  const own = rng.fork("form");
  const near = (value: number, by: number) => value * (1 + own.range(-by, by));
  const bird = shapeBird(species, { ...p, neckLength: near(p.neckLength, 0.015), headSize: near(p.headSize, 0.015) * (1 + exaggeration * 0.2), headTurn: p.headTurn + own.range(-0.06, 0.06), legThickness: p.legThickness * (1 + exaggeration * 0.35), tailAngle: 0, ...(floats && { floats }) });
  const bones = birdBones(bird, p.wingOpen);
  const skins = { plumage: new Skin(), feathers: new Skin(), flesh: new Skin(), scales: new Skin(), smooth: new Skin(), leather: new Skin() };
  const look = lookOf(p, coat);
  const out = standsOut(bird, bones, swell);
  growBird({ plumage: skins.plumage, bare: species.head.feathered ? skins.plumage : skins.flesh }, bird, bones, detail, dyeOf(bird, look), { out, tile: tile || FEATHER_TILE, size: look.featherSize, sleek: look.sleek ?? 0, bare: p.bareNeck > 0.02 ? 12 : Math.round(species.neck.head) + (p.down ? 0 : 1) });
  const { feathers } = skins;
  const kind = p.down ? "down" : "contour";
  const hull = new Hull(bird.spine);
  if (detail === 1) addPlumage(feathers, hull, bird, bones, { p, look, tile, out }, rng);
  more?.({ skins, bird, bones, look, detail, tile });
  const tail = against(p.tail, p.plumage);
  for (const [s, wing] of bones.wings.entries()) (species.wing.flies ? addFlightWing : addWing)(skins, bird, wing(p.wingOpen, p.wingRaise * p.wingOpen), wingBone(s), { open: p.wingOpen, ...wingTints(p, look, tail, wings), size: look.featherSize * (p.down ? 0.7 : 1), detail, tile, down: p.down }, rng.fork(`wing ${s}`));
  if (!p.down) addTail(feathers, bird, bones.body(0), { length: p.tailLength * (1 + exaggeration * 0.15), spread: p.tailSpread, upright: p.tailUpright, sickles: p.sickles, raise: p.tailRaise, tint: tail, ...(tailBand && { band: against(tailBand, p.plumage) }), coverts: tailCoverts(p, look, tail), detail, tile }, rng.fork("tail"));
  const head = bones.body(14);
  addHead(skins, bird, { comb: p.comb, holds: { head, jaw: [[JAW, 1]] }, billLength: p.billLength, combSize: p.combSize * (1 + exaggeration * 0.3), points: Math.round(p.combPoints), wattles: p.wattles, lobes: p.lobes, flesh: look.flesh, lobe: against(p.lobe, LIGHT), bill: against(p.bill, LIGHT), ...tintsOf(nail, cere), brow: look.neck, iris: against(p.eye, "#8d8a84"), ring: p.faceFeathers > 0.7 ? against(p.neck, LIGHT) : look.face, detail, tile }, rng.fork("face"));
  for (const [s, leg] of (floats ? [] : bird.legs).entries()) {
    addBirdLeg({ scales: skins.scales, claws: skins.smooth, feathers }, bird, leg, legHolds(s), { thick: p.legThickness * (1 + exaggeration * 0.35), tint: [1, 1, 1], claw: against(claw, LIGHT), detail, plain: !look.trousers, feathered: p.footFeathers, feathers: { tint: look.belly, kind, tile } }, rng.fork(`leg ${s}`));
  }
  skins.leather.follow = (point) => bones.body(bird.spine.keyOf(new MATHS.Vector3(point.x, point.y, point.z)));
  addThemeParts(skins.leather, { spine: bird.spine, scale: bird.scale * 0.55, keys: { chest }, stands: 0.003 }, theme, detail, rng.fork("theme"));

  const materials = surfacesOf(p, surface, { strands, tile, fine, waves: look.waves, preys: cere !== undefined, hunts: look.trousers === true });
  return birdUp((Object.keys(skins) as (keyof typeof skins)[]).map((name) => [skins[name], materials[name]] as const), bird, bones, moves(bird, bones));
}
