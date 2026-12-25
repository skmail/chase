import { addCrest, against, buildFowl, flap, lookAround, PATTERNS, peck, reachesGround, stance, stride, swim } from "../../kit/bird.ts";
import { choice, color, defineGenerator, num, toggle } from "../../kit/contract.ts";
import { addCurls } from "./parts/curls.ts";
import { paintOf, ringAt } from "./parts/paint.ts";
import { DUCK } from "./parts/species.ts";

/** Body, head, breast, back, rump, wing, tail and bill: white, drake, brown, black and white, blue, buff. */
const COATS = [["#e8e5dc", "#eae7de", "#e8e5dc", "#e8e5dc", "#e8e5dc", "#e4e1d8", "#e8e5dc", "#d98a34"], ["#a9a49b", "#1d4a35", "#4a2a20", "#6b5a4c", "#1d2022", "#8b8178", "#dedbd3", "#c2a63e"], ["#8a6a4a", "#9a7a58", "#87613f", "#5b4431", "#7a5c40", "#6a5240", "#a08565", "#a87840"], ["#25272a", "#222528", "#e6e3da", "#232528", "#202225", "#26282b", "#232528", "#4c4d4a"], ["#7d8790", "#5b6670", "#e2dfd7", "#6c7780", "#6f7a83", "#66717a", "#7d8790", "#6d7466"], ["#c79a62", "#a87a48", "#c08e55", "#b98a54", "#c49860", "#d3ab76", "#c79a62", "#c98f45"]] as const;

export default defineGenerator({
  params: {
    height: num("Height of the back", 0.27, 0.1, 0.4, 0.005),
    long: num("Body length", 1, 0.72, 1.12, 0.01),
    round: num("Roundness", 1, 0.75, 1.25, 0.01),
    upright: num("Stance: level to upright", 0, 0, 0.85, 0.01),
    fluff: num("Fluff", 0.05, 0, 1, 0.01),
    sit: num("Stand, or float low", 0, 0, 1, 0.01),

    neckLength: num("Neck length", 1, 0.55, 1.35, 0.01),
    neckThickness: num("Neck thickness", 1, 0.75, 1.25, 0.01),
    neckRaise: num("Neck: low to high", 0.6, 0.3, 0.8, 0.01),
    headSize: num("Head size", 1, 0.85, 1.8, 0.01),
    headTurn: num("Head turn", 0, -1, 1, 0.01),
    billLength: num("Bill length", 1, 0.5, 1.2, 0.01),
    crest: num("Crest", 0, 0, 1, 0.01),

    down: toggle("Down of a duckling", false),
    featherSize: num("Feather size", 1.12, 0.75, 1.3, 0.01),
    pattern: choice("Pattern", "plain", PATTERNS),
    patternStrength: num("Strength of the pattern", 0.6, 0.1, 1, 0.01),
    waves: num("Fine waves on the feathers", 0.15, 0, 1, 0.05),
    ring: toggle("White ring around the neck", false),

    wingOpen: num("Wings: folded to open", 0, 0, 1, 0.01),
    wingRaise: num("Open wings: low to high", 0.3, -0.5, 1, 0.01),

    tailLength: num("Tail length", 1, 0.5, 1.25, 0.01),
    tailRaise: num("Tail: low to high", 0.15, -0.2, 0.7, 0.01),
    tailSpread: num("Tail spread", 0.35, 0, 0.9, 0.01),
    curls: num("Curled tail feathers", 0, 0, 1, 0.01),

    legLength: num("Leg length", 1, 0.8, 1.7, 0.01),
    legThickness: num("Leg thickness", 1, 0.75, 1.5, 0.01),

    plumage: color("Body", "#e8e5dc"),
    head: color("Head", "#eae7de"),
    breast: color("Breast", "#e8e5dc"),
    back: color("Back", "#e8e5dc"),
    rump: color("Rump", "#e8e5dc"),
    wing: color("Wings", "#e4e1d8"),
    patch: color("Wing patch", "#e8e5dc"),
    tail: color("Tail", "#e8e5dc"),
    mark: color("Pattern", "#3a2a20"),
    eye: color("Eyes", "#241a15"),
    bill: color("Bill", "#d98a34"),
    nail: color("Nail of the bill", "#d9a262"),
    leg: color("Legs", "#d0702c"),
  },
  presets: {
    farm: { height: 0.31, long: 1.1, round: 1.12, upright: 0.24, fluff: 0.2, neckLength: 1.22, neckRaise: 0.68, tailRaise: 0.6, tailSpread: 0.6, legThickness: 1.15 },
    drake: { ring: true, waves: 0.8, curls: 1, plumage: "#b3aea5", head: "#1d4a35", breast: "#3b211a", back: "#6b5a4c", rump: "#1d2022", wing: "#8b8178", patch: "#2b4a7d", tail: "#dedbd3", bill: "#c2a63e", nail: "#26241f", leg: "#cf6428", headTurn: 0.12 },
    brown: { height: 0.25, neckRaise: 0.42, neckLength: 0.85, headTurn: -0.4, tailSpread: 0.6, tailRaise: 0.05, pattern: "laced", patternStrength: 0.85, plumage: "#8a6a4a", head: "#9a7a58", breast: "#87613f", back: "#6b5038", rump: "#7a5c40", wing: "#6a5240", patch: "#34548a", tail: "#a08565", bill: "#a87840", nail: "#4a3a2a", leg: "#c4703a" },
    black: { wingOpen: 0.95, wingRaise: 0.5, neckRaise: 0.68, tailRaise: 0.5, tailSpread: 0.8, plumage: "#25272a", head: "#222528", breast: "#e6e3da", back: "#232528", rump: "#202225", wing: "#26282b", patch: "#1f4a46", tail: "#232528", bill: "#4c4d4a", nail: "#2b2b2a", leg: "#5a4a3c" },
    runner: { upright: 0.8, long: 0.95, round: 0.78, neckLength: 1.3, neckThickness: 0.88, neckRaise: 0.68, legLength: 1.45, tailRaise: 0, tailSpread: 0.1, plumage: "#e4dfd2", head: "#a87a48", ring: true, breast: "#b98a54", back: "#b98a54", rump: "#c49860", wing: "#d9cdb6", patch: "#b98a54", tail: "#a87a48", bill: "#c98f45", nail: "#7a5a34" },
    crested: { round: 1.12, crest: 1, fluff: 0.5, neckRaise: 0.55, neckLength: 0.92, tailSpread: 0.75, tailRaise: 0.6, tailLength: 1.2, headTurn: 0.3, plumage: "#7d8790", head: "#5b6670", breast: "#e2dfd7", back: "#6c7780", rump: "#6f7a83", wing: "#66717a", patch: "#d9d6cd", tail: "#7d8790", bill: "#6d7466", nail: "#33363a", leg: "#a8643a" },
    duckling: { down: true, height: 0.1, long: 0.74, round: 1.05, neckLength: 0.55, neckThickness: 1.15, headSize: 1.5, billLength: 0.52, neckRaise: 0.5, fluff: 0.5, legThickness: 1.25, plumage: "#d9b04a", head: "#d9b04a", breast: "#dcb858", back: "#4c3a26", rump: "#d9b04a", wing: "#8a6a38", patch: "#8a6a38", tail: "#4c3a26", bill: "#5a4a40", nail: "#a07a60", leg: "#5e5244" },
    swimming: { sit: 1, legLength: 0.8, height: 0.28, neckRaise: 0.5, neckLength: 0.95, tailRaise: 0.3, tailSpread: 0.5, headTurn: -0.15, featherSize: 1.05, plumage: "#c79a62", head: "#a87a48", breast: "#c08e55", back: "#b98a54", rump: "#c49860", wing: "#d3ab76", patch: "#efe6d2", tail: "#c79a62", bill: "#c98f45", nail: "#7a5a34" },
  },
  groups: {
    Size: ["height", "long", "round", "fluff"],
    Body: ["upright", "sit", "neckLength", "neckThickness", "neckRaise"],
    Top: ["headSize", "headTurn", "billLength", "crest"],
    Pattern: ["down", "featherSize", "pattern", "patternStrength", "waves", "ring"],
    Wings: ["wingOpen", "wingRaise"],
    Tail: ["tailLength", "tailRaise", "tailSpread", "curls"],
    Legs: ["legLength", "legThickness"],
  },
  vary(rng) {
    const [plumage, head, breast, back, rump, wing, tail, bill] = rng.pick(COATS);
    return { plumage, head, breast, back, rump, wing, tail, bill, down: false, headSize: rng.range(0.9, 1.1), wingOpen: 0, height: rng.range(0.22, 0.34) };
  },
  build(p, context) {
    const { detail } = context.style;
    // On the water it only bends its neck.
    const reach = { tilt: p.sit > 0.3 ? 0.35 : 0.7, most: 1.9, sink: 0.05 };
    const own = (hex: string) => against(hex, p.plumage);
    const paint = paintOf({ head: own(p.head), breast: own(p.breast), back: own(p.back), rump: own(p.rump), down: p.down });
    // The wings of a duckling are stumps.
    const settings = { ...p, wingOpen: p.down ? p.wingOpen * 0.4 : p.wingOpen, ...(detail < 1 && { tailSpread: Math.max(p.tailSpread, 0.6), tailRaise: Math.min(p.tailRaise, 0.4), tailLength: Math.max(p.tailLength, 0.8) }), neck: p.head, belly: p.plumage, flesh: "#6b5a50", lobe: "#6b5a50", comb: "none", combSize: 0, combPoints: 3, wattles: 0, lobes: 0, faceFeathers: 0.8, bareNeck: 0, cape: 0, sickles: 0, tailUpright: 0.12, footFeathers: 0 } as const;
    return buildFowl(settings, context, {
      species: stance(DUCK, p.upright, p.long),
      coat: { paint, sleek: 1, waves: p.waves, ...(p.down && { tips: [[0.5, 16.5, 1.25]] }), ...(p.ring && { band: { tint: own("#e9e6dd"), inside: ringAt } }) },
      wings: { small: own(p.back), large: own(p.wing), flight: own(p.wing), ...(!p.down && { bar: own(p.patch), barFrom: 0.66 }) },
      nail: p.nail,
      floats: p.sit > 0.5,
      more: ({ skins, bird, bones, tile }) => {
        if (!p.down) addCurls(skins.feathers, bird, { size: p.curls, tint: own(p.rump), hold: bones.body(0), detail, tile }, context.rng.fork("curls"));
        const { back, front } = bird.species.head.comb;
        if (p.crest > 0.03 && !p.down) addCrest(skins.feathers, bird, { at: [back[0] * 0.75 + front[0] * 0.25, back[1] + 0.02], size: p.crest * 0.8, tint: own(p.head), hold: bones.body(14), detail, tile }, context.rng.fork("crest"));
      },
      moves: (bird, bones) => ({
        ...(p.sit < 0.5 && { Walk: stride({ seconds: 0.95, long: 0.75, stands: 0.62, lift: 0.12, holds: 0.5, sway: 0.045 })(bones) }),
        ...(p.sit >= 0.5 && { Swim: swim({ seconds: 4 })(bones) }),
        ...(p.crest < 0.6 && reachesGround(bird, bones, reach) && { Dabble: peck({ seconds: 3.4, ...reach, pecks: 5 })(bones) }),
        "Look around": lookAround({ seconds: 5 })(bones),
        Flap: flap({ seconds: 2.4, beats: 5, up: 0.75, down: 0.45 })(bones),
      }),
    });
  },
});
