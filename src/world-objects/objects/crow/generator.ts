import { against, buildFowl, crow, flutter, glide, hop, lookAround, PATTERNS, peck, reachesGround, stride, takeOff } from "../../kit/bird.ts";
import { choice, color, defineGenerator, num } from "../../kit/contract.ts";
import { addNoseFeathers } from "./parts/bristles.ts";
import { formOf, paintOf, shoulderPatch } from "./parts/kinds.ts";

/** All feathers are dyed from this grey, so black and white ones lie on the same drawing. */
const GROUND = "#77777a";

export default defineGenerator({
  params: {
    height: num("Height of the back", 0.228, 0.14, 0.36, 0.002),
    round: num("Roundness", 1, 0.8, 1.25, 0.01),
    fluff: num("Fluff", 0.05, 0, 1, 0.01),
    neckLength: num("Neck length", 0.95, 0.8, 1.2, 0.01),
    neckThickness: num("Neck thickness", 1, 0.85, 1.25, 0.01),
    neckRaise: num("Neck: level to high", 0.85, 0.5, 1.1, 0.01),
    headSize: num("Head size", 1, 0.8, 1.25, 0.01),
    headTurn: num("Head turn", 0, -1, 1, 0.01),
    eyeSize: num("Eye size", 1, 0.8, 1.35, 0.01),
    billLength: num("Bill length", 1, 0.65, 1.3, 0.01),
    billDepth: num("Bill: slim to heavy", 1, 0.7, 1.35, 0.01),
    throat: num("Shaggy throat", 0, 0, 1, 0.01),
    bareFace: num("Bare face", 0, 0, 1, 0.01),
    sheen: num("Sheen", 0.5, 0, 1, 0.01),
    shoulders: num("Patch on the shoulders", 0, 0, 1, 0.01),
    featherSize: num("Feather size", 0.95, 0.8, 1.2, 0.01),
    pattern: choice("Pattern", "plain", PATTERNS),
    patternStrength: num("Strength of the pattern", 0.35, 0.1, 1, 0.01),
    wingOpen: num("Wings: folded to open", 0, 0, 1, 0.01),
    wingRaise: num("Open wings: low to high", 0.25, -0.3, 0.9, 0.01),
    wingLength: num("Wing length", 1, 0.75, 1.2, 0.01),
    wingWidth: num("Wing width", 1, 0.7, 1.15, 0.01),
    tailLength: num("Tail length", 1, 0.8, 2.4, 0.01),
    tailRaise: num("Tail: low to high", 0, -0.1, 0.9, 0.01),
    tailSpread: num("Tail spread", 0.08, 0, 1, 0.01),
    tailWedge: num("Tail: square to wedge", 0.15, 0, 1, 0.01),
    legLength: num("Leg length", 1, 0.8, 1.3, 0.01),
    legThickness: num("Leg thickness", 1, 0.7, 1.4, 0.01),
    toes: num("Size of the feet", 1, 0.75, 1.3, 0.01),
    body: color("Body", "#26262a"),
    head: color("Head", "#222226"),
    nape: color("Nape", "#26262a"),
    bib: color("Throat and breast", "#242428"),
    belly: color("Belly", "#29292c"),
    gloss: color("Sheen on the feathers", "#2a2c3b"),
    wings: color("Wing coverts", "#27282f"),
    flight: color("Flight feathers", "#232329"),
    patch: color("Shoulders", "#e2dfd8"),
    under: color("Under the wing", "#3a3a3e"),
    tail: color("Tail", "#24242a"),
    mark: color("Pattern", "#4a4a50"),
    eye: color("Eyes", "#150e0c"),
    bill: color("Bill", "#2b2b2e"),
    face: color("Bare skin", "#a29c94"),
    leg: color("Feet", "#2a2a2c"),
    claw: color("Claws", "#1f1f21"),
  },
  presets: {
    carrion: {},
    hooded: { height: 0.232, neckRaise: 0.95, headTurn: 0.3, body: "#96928d", nape: "#96928d", bib: "#2a2a2d", belly: "#9b9791", sheen: 0.1 },
    raven: { height: 0.31, round: 1.05, neckRaise: 0.75, neckThickness: 1.12, headSize: 1.04, billLength: 1.12, billDepth: 1.28, throat: 0.9, tailWedge: 0.85, tailLength: 1.12, wingLength: 1.08, tailSpread: 0.15, sheen: 0.65, eyeSize: 0.85, legThickness: 1.12 },
    jackdaw: { height: 0.165, round: 1.08, neckRaise: 0.98, neckLength: 0.86, headSize: 0.98, eyeSize: 1.2, billLength: 0.72, billDepth: 0.8, headTurn: -0.3, nape: "#707279", bib: "#3a3a40", belly: "#3b3b40", body: "#333338", eye: "#d9dcd6", sheen: 0.35, legThickness: 0.95 },
    rook: { height: 0.225, neckRaise: 0.9, billLength: 1.12, billDepth: 0.88, bareFace: 1, fluff: 0.4, bill: "#7d7871", gloss: "#322d40", sheen: 0.75, headTurn: 0.2, wingOpen: 1, wingRaise: 0.45, tailSpread: 0.7 },
    magpie: { height: 0.17, round: 0.96, neckRaise: 0.95, headSize: 0.95, billLength: 0.78, billDepth: 0.9, tailLength: 2.15, tailWedge: 1, tailRaise: 0.3, shoulders: 1, wingLength: 0.84, legLength: 1.08, belly: "#e6e3dc", gloss: "#22303c", sheen: 0.5, wings: "#212838", flight: "#202b3c", tail: "#1f302f" },
  },
  groups: {
    Size: ["height", "round", "fluff"],
    Body: ["neckLength", "neckThickness", "neckRaise"],
    Top: ["headSize", "headTurn", "eyeSize", "billLength", "billDepth", "throat", "bareFace"],
    Pattern: ["sheen", "shoulders", "featherSize", "pattern", "patternStrength"],
    Wings: ["wingOpen", "wingRaise", "wingLength", "wingWidth"],
    Tail: ["tailLength", "tailRaise", "tailSpread", "tailWedge"],
    Legs: ["legLength", "legThickness", "toes"],
  },
  build(p, context) {
    const own = (hex: string) => against(hex, GROUND);
    const paint = paintOf({ body: own(p.body), head: own(p.head), nape: own(p.nape), bib: own(p.bib), belly: own(p.belly), face: own(p.face), sheen: own(p.gloss), shimmer: p.sheen, bare: p.bareFace });
    const settings = { ...p, plumage: GROUND, neck: p.head, flesh: p.bill, lobe: p.bill, sit: 0, crest: 0, comb: "none", combSize: 0, combPoints: 3, wattles: 0, lobes: 0, faceFeathers: 0.8, bareNeck: 0, cape: 0, sickles: 0, tailUpright: 0.25, footFeathers: 0, down: false } as const;
    const reach = { tilt: 0.75, most: 1.9, sink: 0.06 };
    return buildFowl(settings, context, {
      species: formOf({ ...p, wedge: p.tailWedge }),
      coat: { paint, sleek: 1, waves: 0.35, shoulders: true, tips: [[0.2, 2, 0.75], ...(p.throat > 0.05 ? [[9.6, 12.8, 0.35 + 0.4 * p.throat] as const] : [])] },
      wings: { small: own(p.wings), large: own(p.wings), flight: own(p.flight), under: own(p.under), marks: shoulderPatch(own(p.patch), p.shoulders) },
      cere: p.bareFace > 0.03 ? p.face : p.bill,
      claw: p.claw,
      chest: 10.03,
      more: ({ skins, bird, bones, detail, tile }) => {
        if (p.bareFace < 0.5) addNoseFeathers(skins.feathers, bird, { amount: 1 - p.bareFace, tint: own(p.head), hold: bones.body(14), detail, tile }, context.rng.fork("nose"));
      },
      moves: (bird, bones) => ({
        Idle: lookAround({ seconds: 5 })(bones),
        Walk: stride({ seconds: 0.72, long: 1, stands: 0.6, lift: 0.1, holds: 0.35, sway: 0.03 })(bones),
        Hop: hop({ seconds: 0.42, long: 1.1, high: 0.16, stands: 0.42 })(bones),
        ...(reachesGround(bird, bones, reach) && { Peck: peck({ seconds: 2.6, ...reach, pecks: 3 })(bones) }),
        Caw: crow({ seconds: 1.8, tail: -0.05 })(bones),
        "Take off": takeOff(bones),
        Fly: flutter(bones),
        Glide: glide(bones),
      }),
    });
  },
});
