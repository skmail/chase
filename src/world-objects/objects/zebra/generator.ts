import type * as MATHS from "../../maths/index.ts";
import { addBrush, addCalmFace, addFoot, addThemeParts, addTuftTail, bonesOf, coatPixel, EQUINE_EYE, eyeFrame, eyePixel, furPixel, growCoat, hornPixel, leatherPixel, lit, makeLegs, nothing, type Place, shapeAnimal, SPARSE_TILE, standUp, tailLine } from "../../kit/animal.ts";
import { color, defineGenerator, num } from "../../kit/contract.ts";
import { setBone } from "../../kit/rig.ts";
import { Skin } from "../../kit/shape.ts";
import { against, blend, coatDye, LIGHT, tintAt } from "./parts/coat.ts";
import { addEars } from "./parts/ears.ts";
import { ZEBRA } from "./parts/species.ts";
import { outsideOf, stripesOf } from "./parts/stripes.ts";

export default defineGenerator({
  params: {
    height: num("Height of the withers", 1.3, 0.7, 1.55, 0.01),
    bodyLength: num("Body length", 1, 0.8, 1.12, 0.01),

    chest: num("Chest depth", 1, 0.8, 1.15, 0.01),
    belly: num("Belly", 0.4, 0, 1, 0.01),
    muscle: num("Muscle", 0.55, 0, 1, 0.01),

    neckLength: num("Neck length", 1, 0.85, 1.15, 0.01),
    neckThickness: num("Neck thickness", 1, 0.8, 1.35, 0.01),
    neckRaise: num("Neck: grass to high", 0.9, 0, 1, 0.01),
    headSize: num("Head size", 1, 0.85, 1.25, 0.01),
    headTurn: num("Head turn", 0.15, -1, 1, 0.01),
    earLength: num("Ear length", 0.128, 0.09, 0.19, 0.001),
    mane: num("Mane length", 0.105, 0.04, 0.15, 0.001),

    legLength: num("Leg length", 1, 0.85, 1.35, 0.01),
    legThickness: num("Leg thickness", 1, 0.8, 1.4, 0.01),
    walk: num("Walking step", 0.12, 0, 1, 0.01),

    tailLength: num("Tail length", 0.62, 0.3, 0.75, 0.01),
    tailFullness: num("Tail fullness", 0.5, 0, 1, 0.01),
    tailSwing: num("Tail swing", 0.1, 0, 1, 0.01),

    stripes: num("Number of stripes", 1, 0.7, 1.4, 0.01),
    black: num("Share of black", 0.55, 0.3, 0.76, 0.01),
    forks: num("Forks", 0.5, 0, 1, 0.01),
    shadow: num("Shadow stripes", 0.1, 0, 1, 0.01),
    legStripes: num("Stripes down the legs", 1, 0, 1, 0.01),
    mud: num("Mud", 0.12, 0, 1, 0.01),

    coat: color("White", "#e6e0d5"),
    dark: color("Stripes", "#241e1b"),
    nose: color("Muzzle", "#38312d"),
  },
  presets: {
    plains: {},
    fine: { height: 1.48, bodyLength: 0.94, belly: 0.2, neckLength: 1.12, neckRaise: 1, headSize: 1.1, headTurn: -0.35, earLength: 0.175, mane: 0.11, legLength: 1.1, stripes: 1.3, black: 0.57, forks: 0.35, shadow: 0, walk: 0, tailLength: 0.7 },
    shadowStripes: { height: 1.34, bodyLength: 1.05, belly: 0.75, neckRaise: 0.62, headTurn: 0.35, stripes: 0.84, black: 0.42, shadow: 0.9, legStripes: 0.62, coat: "#dccfb8", nose: "#3d2c22", walk: 0.7, tailSwing: 0.4 },
    halfStriped: { height: 1.36, neckThickness: 1.12, neckRaise: 0.76, stripes: 0.9, black: 0.44, shadow: 0.45, legStripes: 0, coat: "#dcc8a8", dark: "#352620", nose: "#4a3527", walk: 0, headTurn: 0.6, mane: 0.1, tailLength: 0.7, tailFullness: 0.9 },
    foal: { height: 0.86, bodyLength: 0.82, chest: 0.84, belly: 0.1, muscle: 0.25, neckLength: 0.92, neckThickness: 0.92, neckRaise: 0.98, headSize: 1.12, earLength: 0.16, mane: 0.06, legLength: 1.32, legThickness: 1.12, tailLength: 0.4, tailFullness: 0.15, dark: "#503a2c", coat: "#e6dac4", nose: "#4b3528", black: 0.5, walk: 0.35, headTurn: 0.4, mud: 0 },
    grazing: { belly: 0.7, neckRaise: 0, headTurn: 0.1, walk: 0.5, tailSwing: 0.35, forks: 0.8 },
    dark: { height: 1.3, bodyLength: 1.02, muscle: 0.9, neckThickness: 1.28, neckRaise: 0.8, headTurn: -0.7, stripes: 0.86, black: 0.72, forks: 0.9, shadow: 0, walk: 1, tailSwing: 0.8, coat: "#d9cdb9", nose: "#2c211b", mane: 0.095 },
  },
  groups: {
    Size: ["height", "bodyLength"],
    Body: ["chest", "belly", "muscle"],
    Shape: ["neckLength", "neckThickness", "neckRaise", "headSize", "headTurn", "earLength", "mane"],
    Legs: ["legLength", "legThickness", "walk"],
    Tail: ["tailLength", "tailFullness", "tailSwing"],
    Pattern: ["stripes", "black", "forks", "shadow", "legStripes", "mud"],
  },
  places: { back: "Back" },
  build(p, { rng, style, theme, surface, fill, plays }) {
    const { detail, exaggeration, strands } = style;
    const own = rng.fork("form");
    const near = (value: number, by: number) => value * (1 + own.range(-by, by));
    const zebra = shapeAnimal(ZEBRA, {
      ...p,
      footSize: 0.94,
      raiseLeg: 0,
      age: 0,
      belly: p.belly + own.range(-0.04, 0.04),
      neckLength: near(p.neckLength, 0.012),
      headSize: near(p.headSize, 0.012) * (1 + exaggeration * 0.16),
      headTurn: p.headTurn + own.range(-0.05, 0.05),
    });
    const { spine, scale, keys: { poll } } = zebra;
    const skins = { coat: new Skin(), hair: new Skin(), horn: new Skin(), eye: new Skin(), leather: new Skin() };
    const legs = makeLegs(zebra, exaggeration);
    const tail = tailLine(zebra, p.tailLength, p.tailSwing);
    const bones = bonesOf(zebra, legs, tail);
    const stripes = stripesOf(zebra, legs, { number: p.stripes * (detail > 0.8 ? 1 : detail > 0.5 ? 0.8 : 0.58), black: p.black, forks: p.forks, legStripes: p.legStripes, uneven: 1 }, rng.fork("stripes"));
    const wedge = (place: Place) => {
      const { x, y } = stripes(place);
      const outside = y < 0.82 && y > 0.46 ? outsideOf(x, y) : 1;
      return outside > 0.023 ? 0.06 : outside > -0.025 ? 0.0135 : 0.024;
    };
    const dye = coatDye(p, stripes, scale, [1, -1].map((left) => ({ ...eyeFrame(zebra, left), long: ZEBRA.eye.long * scale * p.headSize, high: ZEBRA.eye.high * scale * p.headSize })));
    // More stripes have more edges.
    const cell = scale * Math.max(p.stripes, 1) ** 1.6;
    growCoat({
      skin: skins.coat, bare: skins.coat, columns: 32, swell: () => 0,
      // Shortest on the bridge, where the stripes are thin, and at the shoulder, where they meet from three sides.
      fine: (place) => {
        const { limb, key, level } = place;
        if (key > poll && limb < 0) return (key > poll + 2 && level > 0.6 ? 0.0075 : level > 0.05 ? 0.014 : 0.022) * cell * p.headSize;
        const isShoulder = limb < 0 ? key > 8 && key < 12 && level < 0.6 : limb < 2 && key < 1.2;
        return (isShoulder ? wedge(place) : limb < 0 ? 0.027 : 0.06) * cell;
      },
    }, zebra, legs, bones, detail, dye);
    const at = (key: number, angle: number) => tintAt(dye({ limb: -1, key, level: -Math.cos(angle), along: 0, at: spine.at(key, angle) }));
    const [white, black, nose] = [against(p.coat), against(p.dark), against(p.nose)];

    for (const skin of Object.values(skins)) skin.follow = () => bones.head;
    addEars(skins, zebra, p.earLength * (1 + exaggeration * 0.3), white, black, { detail, strands, rng: rng.fork("ears") });
    addCalmFace(skins.coat, skins.eye, zebra, { at, rim: lit(black, 0.55), under: blend(black, against("#54402f"), 0.4), detail, exaggeration });
    for (const [i, leg] of legs.entries()) {
      const foot = bones.foot(i);
      skins.horn.follow = () => foot;
      addFoot(skins.horn, leg, zebra, detail, exaggeration, rng.fork(`hoof ${i}`));
    }
    const drawn = { detail, exaggeration, strands };
    addBrush(skins.hair, zebra, { length: p.mane, falls: 0, root: (key, side) => at(Math.min(key, poll + 0.4), Math.PI - side * 0.3), tip: nose, tipped: 0.85, hold: bones.atKey, ridge: skins.coat }, { ...drawn, rng: rng.fork("mane") });
    skins.coat.follow = skins.hair.follow = bones.tail;
    // Rings on the root of the tail, and black hair at its end.
    const ring = (t: number) => (Math.sin(t * 74 * p.stripes) + (p.black - 0.6) * 3 > 0 && t > 0.05 ? black : lit(white, 0.95));
    addTuftTail(skins, zebra, tail, { full: p.tailFullness, bare: 0.42, skin: ring, tuft: lit(black, 1.15) }, { ...drawn, rng: rng.fork("tail") });
    skins.leather.follow = bones.onBody;
    addThemeParts(skins.leather, zebra, theme, detail, rng.fork("theme"));

    const plain = { draw: nothing, relief: nothing };
    const materials: Record<keyof typeof skins, MATHS.Material> = {
      coat: surface({ name: "coat", color: LIGHT, texture: { pixel: coatPixel, metres: 0.55, reliefDepth: 0.0013, ...plain, vars: { mode: 0 }, tuning: { wear: 0.2, gaps: 0.2 } } }),
      hair: surface({ name: "long hair", color: LIGHT, texture: { pixel: furPixel, metres: SPARSE_TILE, reliefDepth: 0.0008, ...(strands && { strands: true }), ...plain, tuning: { wear: 0.1, gaps: 0.1 } } }),
      horn: surface({ name: "hoof horn", color: "#3f3630", texture: { pixel: hornPixel, metres: 0.2, reliefDepth: 0.0012, ...plain } }),
      eye: surface({ name: "eye", color: EQUINE_EYE, texture: { pixel: eyePixel, metres: 0.06, reliefDepth: 0.0001, ...plain, tuning: { wear: 0.1 } } }),
      leather: surface({ name: "leather", color: "#5a3620", texture: { pixel: leatherPixel, metres: 0.3, reliefDepth: 0.0008, ...plain, tuning: { wear: 0.6 } } }),
    };
    const back = setBone(fill("back", [{ at: spine.at(6.9, Math.PI, -0.002 * scale), width: 0.26 * scale, depth: 0.16 * scale }]), 1);
    return standUp((Object.keys(skins) as (keyof typeof skins)[]).map((name) => [skins[name], materials[name]] as const), [back], { ...zebra, plays }, legs, bones);
  },
});
