import type * as MATHS from "../../maths/index.ts";
import { addThemeParts, bonesOf, FUR_TILE, furPixel, growClay, makeLegs, mix, nothing, onClay, shapeAnimal, smooth, spineSlices, standUp } from "../../kit/animal.ts";
import { Clay } from "../../kit/clay.ts";
import { color, defineGenerator, num } from "../../kit/contract.ts";
import { addEyeball, addOpenEars, addTail, against, blend, eyeRims, fineOf, hairWay, HeadFrame, irisPixel, LIGHT, nearestOn, nearLine, nosePixel, onSkin, tailOf, wayOf } from "../../kit/creature.ts";
import { Skin } from "../../kit/shape.ts";
import { addBreast, addLeg, valleyOf } from "./parts/body.ts";
import { BREEDS, varyRabbit } from "./parts/breeds.ts";
import { coatOf } from "./parts/coat.ts";
import { addRabbitFur, fineness } from "./parts/hair.ts";
import { addHead, addWhiskers, earsOf, eyesOf, lipLine } from "./parts/head.ts";
import { softHold } from "./parts/hold.ts";
import { addSenses } from "./parts/moves.ts";
import { POLL, speciesOf } from "./parts/species.ts";
import { rabbitPixel } from "./textures/coat.ts";

export default defineGenerator({
  params: {
    height: num("Height of the withers", 0.17, 0.07, 0.35, 0.005),
    bodyLength: num("Body length", 1, 0.8, 1.25, 0.01),
    weight: num("Weight: lean to heavy", 0.55, 0, 1, 0.01),
    legLength: num("Leg length", 1, 0.7, 1.4, 0.01),
    headSize: num("Head size", 1, 0.85, 1.45, 0.01),
    headTurn: num("Head turn", 0.15, -1, 1, 0.01),
    neckRaise: num("Neck: low to high", 0.6, 0, 1, 0.01),
    muzzle: num("Muzzle length", 1, 0.7, 1.25, 0.01),
    cheeks: num("Cheeks", 1, 0.85, 1.25, 0.01),
    earLength: num("Ear length", 0.95, 0.45, 1.6, 0.01),
    earWidth: num("Ear width", 1, 0.7, 1.5, 0.01),
    hang: num("Ears: standing to hanging", 0, 0, 1, 0.01),
    earTips: num("Black ear tips", 0.15, 0, 1, 0.01),
    eyeSize: num("Eye size", 1, 0.8, 1.3, 0.01),
    furLength: num("Fur length", 0.2, 0, 1, 0.01),
    whiskers: num("Whiskers", 1, 0, 1.4, 0.01),
    pale: num("Pale lower side", 0.85, 0, 1, 0.01),
    white: num("White marks", 0, 0, 1, 0.01),
    coat: color("Coat", "#a08d76"),
    back: color("Back", "#6b5c4c"),
    belly: color("Belly", "#d8cdbb"),
    nose: color("Nose", "#8a6e60"),
    eye: color("Eyes", "#7a5030"),
  },
  presets: BREEDS,
  groups: {
    Size: ["height", "bodyLength", "legLength"],
    Body: ["weight", "neckRaise", "furLength"],
    Head: ["headSize", "headTurn", "muzzle", "cheeks", "eyeSize", "whiskers"],
    Ears: ["earLength", "earWidth", "hang", "earTips"],
    Pattern: ["pale", "white"],
  },
  vary: varyRabbit,
  build(p, { rng, style, theme, surface, plays }) {
    const { exaggeration, strands } = style;
    const detail = Math.min(style.detail, 1);
    const hasLids = detail > 0.5;
    const hare = smooth(1.05, 1.3, p.legLength);
    const { species, cm: unit } = speciesOf(hare);
    const animal = shapeAnimal(species, { ...p, belly: p.weight, chest: 1, muscle: 0.3 + p.weight * 0.4, neckLength: 1, neckThickness: mix(0.92, 1.12, p.weight), legThickness: 1, footSize: 1, raiseLeg: 0, walk: 0, age: 0 });
    const { scale, spine, keys } = animal;
    const legs = makeLegs(animal, exaggeration);
    const middle = tailOf(animal, { length: 0.17, raise: 0.6, curl: 0.3 });
    const bones = bonesOf(animal, legs, middle);
    const frame = new HeadFrame(animal, { cm: unit, at: POLL });
    const { cm } = frame;
    const face = { muzzle: p.muzzle, cheeks: p.cheeks, eyes: p.eyeSize * (1 + exaggeration * 0.3) };
    const eyes = eyesOf(frame, face);
    const clay = new Clay().run(spineSlices(spine, 0, keys.poll));
    addHead(clay, frame, face, eyes, hasLids);
    const lips = lipLine(clay, frame, face);
    addBreast(clay, animal, hare);
    for (const leg of legs) addLeg(clay, leg, animal, hare);
    const tail = addTail(clay, animal, middle, 1, (t) => [1 + 0.6 * Math.sin(Math.PI * t), 1 + 0.5 * Math.sin(Math.PI * t)]);
    const tailAt = nearestOn(Array.from({ length: 13 }, (_, i) => middle(i / 12)));
    const ears = earsOf(frame, { length: p.earLength * (1 + exaggeration * 0.2), width: p.earWidth, hang: p.hang });
    const senses = addSenses(bones, frame, ears.map((ear) => ear.at(0, 0, 0)), frame.at(3.6 * p.muzzle, -1));

    const held = softHold(bones, animal, legs, hare);

    const skins = { coat: new Skin(), hair: new Skin(), eye: new Skin(), whisker: new Skin() };
    const valley = valleyOf(animal, legs, hare);
    const paint = coatOf(p, animal, frame, { valley: (at) => valley(at, 0.05), rims: eyeRims(eyes, cm), lips: nearLine(lips, 0.09 * cm), tail });
    growClay({
      skins: [skins.coat],
      clay,
      size: (0.03 * scale) / Math.max(detail, 0.315),
      fine: hasLids ? fineOf(frame, eyes, { paws: (animal.drop + 0.06) * scale, coarse: 1.6 * detail ** -1.5, lips: [3, -2.8, -0.6, 0.9], open: 0.8 }) : () => 1,
      paint,
      hold: (part, at) => (part === tail ? bones.tail(at) : held.onBody(at)),
      turn: (_, at, normal) => {
        const way = wayOf(middle, tailAt(at));
        return Math.atan2(normal.z, normal.y * way.x - normal.x * way.y);
      },
      soft: true,
      stiff: keys.poll + 0.5,
      ...hairWay(animal, frame, tailAt, 0.17),
    }, animal, legs, held);

    if (strands && detail > 0.5 && p.furLength > 0.05) addRabbitFur([skins.hair, skins.coat], animal, frame, { length: p.furLength, height: p.height, bodyLength: p.bodyLength, detail, tail: (at) => wayOf(middle, tailAt(at)), valley, isOutside: (at) => clay.far(clay.room(at.x, at.y, at.z, 0.05 * scale), at.x, at.y, at.z) > -0.014 * scale }, rng);
    skins.whisker.follow = held.onBody;
    addThemeParts(skins.whisker, { ...animal, spine: onClay(spine, clay, 0.1 * scale), stands: 0.003 }, theme, detail, rng.fork("theme"));

    for (const skin of [skins.coat, skins.hair, skins.eye]) skin.follow = () => bones.head;
    skins.whisker.follow = senses.nose;
    const fur = blend(against(p.coat), against(p.back), 0.35);
    ears.forEach((ear, i) => {
      skins.coat.follow = () => senses.ears[i]!;
      addOpenEars(skins.coat, [ear], { fur, inside: against("#c99f92"), detail: detail * 0.75, thick: 0.16, tip: { tint: [0.1, 0.09, 0.085], from: mix(1.05, 0.74, p.earTips) } });
    });
    if (p.whiskers > 0 && hasLids) addWhiskers(skins.whisker, clay, frame, p, rng);
    const metres = eyes[0].radius * 2;
    for (const eye of eyes) addEyeball(skins.eye, skins.whisker, hasLids ? eye : onSkin(eye, clay, cm), { slit: 1, pupil: 0.86, shine: 0.45, detail, metres });

    const plain = { draw: nothing, relief: nothing };
    const materials: Record<keyof typeof skins, MATHS.Material> = {
      coat: surface({ name: "coat", color: LIGHT, furred: true, texture: { pixel: rabbitPixel, metres: 0.2, reliefDepth: 0.0004, ...plain, tuning: { wear: 0.15, gaps: 0.2 } } }),
      hair: surface({ name: "fur", color: LIGHT, texture: { pixel: furPixel, metres: FUR_TILE * fineness(p.height), reliefDepth: 0.0003, ...(strands && { strands: true }), ...plain, tuning: { wear: 0.1, gaps: 0.2 } } }),
      eye: surface({ name: "eye", color: p.eye, texture: { pixel: irisPixel, metres, reliefDepth: 0.0001, ...plain, tuning: { wear: 0 } } }),
      whisker: surface({ name: "whiskers", color: "#f0ece4", texture: { pixel: nosePixel, metres: 0.03, reliefDepth: 0.0001, ...plain, tuning: { wear: 0 } } }),
    };
    return standUp((Object.keys(skins) as (keyof typeof skins)[]).map((name) => [skins[name], materials[name]] as const), [], { ...animal, plays }, legs, bones);
  },
});
