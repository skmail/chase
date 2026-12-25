import * as MATHS from "../../maths/index.ts";
import { addFoot, addThemeParts, bonesOf, eyePixel, FUR_TILE, furPixel, growCoat, hornPixel, leatherPixel, makeLegs, nothing, shapeAnimal, smooth, standUp } from "../../kit/animal.ts";
import { color, defineGenerator, num } from "../../kit/contract.ts";
import { setBone } from "../../kit/rig.ts";
import { Skin, type Tint } from "../../kit/shape.ts";
import { addAntlers } from "../../kit/horns.ts";
import { against, blend, coatDye } from "./parts/coat.ts";
import { addDeerEars } from "./parts/ears.ts";
import { addFuzz, addMane, addTail, tailOf } from "./parts/hair.ts";
import { addFace, EYE } from "./parts/head.ts";
import { deerOf } from "../../kit/species.ts";
import { deerPixel } from "./textures/coat.ts";
import { spottedPixel } from "./textures/spots.ts";

const LEATHER = "#5a3620";
/** Coat, neck and belly: red, grey brown, sand, dark, white. */
const COATS = [["#7b5d48", "#5f4c41", "#b9aa95"], ["#7d6a57", "#695a4d", "#c4b7a3"], ["#977358", "#856c58", "#d3c3aa"], ["#5a4334", "#463529", "#a8947a"], ["#ddd5c6", "#d6cdbd", "#ece6da"]] as const;

export default defineGenerator({
  params: {
    height: num("Height of the withers", 1.22, 0.45, 1.5, 0.01),
    bodyLength: num("Body length", 1, 0.8, 1.12, 0.01),
    stag: num("Build: hind to stag", 1, 0, 1, 0.01),
    chest: num("Chest", 1, 0.85, 1.25, 0.01),
    belly: num("Belly", 0.35, 0, 1, 0.01),
    muscle: num("Muscles", 0.6, 0, 1, 0.01),
    neckLength: num("Neck length", 1, 0.85, 1.12, 0.01),
    neckThickness: num("Neck thickness", 1.12, 0.8, 1.45, 0.01),
    neckRaise: num("Neck: grazing to high", 0.97, 0, 1, 0.01),
    headSize: num("Head size", 1, 0.9, 1.3, 0.01),
    headTurn: num("Head turn", 0.15, -1, 1, 0.01),
    earLength: num("Ear length", 0.18, 0.1, 0.24, 0.005),

    antlerSize: num("Antler size", 0.66, 0, 1.05, 0.01),
    tines: num("Tines on each side", 7, 1, 9, 1),
    antlerSpread: num("Antler spread", 1, 0.4, 1.5, 0.01),
    antlerCurve: num("Antler curve", 1, 0.2, 1.7, 0.01),
    palm: num("Antlers: round to flat hand", 0, 0, 1, 0.01),
    antlerThickness: num("Antler thickness", 1, 0.7, 1.5, 0.01),

    legLength: num("Leg length", 1, 0.85, 1.2, 0.01),
    legThickness: num("Leg thickness", 1, 0.85, 1.35, 0.01),
    hoofSize: num("Hoof size", 1, 0.8, 1.4, 0.01),
    walk: num("Walking step", 0.12, 0, 1, 0.01),
    tailLength: num("Tail length", 0.17, 0.08, 0.35, 0.01),

    mane: num("Neck mane", 0.55, 0, 1, 0.01),
    winter: num("Winter coat", 0, 0, 1, 0.01),
    spots: num("White spots", 0, 0, 1, 0.05),
    rump: num("Light rump", 0.85, 0, 1, 0.01),
    backLine: num("Dark line on the back", 0.2, 0, 1, 0.01),
    coat: color("Coat", "#775e4d"),
    neck: color("Neck, head and legs", "#6e5d52"),
    pale: color("Belly and throat", "#b9aa95"),
    nose: color("Nose", "#1b1817"),
    antler: color("Antlers", "#9c8f80"),
    hoof: color("Hooves", "#2b2521"),
  },
  presets: {
    redStag: {},
    roeBuck: { height: 0.72, bodyLength: 0.88, stag: 0.1, chest: 0.94, belly: 0.15, muscle: 0.35, neckThickness: 0.86, headSize: 1.1, headTurn: -0.35, earLength: 0.21, antlerSize: 0.3, tines: 3, antlerSpread: 0.5, antlerCurve: 0.35, antlerThickness: 1.15, legLength: 1.08, legThickness: 0.9, walk: 0.35, tailLength: 0.08, mane: 0, coat: "#87634c", neck: "#756052", pale: "#dcc6a4", rump: 0.9, backLine: 0 },
    fallowBuck: { height: 0.92, stag: 0.65, belly: 0.3, neckThickness: 1.05, neckRaise: 0.9, headTurn: 0.4, antlerSize: 0.66, tines: 8, antlerSpread: 1.05, antlerCurve: 1.15, palm: 1, legLength: 0.95, tailLength: 0.3, mane: 0, spots: 1, backLine: 1, rump: 1, coat: "#91694c", neck: "#7d6350", pale: "#e2d2b4", antler: "#a8987f" },
    hind: { height: 1.06, stag: 0, belly: 0.4, muscle: 0.35, neckThickness: 1, neckRaise: 0.93, headTurn: 0, earLength: 0.19, antlerSize: 0, mane: 0, coat: "#857468", neck: "#776a60", pale: "#cfc3b0", rump: 1 },
    fawn: { height: 0.55, bodyLength: 0.82, stag: 0, chest: 0.88, belly: 0, muscle: 0.15, neckLength: 0.9, neckThickness: 0.82, neckRaise: 0.9, headSize: 1.24, headTurn: 0.45, earLength: 0.23, antlerSize: 0, legLength: 1.17, legThickness: 1.05, hoofSize: 0.9, walk: 0.3, tailLength: 0.14, mane: 0, spots: 1, backLine: 0.4, rump: 0.6, coat: "#8c654a", neck: "#806754", pale: "#e0cdae" },
    winterStag: { height: 1.28, chest: 1.12, belly: 0.55, neckThickness: 1.35, neckRaise: 0.55, headTurn: -0.2, antlerSize: 0.86, tines: 8, antlerSpread: 1.15, mane: 1, winter: 1, legThickness: 1.1, coat: "#6c5b4c", neck: "#5c4d42", pale: "#b3a48f", antler: "#8c7458" },
    whiteStag: { height: 1.18, neckRaise: 1, headTurn: -0.5, antlerSize: 0.8, tines: 6, antlerSpread: 0.8, antlerCurve: 0.7, walk: 0.5, mane: 0.7, coat: "#d9d1c2", neck: "#d2c8b7", pale: "#ece6da", rump: 0.3, backLine: 0, nose: "#6d5148", antler: "#c0ab8b", hoof: "#5a4c42" },
    reindeer: { height: 1.06, bodyLength: 1.08, stag: 0.3, chest: 1.22, belly: 0.75, neckLength: 0.9, neckThickness: 1.32, neckRaise: 0.42, headSize: 1.1, headTurn: 0.25, earLength: 0.115, antlerSize: 0.86, tines: 7, antlerSpread: 0.75, antlerCurve: 1.6, palm: 0.3, antlerThickness: 0.95, legLength: 0.88, legThickness: 1.25, hoofSize: 1.35, tailLength: 0.13, mane: 0.8, winter: 0.55, coat: "#6b5a4d", neck: "#b9ab98", pale: "#d3c8b7", rump: 1, antler: "#a8927a" },
  },
  groups: {
    Size: ["height", "bodyLength"],
    Body: ["stag", "chest", "belly", "muscle"],
    Shape: ["neckLength", "neckThickness", "neckRaise", "headSize", "headTurn", "earLength"],
    Top: ["antlerSize", "tines", "antlerSpread", "antlerCurve", "palm", "antlerThickness"],
    Legs: ["legLength", "legThickness", "hoofSize", "walk"],
    Details: ["mane", "winter", "tailLength"],
    Pattern: ["spots", "rump", "backLine"],
  },
  places: { back: "Back" },
  vary(rng) {
    const [coat, neck, pale] = rng.pick(COATS);
    return { coat, neck, pale, height: rng.range(0.8, 1.35), spots: rng.chance(0.25) ? 1 : 0, winter: rng.chance(0.3) ? rng.range(0.4, 1) : 0 };
  },
  build(p, { rng, style, theme, surface, fill }) {
    const { detail, exaggeration, strands } = style;
    const own = rng.fork("form");
    const near = (value: number, by: number) => value * (1 + own.range(-by, by));
    const deer = shapeAnimal(deerOf({ ...p, hoofTint: against(p.hoof, p.antler) }), {
      ...p,
      footSize: p.hoofSize,
      raiseLeg: 0,
      age: 0,
      neckLength: near(p.neckLength, 0.012),
      headSize: near(p.headSize, 0.012) * (1 + exaggeration * 0.16),
      headTurn: p.headTurn + own.range(-0.05, 0.05),
    });
    const { spine, scale, headKey, build } = deer;
    const skins = { coat: new Skin(), spotted: new Skin(), hair: new Skin(), antler: new Skin(), eye: new Skin(), leather: new Skin() };
    const dye = coatDye({ ...p, belly: p.pale }, deer);
    const legs = makeLegs(deer, exaggeration);
    const tail = tailOf(deer, p.tailLength);
    const bones = bonesOf(deer, legs, tail);
    growCoat({ skin: skins.coat, bare: skins.spotted, columns: 72, swell: ({ limb, key }) => (limb < 0 ? p.winter * 0.017 * scale * smooth(0, 2, key) * smooth(deer.keys.poll + 1, deer.keys.poll - 2, key) : 0) }, deer, legs, bones, detail, dye);
    const drawn = { detail, exaggeration, strands };
    addFuzz(skins.hair, skins.coat, deer, { ...drawn, rng: rng.fork("fuzz") });
    addMane(skins.hair, skins.coat, deer, { mane: p.mane, winter: p.winter, tint: (skin: Tint) => skin }, { ...drawn, rng: rng.fork("mane") });
    const at = (key: number, angle: number) => dye({ limb: -1, key, level: -Math.cos(angle), along: 0, at: spine.at(key, angle) }).own;
    const onHead = (key: number, level = 0.2) => at(key, Math.acos(-level));

    for (const skin of Object.values(skins)) skin.follow = () => bones.head;
    addDeerEars(skins, deer, { length: p.earLength * (1 + exaggeration * 0.3), fur: onHead(headKey(0.1)), inside: blend(against(p.pale, p.coat), against(p.neck, p.coat), 0.25), edge: blend(against(p.neck, p.coat), against(p.nose, p.coat), 0.6), detail, strands }, rng.fork("ears"));
    addFace({ coat: skins.coat, eye: skins.eye, bare: skins.eye }, deer, onHead, against(p.nose, EYE), detail, exaggeration);
    // The antlers stand on the forehead, and go with the head.
    const [root, front] = [spine.at(headKey(0.13), Math.PI), spine.at(headKey(0.8), Math.PI)];
    const side = spine.section(headKey(0.13)).side.clone().normalize();
    const axis = front.sub(root).normalize();
    const fore = axis.clone().applyAxisAngle(side, 0.6 * (side.z > 0 ? 1 : -1));
    const up = side.clone().cross(fore).normalize();
    if (up.y < 0) up.negate();
    const apart = 0.032 * scale * build.headSize;
    addAntlers(skins.antler, { at: root.addScaledVector(up, -0.012 * scale * build.headSize), fore, up, side, apart }, { size: p.antlerSize * scale * (1 + exaggeration * 0.1), tines: p.tines, spread: p.antlerSpread, curve: p.antlerCurve, palm: p.palm, thick: p.antlerThickness * (1 + exaggeration * 0.4) }, detail, rng.fork("antlers"));
    for (const [i, leg] of legs.entries()) {
      const foot = bones.foot(i);
      skins.antler.follow = () => foot;
      addFoot(skins.antler, leg, deer, detail, exaggeration, rng.fork(`hoof ${i}`));
    }
    skins.coat.follow = bones.tail;
    addTail(skins.coat, deer, tail, at(2.6, Math.PI), against(p.pale, p.coat), detail);
    skins.leather.follow = bones.onBody;
    addThemeParts(skins.leather, { spine, scale: scale * 0.8, keys: { chest: deer.keys.chest + 0.55 } }, theme, detail, rng.fork("theme"));

    const plain = { draw: nothing, relief: nothing };
    const materials: Record<keyof typeof skins, MATHS.Material> = {
      coat: surface({ name: "coat", color: p.coat, texture: { pixel: deerPixel, metres: 0.5, reliefDepth: 0.0008 + 0.0016 * Math.round(p.winter * 4) / 4, ...plain, vars: { mode: 0 }, tuning: { wear: 0.2, gaps: 0.2 } } }),
      spotted: surface({ name: "spotted coat", color: p.coat, texture: { pixel: spottedPixel, metres: p.height < 0.75 ? 0.32 : 0.5, reliefDepth: 0.0008, ...plain, vars: { mode: 0, spots: p.spots }, tuning: { wear: 0.2, gaps: 0.2 } } }),
      hair: surface({ name: "fur", color: p.coat, texture: { pixel: furPixel, metres: FUR_TILE, reliefDepth: 0.002, ...(strands && { strands: true }), ...plain, tuning: { wear: 0.1, gaps: 0.5 } } }),
      antler: surface({ name: "antler", color: p.antler, texture: { pixel: hornPixel, metres: 0.12, reliefDepth: 0.001, ...plain, tuning: { wear: 0.4 } } }),
      eye: surface({ name: "eye", color: EYE, texture: { pixel: eyePixel, metres: 0.06, reliefDepth: 0.0001, ...plain, tuning: { wear: 0.1 } } }),
      leather: surface({ name: "leather", color: LEATHER, texture: { pixel: leatherPixel, metres: 0.3, reliefDepth: 0.0008, ...plain, tuning: { wear: 0.6 } } }),
    };
    const seat = spine.at(6.9, Math.PI, -0.002 * scale);
    const back = setBone(fill("back", [{ at: seat, width: 0.24 * scale, depth: 0.16 * scale }]), 1);
    return standUp((Object.keys(skins) as (keyof typeof skins)[]).map((name) => [skins[name], materials[name]] as const), [back], deer, legs, bones);
  },
});
