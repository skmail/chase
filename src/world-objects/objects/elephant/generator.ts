import type * as MATHS from "../../maths/index.ts";
import { addThemeParts, type Animal, bonesOf, clamp, furPixel, growClay, leatherPixel, type Leg, makeLegs, mix, nothing, onClay, shapeAnimal, smooth, spineSlices, standUp, type V3 } from "../../kit/animal.ts";
import { Clay } from "../../kit/clay.ts";
import { type BuildContext, color, defineGenerator, num, type Values } from "../../kit/contract.ts";
import { addEyeball, addLids, against, type BigFace, blend, earRoots, elephantEyes, elephantMask, eyeRims, fineOf, HeadFrame, irisPixel, LIGHT, nearLine, trunkBones } from "../../kit/creature.ts";
import { type Hold, setBone } from "../../kit/rig.ts";
import { Skin } from "../../kit/shape.ts";
import { addEars, type OpenEars, earMiddle, type EarPlace, earTile, openedOver } from "./parts/ears.ts";
import { addColumn, addNails, ballsOf, standApart } from "./parts/feet.ts";
import { addBrow, addCollars, addFolds, addLashes, addLip, addSkull, addTusks, carriedTusks, gridOf, lipBalls, tuskEnd } from "./parts/head.ts";
import { Hanging, movesFor } from "./parts/moves.ts";
import { type Coloured, colouredBy, creasesOn, edgeOfFace, shadeOn } from "./parts/skin.ts";
import { addBones } from "./parts/body.ts";
import { kinOf } from "./parts/species.ts";
import { addFuzz, addRope, addTailRoot, hairTile, hungTail } from "./parts/tail.ts";
import { addGrass, addTip, trunkIn } from "./parts/trunk.ts";
import { drawVeins, earPixel, raiseVeins } from "./textures/ear.ts";
import { hidePixel } from "./textures/hide.ts";
import { ivoryPixel } from "./textures/ivory.ts";

/** About so many triangles the skin takes in a style. */
const roomOf = (detail: number): number => (detail < 0.35 ? 3000 : detail < 0.55 ? 5200 : detail < 0.9 ? 16000 : 21000);
/** In steps, so elephants of nearly the same kind share a drawing. */
const inSteps = (value: number, steps: number) => Math.round(value * steps) / steps;
/** About how much skin the animal has, in square metres. */
const areaOf = ({ spine, keys, scale }: Animal, legs: readonly Leg[]): number => {
  const rings = Array.from({ length: 25 }, (_, i) => spine.section((keys.poll * i) / 24)).map(({ top, bottom, half }) => ({ at: top.clone().add(bottom).multiplyScalar(0.5), round: Math.PI * (top.distanceTo(bottom) / 2 + half) }));
  const limb = legs.reduce((sum, { sections }) => sum + sections.reduce((own, { at, back, half }, i) => own + (i === 0 ? 0 : at.distanceTo(sections[i - 1]!.at) * Math.PI * (back + half)), 0), 0);
  return rings.reduce((sum, { at, round }, i) => sum + (i === 0 ? 0 : at.distanceTo(rings[i - 1]!.at) * round), 0) + limb + 0.55 * scale * scale;
};

const params = {
  height: num("Height of the shoulder", 3.25, 0.85, 3.9, 0.01),
  bodyLength: num("Body length", 1, 0.88, 1.12, 0.01),
  asian: num("African to Asian", 0, 0, 1, 0.01),
  bull: num("Cow to bull", 1, 0, 1, 0.01),
  young: num("Grown up to calf", 0, 0, 1, 0.01),

  chest: num("Chest depth", 1, 0.88, 1.12, 0.01),
  belly: num("Belly", 0.4, 0, 1, 0.01),
  muscle: num("Muscle", 0.55, 0, 1, 0.01),
  back: num("Back: hollow to round", 0, -1, 1, 0.01),
  bones: num("Bones that show", 0.25, 0, 1, 0.01),
  neckThickness: num("Neck thickness", 1, 0.85, 1.2, 0.01),

  headSize: num("Head size", 1, 0.85, 1.2, 0.01),
  headWidth: num("Head width", 1, 0.88, 1.18, 0.01),
  headRaise: num("Head: low to high", 0.5, 0.2, 0.9, 0.01),
  headTurn: num("Head turn", 0.12, -0.8, 0.8, 0.01),
  domes: num("Bumps on the forehead", 0.1, 0, 1, 0.01),

  eyeSize: num("Eye size", 0.6, 0.45, 0.95, 0.01),
  eyeOpen: num("Eyes: sleepy to open", 0.9, 0.55, 1.1, 0.01),
  lashes: num("Lashes", 0.05, 0, 0.09, 0.005),

  earSize: num("Ear size", 1, 0.6, 1.25, 0.01),
  earWidth: num("Ear width", 1, 0.8, 1.2, 0.01),
  earSpread: num("Ears: at the neck to wide open", 0.4, 0.15, 1, 0.01),
  earWave: num("Ears: even to wavy edge", 0.55, 0, 1, 0.01),
  earFold: num("Upper edge: rolls back to falls over", -0.8, -1, 1, 0.01),
  earTorn: num("Torn edge", 0.2, 0, 1, 0.01),
  veins: num("Veins on the ears", 0.7, 0, 1, 0.05),

  trunkLength: num("Trunk length", 1, 0.6, 1, 0.01),
  trunkThickness: num("Trunk thickness", 1, 0.8, 1.25, 0.01),
  trunkRaise: num("Trunk: hangs to raised", 0, 0, 1, 0.01),
  trunkCurl: num("Tip: rolls in to turns up", 0.25, -1, 1, 0.01),
  trunkSide: num("Trunk to the side", 0.1, -1, 1, 0.01),
  trunkRings: num("Folds of the trunk", 0.6, 0, 1, 0.01),
  grass: num("Grass in the trunk", 0, 0, 1, 0.01),

  tuskLength: num("Tusk length", 1.5, 0, 2.6, 0.01),
  tuskThickness: num("Tusk thickness", 1, 0.6, 1.4, 0.01),
  tuskRaise: num("Tusks: down to ahead", 0.85, 0, 1, 0.01),
  tuskCurve: num("Tusks: straight to bent", 1, 0, 1.8, 0.01),
  tuskSpread: num("Tusks: apart", 0.2, -0.5, 1, 0.01),
  tuskBroken: num("Right tusk broken off", 0, 0, 1, 0.01),

  legLength: num("Leg length", 1, 0.86, 1.14, 0.01),
  legThickness: num("Leg thickness", 1, 0.85, 1.2, 0.01),
  footSize: num("Foot size", 1, 0.88, 1.15, 0.01),
  nails: num("Nails on a front foot", 4, 3, 5, 1),
  nailSize: num("Nail size", 1, 0.6, 1.3, 0.01),
  walk: num("Walking step", 0.35, 0, 1, 0.01),

  tailLength: num("Tail length", 0.52, 0.3, 0.68, 0.01),
  tailThickness: num("Tail thickness", 1, 0.7, 1.4, 0.01),
  tailRaise: num("Tail: hangs to lifted", 0, 0, 0.5, 0.01),
  tuft: num("Tuft of the tail", 0.6, 0, 1, 0.01),

  wrinkles: num("Wrinkles", 0.75, 0, 1, 0.05),
  folds: num("Shade in the folds", 0.7, 0, 1, 0.01),
  fuzz: num("Loose hair", 0, 0, 1, 0.01),
  mud: num("Mud", 0.35, 0, 1, 0.01),
  mudLine: num("Mud: feet to belly", 0.16, 0.03, 0.55, 0.01),
  dust: num("Dust", 0.5, 0, 1, 0.01),
  pink: num("Pale freckles", 0.05, 0, 1, 0.01),

  skin: color("Skin", "#7d776f"),
  mudColour: color("Mud", "#857766"),
  dustColour: color("Dust", "#b3a896"),
  pinkColour: color("Freckles", "#a78d82"),
  ivory: color("Tusks", "#e6dfd0"),
  nail: color("Nails", "#988b7c"),
  hair: color("Hair", "#231d1a"),
  eye: color("Eyes", "#6b4424"),
};
type Form = Values<typeof params>;

const SKINS = ["hide", "ear", "horn", "eye", "hair", "leather"] as const;
type Skins = Record<(typeof SKINS)[number], Skin>;

/** The body in clay, with everything that stands on it. */
function modelled(p: Form, { rng, style: { detail: fine, exaggeration } }: BuildContext) {
  const detail = Math.min(fine, 1);
  const own = rng.fork("form");
  const rough = smooth(0.8, 0.3, detail);
  const { species, lines: read } = kinOf({ isBull: p.bull, isYoung: p.young, isAsian: p.asian, back: p.back + own.range(-0.08, 0.08) });
  const lines = { ...read, half: read.half.map((half) => half * p.headWidth) };
  const animal = shapeAnimal(species, {
    height: p.height, bodyLength: p.bodyLength, chest: p.chest, belly: clamp(p.belly + own.range(-0.05, 0.05)), muscle: p.muscle, neckLength: 1, neckThickness: p.neckThickness, neckRaise: p.headRaise,
    headSize: p.headSize * mix(0.965, 1, p.asian) * own.range(0.988, 1.012) * (1 + exaggeration * 0.12), headTurn: p.headTurn + own.range(-0.05, 0.05), legLength: p.legLength, legThickness: p.legThickness * mix(1, 1.12, rough), footSize: 1, raiseLeg: 0, walk: p.walk, age: 0,
  });
  const { scale, spine, keys, drop } = animal;
  const legs = standApart(makeLegs(animal, exaggeration), scale);
  const tail = hungTail(animal, { length: p.tailLength, raise: p.tailRaise, tuft: p.tuft });
  const frame = new HeadFrame(animal, { cm: 1 / 75, at: [-lines.back, lines.rise] });
  const grid = gridOf(frame, lines);
  const face: BigFace = { lines, eyeSize: p.eyeSize * (1 + exaggeration * 0.5) * mix(1, 1.5, rough), eyeOpen: p.eyeOpen, eyeAside: 0.86 };

  const slices = spineSlices(spine, 0, keys.poll);
  // The kit takes them for small animals too. Here every second one shows the same form.
  const body = slices.filter((_, i) => i % 2 === 0 || i === slices.length - 1);
  const clay = new Clay(true).run(body);
  addBones(clay, animal, p);
  const tusks = carriedTusks(grid, { length: p.tuskLength, thickness: p.tuskThickness, curve: p.tuskCurve, raise: p.tuskRaise, spread: p.tuskSpread, broken: p.tuskBroken }, { floor: (drop + 0.03) * scale, most: 0.8 * p.height });
  addSkull(clay, { frame, face, grid }, tusks, (0.7 + 0.3 * p.bones) * (1 - 0.35 * p.young));
  addBrow(clay, grid, { isAsian: p.asian, domes: p.domes, bones: p.bones * (1 - p.young) });
  addTailRoot(clay, animal, tail, p.tailThickness);
  const eyes = elephantEyes(clay, frame, face);
  if (detail > 0.5) addLids(clay, eyes, frame.cm, 0.22 * frame.cm * face.eyeSize);
  const { lips } = addFolds(clay, { frame, face, grid }, eyes);
  const size = Math.max((0.027 * scale) / Math.max(detail, 0.43), Math.sqrt((4.4 * areaOf(animal, legs)) / roomOf(detail)));
  const bare = new Clay().run(body);
  addBones(bare, animal, p);
  const foot = p.footSize * (1 + exaggeration * 0.12);
  // Straps of a theme lie on the body without its head and trunk. The parts after the legs have fixed numbers.
  for (const leg of legs) for (const each of [clay, bare]) addColumn(each, leg, animal, { detail, least: size * 0.66, foot });
  const trunk = trunkIn(frame, lines, grid, { length: p.trunkLength, thickness: p.trunkThickness, curl: p.trunkCurl, raise: p.trunkRaise, aside: p.trunkSide }, { floor: (drop + 0.03) * scale, balls: [...lipBalls(grid), ...legs.filter(({ isFront }) => isFront).flatMap((leg) => ballsOf(leg, animal, foot))] });
  const nose = trunk.add(clay, size * 0.6, detail > 0.5);
  return { animal, lines, legs, tail, frame, grid, face, clay, bare, eyes, lips, size, foot, trunk, nose, detail, rough, tusks, seed: own.range(0, 40) };
}
type Model = ReturnType<typeof modelled>;

/** One skeleton for all of them: the bones of the kit, the trunk and two for each ear. */
function boned({ animal, legs, tail, trunk, frame, lines, grid }: Model, form: OpenEars) {
  const bones = bonesOf(animal, legs, tail);
  const held = trunkBones(bones, trunk, earRoots(frame, lines));
  const ears = [1, -1].map((left) => {
    const root = held.ear(left)[0]![0];
    return [root, bones.list.push({ name: left > 0 ? "rightEarEdge" : "leftEarEdge", parent: root, at: earMiddle(grid, form, left).toArray() }) - 1] as const;
  });
  const hanging = new Hanging(bones, trunk, form.aside);
  const carried = hanging.carried((animal.drop + 0.115) * animal.scale);
  bones.hanging = (t, turn) => ({ ...hanging.sway(turn, t, 1, 1, carried), ...hanging.fan(turn, t, 1, 0.16) });
  const head = bones.head[0]![0];
  const onEar = (left: number, away: number): Hold => {
    const [root, edge] = ears[left > 0 ? 0 : 1]!;
    const [first, last] = [smooth(-0.05, 0.32, away), smooth(0.32, 0.85, away)];
    return ([[head, 1 - first], [root, first * (1 - last)], [edge, first * last]] as const).filter(([, weight]) => weight > 0.004);
  };
  return { bones, hanging, onTrunk: held.hold, onEar };
}
type Boned = ReturnType<typeof boned>;

/** The skin of the whole body in one piece. */
function growHide(hide: Skin, p: Form, model: Model, { bones, onTrunk }: Boned, coloured: Coloured): void {
  const { animal, lines, legs, frame, grid, face, clay, eyes, lips, size, trunk, nose, detail } = model;
  const { scale, keys: { poll } } = animal;
  const { cm } = frame;
  const isFine = detail > 0.5;
  const mask = elephantMask(frame, face);
  const shade = shadeOn(animal, (at) => mask(...frame.of(at)), legs, { ...trunk, rings: p.trunkRings }, nose);
  const [rims, mouth] = [eyeRims(eyes, cm * 0.8), nearLine(lips, 0.5 * cm)];
  const unit = clamp((lines.nose + lines.back) / 12, 1.3, 2.8);
  const small = fineOf(frame, eyes, { paws: 0, coarse: 1.5, lips: [999, 0, 0, 0], open: eyes[0].half / cm / unit, unit });
  growClay({
    skins: [hide], clay, size, most: roomOf(detail),
    fine: isFine ? (x, y, z) => Math.max(small(x, y, z), 0.0035 * scale) : () => size,
    ...(isFine && { focus: { at: eyes[0].middle.clone().add(eyes[1].middle).multiplyScalar(0.5), reach: eyes[0].middle.distanceTo(eyes[1].middle) * 0.5 + 1 * cm, size: 0.85 * cm } }),
    paint: (spot) => {
      // The face around the root of the trunk and the trunk itself lose their colour in freckles.
      const free = spot.part === nose ? 0.9 : spot.part === 0 && spot.key > poll ? smooth(0.1, 0.9, spot.normal.dot(grid.axes[0])) : 0;
      const dark = Math.max(rims(spot.at) * 0.62, mouth(spot.at) * 0.45);
      return { tint: coloured(spot.at, spot.normal, clamp(shade(spot) + dark, -0.1, 0.8), free), skin: 0 };
    },
    sharp: 0.02 * scale,
    hold: (part, at) => (part === nose ? onTrunk(at) : bones.onBody(at)),
    turn: (_, at, normal) => {
      const way = normal.clone().applyQuaternion(trunk.turnAt(trunk.along(at)).invert());
      return Math.atan2(way.dot(grid.axes[2]), way.dot(grid.axes[0]));
    },
    stiff: poll + 0.5,
    soft: false,
    ...creasesOn(animal, grid, trunk, nose, { ...p, front: edgeOfFace(clay, grid) }),
  }, animal, legs, bones);
}

function addDetails(skins: Skins, p: Form, model: Model & Boned & { coloured: Coloured }, { rng, style: { exaggeration, strands }, theme }: BuildContext): void {
  const { animal, legs, tail, grid, bare, eyes, foot, trunk, detail, rough, tusks, bones, onTrunk, coloured } = model;
  const hair = against(p.hair);
  addFuzz(skins, animal, { amount: p.fuzz, hair: blend(hair, against(p.skin), 0.8), detail, strands }, rng.fork("fuzz"));
  for (const skin of [skins.horn, skins.eye]) skin.follow = () => bones.head;
  addTusks(skins.horn, grid, tusks, { ivory: against(p.ivory), detail }, rng.fork("tusks"));
  for (const eye of eyes) addEyeball(skins.eye, skins.horn, eye, { slit: 1, pupil: 0.8, shine: 0.85, detail, metres: eyes[0].radius * 2 });
  addLashes(skins.horn, eyes, p.lashes * mix(1, 1.6, exaggeration), detail, rng.fork("lashes"));
  // Large faces have no room for nails.
  if (detail > 0.3) for (const [i, leg] of legs.entries()) addNails(skins.horn, addColumn(new Clay(), leg, animal, { detail, least: 0.03 * animal.scale, foot }), leg, animal, { count: p.nails, size: p.nailSize * (1 + exaggeration * 0.2), tint: against(p.nail), hold: bones.foot(i), detail, foot });
  skins.horn.follow = onTrunk;
  skins.hide.follow = onTrunk;
  if (detail > 0.5) addTip(skins.hide, trunk, grid, { isAsian: p.asian, thickness: p.trunkThickness, detail, tint: (at, normal, shade) => coloured(at, normal, shade, 0.9) });
  skins.hide.follow = () => bones.head;
  addCollars(skins.hide, grid, tusks, detail, (at, normal, shade) => coloured(at, normal, shade, 0.4));
  addLip(skins.hide, grid, detail, (at, normal, shade) => coloured(at, normal, shade, 0.4));
  addGrass(skins.horn, trunk, grid, { amount: p.grass, detail }, rng.fork("grass"));
  skins.hide.follow = skins.hair.follow = bones.tail;
  addRope(skins, animal, { middle: tail, coloured }, { thickness: p.tailThickness * mix(1, 1.8, rough), tuft: p.tuft, hair, detail, strands }, rng.fork("tail"));
  skins.leather.follow = bones.onBody;
  // Around the neck of a horse, but the ears of an elephant lie there. So they go around its body, between the legs.
  const { scale, spine, keys: { withers } } = animal;
  addThemeParts(skins.leather, { scale, keys: { chest: withers - 5.1 }, spine: onClay(spine, bare, 0.1 * scale, 0.004 * scale) }, theme, detail, rng.fork("theme"));
}

function surfacesOf(p: Form, { animal, eyes, grid }: Model, earSize: number, { surface, style: { strands } }: BuildContext): Record<keyof Skins, MATHS.Material> {
  const plain = { draw: nothing, relief: nothing };
  const wrinkles = inSteps(p.wrinkles, 5);
  const tile = inSteps(0.46 * Math.sqrt(p.height), 10);
  return {
    hide: surface({ name: "hide", color: LIGHT, texture: { pixel: hidePixel, metres: tile, reliefDepth: 0.0045 * tile * (0.5 + wrinkles), ...plain, vars: { wrinkles }, tuning: { wear: 0.2, gaps: 0.25 } } }),
    ear: surface({ name: "ear skin", color: LIGHT, texture: { pixel: earPixel, metres: earTile(grid, earSize), reliefDepth: 0.0016 * animal.scale, draw: drawVeins, relief: raiseVeins, vars: { wrinkles, veins: inSteps(p.veins, 5) }, tuning: { wear: 0.15, gaps: 0.2 } } }),
    horn: surface({ name: "ivory and nails", color: LIGHT, texture: { pixel: ivoryPixel, metres: 0.3, reliefDepth: 0.0006, ...plain, tuning: { wear: 0.1, gaps: 0.2 } } }),
    eye: surface({ name: "eye", color: p.eye, texture: { pixel: irisPixel, metres: eyes[0].radius * 2, reliefDepth: 0.0001, ...plain, tuning: { wear: 0 } } }),
    hair: surface({ name: "hair", color: LIGHT, texture: { pixel: furPixel, metres: hairTile(animal), reliefDepth: 0.0006, ...(strands && { strands: true }), ...plain, tuning: { wear: 0.1, gaps: 0.2 } } }),
    leather: surface({ name: "leather", color: "#5a3620", texture: { pixel: leatherPixel, metres: 0.3, reliefDepth: 0.0008, ...plain, tuning: { wear: 0.6 } } }),
  };
}

/** Dark in the fold at the root, and all over the back, where no sun comes. */
const earShade = ({ edge, high, isFront }: EarPlace) => (isFront ? 0.3 * smooth(0.22, 0, edge) : 0.2) + 0.05 * smooth(0.3, 0, high);

function build(p: Form, context: BuildContext): MATHS.Object3D {
  const { rng, style: { exaggeration }, fill, plays } = context;
  const model = modelled(p, context);
  const { animal, legs, clay, bare, frame, lines, grid, detail } = model;
  const form = openedOver({ clay, bare, grid }, { isAsian: p.asian, size: p.earSize * (1 + exaggeration * 0.15) * mix(1, 0.94, p.young), width: p.earWidth, aside: p.earSpread, wave: p.earWave, fold: p.earFold, torn: p.earTorn });
  const rig = boned(model, form);
  const skins: Skins = { hide: new Skin(), ear: new Skin(), horn: new Skin(), eye: new Skin(), hair: new Skin(), leather: new Skin() };
  // Strong colours of a style would make spots of the dust.
  const coloured = colouredBy({ ...p, dust: p.dust * (1 - 0.6 * exaggeration), mud: p.mud * (1 - 0.4 * exaggeration) }, animal, model.seed);
  growHide(skins.hide, p, model, rig, coloured);
  addEars(skins.ear, { clay, bare, frame, lines, grid }, form, {
    detail, hold: rig.onEar,
    tint: (place) => coloured(place.at, place.normal, earShade(place), smooth(0.35, 1, place.edge) * smooth(0.95, 0.4, place.high)),
  }, rng.fork("ears"));
  addDetails(skins, p, { ...model, ...rig, coloured }, context);
  const materials = surfacesOf(p, model, form.size, context);
  const ahead: V3 = grid.axes[0].clone().setY(0).normalize();
  const moves = movesFor(rig.hanging, { mouth: grid.at(-32, -128), ahead, tusk: tuskEnd(grid, model.tusks), floor: (animal.drop + 0.012) * animal.scale });
  const { scale, spine, species } = animal;
  const seat = setBone(fill("back", [{ at: spine.at(6, Math.PI, -0.004 * scale), width: 0.3 * scale, depth: 0.2 * scale }]), 1);
  return standUp(SKINS.map((name) => [skins[name], materials[name]] as const), [seat], { ...animal, species: { ...species, moves }, plays }, legs, rig.bones);
}
export default defineGenerator({
  params,
  presets: {
    africanBull: {},
    africanCow: { height: 2.55, bull: 0, belly: 0.55, muscle: 0.4, bones: 0.15, headRaise: 0.45, headTurn: -0.25, headWidth: 0.94, earSpread: 0.62, earTorn: 0.05, trunkCurl: -0.6, tuskLength: 0.55, tuskThickness: 0.75, tuskSpread: 0, tuskRaise: 0.5, eyeSize: 0.62, lashes: 0.06, legThickness: 0.94, walk: 0.8, tailRaise: 0.06, mud: 0.2, dust: 0.65, skin: "#7f776e" },
    calf: { height: 1.05, bull: 0, young: 1, belly: 0.35, muscle: 0.35, bones: 0, domes: 0.25, headSize: 1.04, headRaise: 0.55, headTurn: 0.35, eyeSize: 0.9, eyeOpen: 1, lashes: 0.035, earSpread: 0.7, earWave: 0.4, earTorn: 0, veins: 0.45, trunkLength: 0.76, trunkCurl: 0.75, tuskLength: 0, walk: 0.6, tailLength: 0.58, tuft: 0.35, wrinkles: 0.85, fuzz: 0.3, mud: 0.25, mudLine: 0.22, dust: 0.35, skin: "#85796f", dustColour: "#b5a08d" },
    asianElephant: { height: 2.6, asian: 1, bull: 0.5, belly: 0.6, domes: 1, headTurn: -0.1, earFold: 0.75, earSpread: 0.3, earTorn: 0.1, veins: 0.45, trunkCurl: -0.3, tuskLength: 0.95, tuskThickness: 0.85, tuskCurve: 1.3, tuskRaise: 0.25, tuskSpread: 0.1, nails: 5, walk: 0.15, tailLength: 0.62, mud: 0.15, dust: 0.3, pink: 0.5, wrinkles: 0.6, skin: "#75706c" },
    greatTusker: { height: 3.6, bodyLength: 1.03, muscle: 0.75, bones: 0.7, back: -0.5, headSize: 1.06, headWidth: 1.1, headRaise: 0.3, headTurn: 0.1, earSize: 1.08, earSpread: 0.28, earTorn: 0.8, trunkCurl: 0.4, tuskLength: 2.3, tuskThickness: 1.12, tuskCurve: 1.1, tuskRaise: 0.35, tuskSpread: 0.12, legThickness: 1.08, walk: 0, mud: 0.75, mudLine: 0.36, dust: 0.7, wrinkles: 1, folds: 1, skin: "#7a736b" },
    trunkRaised: { height: 2.8, bull: 0.3, belly: 0.3, headRaise: 0.85, headTurn: 0, earSpread: 1, earTorn: 0.15, trunkRaise: 1, trunkCurl: 0.1, trunkSide: 0, tuskLength: 0.8, tuskThickness: 0.85, tuskRaise: 0.65, walk: 0.5, tailRaise: 0.18, mud: 0.1, dust: 0.45 },
    asianCalf: { height: 0.95, asian: 0.9, bull: 0, young: 0.8, belly: 0.75, muscle: 0.3, back: 0.6, bones: 0, domes: 0.8, headSize: 1.08, headRaise: 0.3, headTurn: 0.55, eyeSize: 0.92, eyeOpen: 1, lashes: 0.035, earFold: 0.2, earSpread: 0.55, earTorn: 0, veins: 0.3, trunkLength: 0.9, trunkCurl: -0.5, tuskLength: 0, nails: 5, legLength: 0.94, walk: 0.25, tuft: 0.3, wrinkles: 0.7, fuzz: 0.45, mud: 0.05, dust: 0.25, skin: "#7a716b", hair: "#4a3225" },
    mudBath: { height: 2.7, bull: 0.15, belly: 0.8, back: 0.35, bones: 0, headRaise: 0.25, headTurn: -0.45, earSize: 0.92, earSpread: 0.5, trunkSide: 0.7, trunkCurl: -1, tuskLength: 0.7, tuskThickness: 0.8, tuskBroken: 0.8, tuskSpread: 0.6, tuskRaise: 0.6, legLength: 0.93, walk: 0, mud: 1, mudLine: 0.52, dust: 0.1, mudColour: "#574a3e", skin: "#8b837a" },
  },
  groups: {
    Size: ["height", "bodyLength", "asian", "bull", "young"],
    Body: ["chest", "belly", "muscle", "back", "bones", "neckThickness"],
    Head: ["headSize", "headWidth", "headRaise", "headTurn", "domes"],
    Eyes: ["eyeSize", "eyeOpen", "lashes"],
    Ears: ["earSize", "earWidth", "earSpread", "earWave", "earFold", "earTorn", "veins"],
    Nose: ["trunkLength", "trunkThickness", "trunkRaise", "trunkCurl", "trunkSide", "trunkRings", "grass"],
    Mouth: ["tuskLength", "tuskThickness", "tuskRaise", "tuskCurve", "tuskSpread", "tuskBroken"],
    Legs: ["legLength", "legThickness", "footSize", "nails", "nailSize", "walk"],
    Tail: ["tailLength", "tailThickness", "tailRaise", "tuft"],
    Skin: ["wrinkles", "folds", "fuzz", "mud", "mudLine", "dust", "pink"],
  },
  places: { back: "Back" },
  build,
});
