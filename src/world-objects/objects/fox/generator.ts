import type * as MATHS from "../../maths/index.ts";
import { addThemeParts, bonesOf, FUR_TILE, furPixel, growClay, leatherPixel, makeLegs, mix, nothing, onClay, shapeAnimal, spineSlices, standUp } from "../../kit/animal.ts";
import { Clay } from "../../kit/clay.ts";
import { color, defineGenerator, num } from "../../kit/contract.ts";
import { addCanineLeg, addCanineWhiskers, addEarHair, addEyeball, addOpenEars, addTail, against, blend, canineHair, eyeRims, fineOf, hairWay, HeadFrame, irisPixel, LIGHT, nearestOn, nearLine, nosePixel, onSkin, tailOf, wayOf } from "../../kit/creature.ts";
import { Skin, type Tint } from "../../kit/shape.ts";
import { coatOf } from "./parts/coat.ts";
import { earsOf } from "./parts/ears.ts";
import { FOX_CM, FOX_FACE, FOX_LONG, FOX_POLL, foxOf } from "./parts/form.ts";
import { addFoxFur } from "./parts/fur.ts";
import { addFoxHead, foxEyes, type FoxHead, foxLips, PAD } from "./parts/head.ts";
import { KINDS, varyFox } from "./parts/kinds.ts";
import { foxPixel } from "./textures/coat.ts";

/** The leather that the themes put on an animal. */
const LEATHER = "#7a5438";

/** How thick the brush is along the tail: thin at its root, full behind the middle, and drawn to a soft point. */
const brushAt = (t: number) => mix(0.4, 1, Math.sin((Math.PI / 2) * Math.min(t / 0.55, 1)) ** 1.5) * (t > 0.68 ? Math.sqrt(1 - ((t - 0.68) / 0.335) ** 2.2) : 1);

export default defineGenerator({
  params: {
    height: num("Height of the withers", 0.38, 0.15, 0.9, 0.01),
    bodyLength: num("Body length", 1, 0.85, 1.15, 0.01),
    belly: num("Belly: thin to round", 0.15, 0, 1, 0.01),
    legLength: num("Leg length", 1, 0.85, 1.15, 0.01),
    legThickness: num("Leg thickness", 0.95, 0.8, 1.2, 0.01),
    headSize: num("Head size", 1, 0.85, 1.35, 0.01),
    headTurn: num("Head turn", 0.2, -1, 1, 0.01),
    neckRaise: num("Neck: low to high", 0.75, 0, 1, 0.01),
    width: num("Head width", 1, 0.88, 1.15, 0.01),
    snout: num("Snout length", 1, 0.65, 1.12, 0.01),
    jaw: num("Snout depth", 1, 0.85, 1.15, 0.01),
    earLength: num("Ear length", 1, 0.6, 1.9, 0.01),
    earWidth: num("Ear width", 1, 0.8, 1.35, 0.01),
    earRound: num("Ears: pointed to round", 0.1, 0, 1, 0.01),
    earBack: num("Ears laid back", 0, 0, 1, 0.01),
    eyeSize: num("Eye size", 1, 0.85, 1.3, 0.01),
    eyeOpen: num("Eyes: narrow to wide", 0.94, 0.4, 1.1, 0.01),
    hairLength: num("Hair length", 0.4, 0, 1, 0.01),
    ruff: num("Ruff", 0.5, 0, 1, 0.01),
    tailLength: num("Tail length", 1.02, 0.5, 1.15, 0.01),
    brush: num("Tail: thin to bushy", 0.65, 0, 1, 0.01),
    tailRaise: num("Tail: low to high", 0.12, 0, 0.8, 0.01),
    tailTip: num("Pale tip", 0.6, 0, 1, 0.01),
    mask: num("White mask and throat", 1, 0, 1, 0.01),
    stockings: num("Black stockings", 0.75, 0, 1, 0.01),
    cape: num("Dark back", 0, 0, 1, 0.01),
    frost: num("Silver hair", 0, 0, 1, 0.01),
    coat: color("Coat", "#a56a44"),
    shade: color("Back", "#6b4029"),
    pale: color("Mask and throat", "#ece6dc"),
    dark: color("Stockings and ears", "#181414"),
    tip: color("Tip of the tail", "#ece6dc"),
    nose: color("Nose", "#1f1b1b"),
    eye: color("Eyes", "#8c5c26"),
  },
  presets: KINDS,
  groups: {
    Size: ["height", "bodyLength", "legLength", "legThickness"],
    Body: ["belly", "neckRaise", "hairLength", "ruff"],
    Shape: ["headSize", "headTurn", "width", "snout", "jaw", "earLength", "earWidth", "earRound", "earBack"],
    Tail: ["tailLength", "brush", "tailRaise", "tailTip"],
    Details: ["eyeSize", "eyeOpen"],
    Pattern: ["mask", "stockings", "cape", "frost"],
  },
  vary: varyFox,
  build(p, { rng, style, theme, surface, plays }) {
    const { exaggeration, strands } = style;
    // More than this is not visible on an animal of this size.
    const detail = Math.min(style.detail, 1);
    const hasLids = detail > 0.5;
    // Half the brush at its thickest, without the hair that stands off.
    const brush = mix(0.058, 0.132, p.brush);
    const fox = shapeAnimal(foxOf({ brush, legThickness: p.legThickness, neckRaise: p.neckRaise }), { ...p, bodyLength: p.bodyLength * FOX_LONG, muscle: 0.1, chest: 1, neckLength: 1, neckThickness: mix(0.98, 1.2, p.ruff), footSize: 0.96, raiseLeg: 0, walk: 0, age: 0 });
    const { scale, spine, keys } = fox;
    const legs = makeLegs(fox, exaggeration);
    const line = tailOf(fox, { length: p.tailLength, raise: p.tailRaise, curl: 0, swing: 0.1 });
    // A thick brush lies on the ground and does not hang through it.
    const middle = (t: number) => {
      const at = line(t);
      const [soft, low] = [0.02 * scale, (fox.drop + brush * brushAt(t) * 1.05 + 0.012) * scale];
      at.y = low + soft * Math.log1p(Math.exp((at.y - low) / soft));
      return at;
    };
    const bones = bonesOf(fox, legs, middle);
    const frame = new HeadFrame(fox, { cm: FOX_CM, at: FOX_POLL });
    const { cm } = frame;
    const face: FoxHead = { width: p.width, snout: p.snout, jaw: p.jaw, eyes: p.eyeSize * (1 + exaggeration * 0.35), open: p.eyeOpen };
    const eyes = foxEyes(frame, face);
    const clay = new Clay().run(spineSlices(spine, 0, keys.poll));
    addFoxHead(clay, frame, face, eyes, hasLids);
    const lips = foxLips(clay, frame, face);
    // Straps lie on the neck, also where the cheeks hang over it.
    const bare = new Clay().run(spineSlices(spine, 0, keys.poll));
    for (const leg of legs) for (const own of [clay, bare]) addCanineLeg(own, leg, fox);
    const tail = addTail(clay, fox, middle, (t) => (brush * brushAt(t)) / (0.056 - 0.014 * t));
    const tailAt = nearestOn(Array.from({ length: 25 }, (_, i) => middle(i / 24)));

    const skins = { coat: new Skin(), nose: new Skin(), hair: new Skin(), eye: new Skin(), whisker: new Skin(), leather: new Skin() };
    const paint = coatOf({ ...p, tipLength: p.tailTip }, fox, frame, { rims: eyeRims(eyes, cm * 2.6), lips: nearLine([lips.middle, ...lips.sides], 0.12 * cm), tail: tailAt }, rng.fork("coat").range(0, 6));
    const coarse = 1.7 * detail ** -1.5;
    const features = fineOf(frame, eyes, { paws: (fox.drop + 0.08) * scale, coarse, lips: [4.2 * p.snout, -5.1, -2.5, 1.1], open: 0.77, unit: 1.1 });
    const tip = frame.at(PAD.x * p.snout + 0.3, PAD.y);
    // The nose is so small that its edge needs shorter faces than the lips.
    const fine = hasLids ? (x: number, y: number, z: number) => Math.min(features(x, y, z), (0.05 + 0.11 * Math.max(Math.hypot(x - tip.x, y - tip.y, z - tip.z) / cm - 0.95, 0)) * cm * coarse) : () => 1;
    growClay({
      skins: [skins.coat, skins.nose],
      clay,
      size: (0.018 * scale) / Math.max(detail, 0.315),
      fine,
      ...(hasLids && { focus: { at: eyes[0].middle.clone().add(eyes[1].middle).multiplyScalar(0.5), reach: 3 * cm, size: 0.3 * cm } }),
      paint,
      hold: (part, at) => (part === tail ? bones.tail(at) : bones.onBody(at)),
      turn: (_, at, normal) => {
        const way = wayOf(middle, tailAt(at));
        return Math.atan2(normal.z, normal.y * way.x - normal.x * way.y);
      },
      stiff: keys.poll + 0.9,
      ...hairWay(fox, frame, tailAt, p.tailLength, 1.15),
    }, fox, legs, bones);
    const along = (at: MATHS.Vector3) => {
      const t = tailAt(at);
      return at.distanceTo(middle(t)) < (brush * brushAt(t) * 1.12 + 0.01) * scale ? t : -1;
    };
    addFoxFur(skins.hair, skins.coat, fox, frame, { length: p.hairLength, ruff: p.ruff, brush: p.brush, tailLength: p.tailLength, detail, strands, tail: (at) => wayOf(middle, tailAt(at)), along }, rng.fork("fur"));

    const dressed = { ...fox, spine: onClay(spine, bare, 0.1 * scale, p.hairLength * 0.02 * scale) };
    skins.leather.follow = bones.onBody;
    addThemeParts(skins.leather, dressed, theme, hasLids ? Math.max(detail, 0.8) : detail, rng.fork("theme"));

    for (const skin of [skins.coat, skins.nose, skins.hair, skins.eye, skins.whisker]) skin.follow = () => bones.head;
    const ears = earsOf(frame, { length: p.earLength * (1 + exaggeration * 0.2), width: p.earWidth, round: p.earRound, back: p.earBack }, face.width);
    const fur = (x: number, y: number, z: number): Tint => paint({ at: frame.at(x, y, z), normal: frame.over, part: 0, limb: -1, key: keys.poll + 2, level: 0.8, along: 0, around: 3 }).tint;
    const root = fur(-7, 2, 3);
    // Pale in the ear, and behind it as dark as the stockings are.
    const inside = blend(root, against(p.pale), 0.62);
    const behind = blend(root, against(p.dark), mix(0.12, 0.96, Math.min(p.stockings * 3, 1)));
    // Mirrored edges turn the skin of the right ear to the outside.
    const turned = ears.map((ear) => (ear.left > 0 ? ear : { ...ear, at: (t: number, a: number, over: number) => ear.at(t, -a, over) }));
    addOpenEars(skins.coat, turned, { fur: behind, inside, root, detail });
    addEarHair(skins.whisker, ears, frame, inside, { amount: mix(0.5, 1, p.hairLength), tuft: 0, tips: behind, unit: 1.5, detail, strands }, rng.fork("ears"));
    // The places of the whiskers are measured on a wolf.
    const whiskers = Object.assign(Object.create(frame) as HeadFrame, { cm: cm * FOX_FACE });
    addCanineWhiskers(skins.nose, clay, whiskers, { snout: p.snout, detail, strands, tint: [0.05, 0.045, 0.04] }, rng.fork("whiskers"));
    const metres = eyes[0].radius * 2;
    // The pupil of a fox stands upright, as that of a cat.
    for (const eye of eyes) addEyeball(skins.eye, skins.whisker, hasLids ? eye : onSkin(eye, clay, cm), { slit: 0.34, pupil: 0.92, detail, metres });

    const plain = { draw: nothing, relief: nothing };
    const materials: Record<keyof typeof skins, MATHS.Material> = {
      coat: surface({ name: "coat", color: LIGHT, furred: true, texture: { pixel: foxPixel, metres: 0.22, reliefDepth: 0.0006, ...plain, tuning: { wear: 0.15, gaps: 0.2 } } }),
      nose: surface({ name: "nose", color: LIGHT, texture: { pixel: nosePixel, metres: 0.05, reliefDepth: 0.0002, ...plain, tuning: { wear: 0.1 } } }),
      hair: surface({ name: "fur", color: LIGHT, texture: { pixel: furPixel, metres: FUR_TILE * canineHair(p.height, p.hairLength), reliefDepth: 0.0004, ...(strands && { strands: true }), ...plain, tuning: { wear: 0.1, gaps: 0.2 } } }),
      eye: surface({ name: "eye", color: p.eye, texture: { pixel: irisPixel, metres, reliefDepth: 0.0001, ...plain, tuning: { wear: 0 } } }),
      leather: surface({ name: "leather", color: LEATHER, texture: { pixel: leatherPixel, metres: 0.3, reliefDepth: 0.0004, ...plain, tuning: { wear: 0.3 } } }),
      whisker: surface({ name: "whiskers", color: "#f0ece4", layered: true, texture: { pixel: nosePixel, metres: 0.05, reliefDepth: 0.0001, ...plain, tuning: { wear: 0 } } }),
    };
    return standUp((Object.keys(skins) as (keyof typeof skins)[]).map((name) => [skins[name], materials[name]] as const), [], { ...fox, plays }, legs, bones);
  },
});
