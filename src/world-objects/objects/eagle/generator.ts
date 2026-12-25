import { addCrest, against, buildFowl, flutter, glide, lookAround, PATTERNS, soar, stride, takeOff } from "../../kit/bird.ts";
import { choice, color, defineGenerator, num } from "../../kit/contract.ts";
import { formOf, paintOf } from "./parts/kinds.ts";

export default defineGenerator({
  params: {
    height: num("Height of the back", 0.46, 0.2, 0.6, 0.005),
    round: num("Roundness", 1, 0.8, 1.25, 0.01),
    fluff: num("Fluff", 0.05, 0, 1, 0.01),
    neckLength: num("Neck length", 1, 0.8, 1.2, 0.01),
    neckThickness: num("Neck thickness", 1, 0.85, 1.25, 0.01),
    neckRaise: num("Neck: low to high", 0.6, 0.45, 0.8, 0.01),
    headSize: num("Head size", 1, 0.85, 1.25, 0.01),
    headTurn: num("Head turn", 0, -1, 1, 0.01),
    eyeSize: num("Eye size", 1, 0.85, 1.35, 0.01),
    billLength: num("Bill length", 1, 0.55, 1.2, 0.01),
    billDepth: num("Bill depth", 1, 0.7, 1.25, 0.01),
    brow: num("Brow over the eye", 1, 0, 1.4, 0.01),
    crest: num("Crest", 0, 0, 1, 0.01),
    featherSize: num("Feather size", 0.9, 0.8, 1.2, 0.01),
    pattern: choice("Pattern", "laced", PATTERNS),
    patternStrength: num("Strength of the pattern", 0.35, 0.1, 1, 0.01),
    wingOpen: num("Wings: folded to open", 0, 0, 1, 0.01),
    wingRaise: num("Open wings: low to high", 0.25, -0.3, 1, 0.01),
    wingLength: num("Wing length", 1, 0.8, 1.2, 0.01),
    wingWidth: num("Wing width", 1, 0.7, 1.15, 0.01),
    fingers: num("Wing end: pointed to fingers", 1, 0, 1, 0.01),
    tailLength: num("Tail length", 1, 0.7, 1.5, 0.01),
    tailRaise: num("Tail: low to high", 0, -0.2, 0.6, 0.01),
    tailSpread: num("Tail spread", 0.15, 0, 0.9, 0.01),
    legLength: num("Leg length", 1, 0.85, 1.4, 0.01),
    legThickness: num("Leg thickness", 1, 0.7, 1.4, 0.01),
    toes: num("Size of the feet", 1, 0.75, 1.3, 0.01),
    plumage: color("Body", "#46362b"),
    head: color("Head", "#e9e4d8"),
    throat: color("Throat", "#e9e4d8"),
    nape: color("Nape", "#e9e4d8"),
    breast: color("Breast", "#46362b"),
    belly: color("Belly", "#3f3027"),
    rump: color("Rump", "#e4dfd2"),
    flight: color("Flight feathers", "#33291f"),
    tail: color("Tail", "#e6e1d5"),
    mark: color("Pattern", "#a08a6c"),
    eye: color("Eyes", "#e6d8a4"),
    bill: color("Bill", "#dba526"),
    cere: color("Root of the bill", "#dcae34"),
    leg: color("Feet", "#d9a02a"),
    claw: color("Talons", "#232120"),
  },
  presets: {
    bald: {},
    golden: { height: 0.44, round: 0.93, neckRaise: 0.46, tailLength: 1.2, tailSpread: 0.55, tailRaise: 0.12, billLength: 0.82, billDepth: 0.88, headSize: 0.94, featherSize: 1, wingWidth: 1.05, fluff: 0.25, headTurn: 0.25, plumage: "#4b3626", head: "#5c4029", throat: "#553a25", nape: "#a9793f", breast: "#45311f", belly: "#4a3522", rump: "#5a4430", flight: "#3a2c20", tail: "#4a3a2c", mark: "#8a6a42", eye: "#a8702c", bill: "#3b3c40", cere: "#d8ad3a", leg: "#d6a736" },
    whiteTailed: { height: 0.5, billLength: 1.12, billDepth: 1.16, neckThickness: 1.12, neckRaise: 0.5, tailLength: 0.76, tailSpread: 0.45, wingLength: 1.05, wingWidth: 1.12, headTurn: -0.3, patternStrength: 0.6, plumage: "#6b5845", head: "#b9a688", throat: "#b9a688", nape: "#b9a688", breast: "#8a745a", belly: "#59483a", rump: "#6b5845", flight: "#3c3229", tail: "#e9e5db", mark: "#b29a78" },
    harpy: { height: 0.52, round: 1.12, crest: 1, tailLength: 1.45, wingLength: 0.82, wingWidth: 1.1, legLength: 1.12, legThickness: 1.35, toes: 1.28, billDepth: 1.1, billLength: 0.9, pattern: "barred", patternStrength: 0.35, plumage: "#4a4c50", head: "#a9abac", throat: "#b4b6b6", nape: "#a9abac", breast: "#54565a", belly: "#dedcd6", rump: "#4a4c50", flight: "#4d4f53", tail: "#6a6c6e", mark: "#232427", eye: "#8f7a5a", bill: "#35373b", cere: "#54575c", leg: "#d3b04a" },
    falcon: { height: 0.25, round: 1.06, billLength: 0.6, billDepth: 0.82, headSize: 1.06, eyeSize: 1.26, neckLength: 0.85, brow: 0.6, fingers: 0, wingWidth: 0.74, wingLength: 1.04, tailLength: 0.85, legThickness: 0.85, pattern: "barred", patternStrength: 0.5, plumage: "#56616c", head: "#333a42", throat: "#e2d9c8", nape: "#333a42", breast: "#e2d9c8", belly: "#ddd5c6", rump: "#78838c", flight: "#434b54", tail: "#69737c", mark: "#2f343a", eye: "#2a1c14", bill: "#4b5057", cere: "#d9b43c", leg: "#dbb236" },
    mantling: { wingOpen: 1, wingRaise: 0.45, tailSpread: 0.75, neckRaise: 0.5, headTurn: 0.2 },
  },
  groups: {
    Size: ["height", "round", "fluff"],
    Body: ["neckLength", "neckThickness", "neckRaise"],
    Top: ["headSize", "headTurn", "eyeSize", "billLength", "billDepth", "brow", "crest"],
    Pattern: ["featherSize", "pattern", "patternStrength"],
    Wings: ["wingOpen", "wingRaise", "wingLength", "wingWidth", "fingers"],
    Tail: ["tailLength", "tailRaise", "tailSpread"],
    Legs: ["legLength", "legThickness", "toes"],
  },
  build(p, context) {
    const own = (hex: string) => against(hex, p.plumage);
    const paint = paintOf({ head: own(p.head), throat: own(p.throat), nape: p.nape === p.head ? own(p.head) : own(p.nape), breast: own(p.breast), belly: own(p.belly), rump: own(p.rump) });
    // A long tail is carried higher, so its end stays off the ground.
    const tailRaise = Math.max(p.tailRaise, 0.46 - Math.asin(0.4 / Math.max(p.tailLength, 0.9)));
    const settings = { ...p, tailRaise, sit: 0, neck: p.head, flesh: "#4a4038", lobe: "#4a4038", comb: "none", combSize: 0, combPoints: 3, wattles: 0, lobes: 0, faceFeathers: 0.8, bareNeck: 0, cape: 0.25, sickles: 0, tailUpright: 0.1, footFeathers: 0, down: false } as const;
    return buildFowl(settings, context, {
      species: formOf(p),
      coat: { paint, sleek: 0.5, clear: 0.98, waves: 0, trousers: true, tips: [[0.3, 2.4, 1.2], [6.6, 9, 1.1], [9, 17, 0.45]] },
      wings: { small: [1, 1, 1], large: [0.95, 0.95, 0.95], flight: own(p.flight) },
      cere: p.cere,
      claw: p.claw,
      chest: 10.2,
      more: ({ skins, bird, bones, detail, tile }) => {
        const { back } = bird.species.head.comb;
        if (p.crest > 0.03) addCrest(skins.feathers, bird, { at: back, size: p.crest * 0.6, tint: own(p.nape), hold: bones.body(14), detail, tile, front: 0.4 }, context.rng.fork("crest"));
      },
      moves: (_, bones) => ({
        Walk: stride({ seconds: 1.3, long: 0.6, stands: 0.64, lift: 0.12, holds: 0.3, sway: 0.05 })(bones),
        "Look around": lookAround({ seconds: 5 })(bones),
        "Take off": takeOff(bones),
        Flap: flutter(bones),
        Glide: glide(bones),
        Soar: soar(bones),
      }),
    });
  },
});
