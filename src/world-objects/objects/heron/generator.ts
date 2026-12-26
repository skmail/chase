import * as MATHS from "../../maths/index.ts";
import { mix, type V3 } from "../../kit/animal.ts";
import { against, type Bird, buildFowl, PATTERNS } from "../../kit/bird.ts";
import { type BuildContext, choice, color, defineGenerator, num, type Values } from "../../kit/contract.ts";
import { addCore } from "./parts/core.ts";
import { onBill, type Wader, waderOf } from "./parts/form.ts";
import { COATS, type Field, FIELDS } from "./parts/kinds.ts";
import { addWaderLeg } from "./parts/legs.ts";
import { type Flight, fly, glide, idle, lookAround, stalk, strike, takeOff } from "./parts/moves.ts";
import { orderFeathers } from "./parts/order.ts";
import { coverts, paintOf } from "./parts/paint.ts";
import { addPlumes } from "./parts/plumes.ts";
import { type Actor, lifted, restOnOneLeg, STANDS } from "./parts/pose.ts";
import { addBones, bakeRest, dyeHand, dyeTip, hangNeck, mendShoulders, type WaderBones } from "./parts/rig.ts";

/** All feathers are dyed from this grey, so black and white ones lie on the same drawing. */
const GROUND = "#a9a7a3";
/** The same for claws and bare skin. */
const LIGHT = "#d8d2c8";
/** The trunk of 1 unit is this long, from the root of the tail to the breast. */
const TRUNK = 0.84;
type Rgb = readonly [number, number, number];
const { egret, heron, stork, crane, flamingo, night, spoonbill, ibis, marabou } = COATS;

const params = {
  size: num("Length of the trunk", 0.4, 0.22, 0.58, 0.005),
  round: num("Slim to round", 1, 0.8, 1.3, 0.01),
  fluff: num("Fluff", 0.05, 0, 1, 0.01),
  slope: num("Trunk: level to upright", 0.62, 0.1, 0.95, 0.01),

  neckLength: num("Neck length", 1.05, 0.5, 1.7, 0.01),
  neckThickness: num("Neck thickness", 1, 0.75, 1.9, 0.01),
  neckBase: num("Neck over the breast: slim to full", 1, 0.75, 1.5, 0.01),
  neckCurve: num("Neck: straight to folded", 0.3, 0, 1, 0.01),
  neckRise: num("Neck: forward to upright", 1.45, 0.75, 1.75, 0.01),
  flightNeck: num("Neck in flight: folded to stretched", 0, 0, 1, 0.01),

  headSize: num("Head size", 1, 0.75, 1.5, 0.01),
  headTurn: num("Head turn", 0, -1, 1, 0.01),
  nod: num("Head: down to up", -0.08, -0.9, 0.35, 0.01),
  crownHeight: num("Crown: flat to high", 1, 0.8, 1.3, 0.01),
  eyeSize: num("Eye size", 1, 0.85, 1.5, 0.01),
  bareSkin: num("Bare skin: bill to head and neck", 0, 0, 1, 0.01),

  billLength: num("Bill length", 1, 0.45, 2.3, 0.01),
  billDepth: num("Bill: slim to heavy", 1, 0.6, 2.4, 0.01),
  billWidth: num("Bill: narrow to broad", 1, 0.7, 1.8, 0.01),
  billBend: num("Bill bends down", 0, 0, 1, 0.01),
  billKnee: num("Bend: all along to one place", 0, 0, 1, 0.01),
  billSpoon: num("Spoon at its end", 0, 0, 1, 0.01),
  billHook: num("Hook at its end", 0, 0, 1, 0.01),
  billTip: num("Colour of its end: how far", 0.1, 0, 0.8, 0.01),

  shoulders: num("Feathers over the shoulders: short to long", 0.5, 0, 1, 0.01),
  nape: num("Plumes of the nape", 0, 0, 1, 0.01),
  napePairs: num("Pairs of them", 1, 1, 5, 1),
  crest: num("Crest", 0, 0, 1, 0.01),
  breastPlumes: num("Plumes of the breast", 0, 0, 1, 0.01),
  backPlumes: num("Plumes of the back", 0, 0, 1, 0.01),
  bustle: num("Loose feathers over the tail", 0, 0, 1, 0.01),

  featherSize: num("Feather size", 0.95, 0.8, 1.25, 0.01),
  pattern: choice("Pattern", "plain", PATTERNS),
  patternStrength: num("Strength of the pattern", 0.3, 0.1, 1, 0.01),
  waves: num("Coat: rough to silky", 0.5, 0.1, 1, 0.05),
  collar: num("Colour of the neck: how far down", 0.8, 0, 1, 0.01),
  edge: num("Its end: soft to sharp", 0.3, 0, 1, 0.01),
  streaks: num("Dashes down the neck", 0, 0, 1, 0.01),
  eyeStripe: num("Stripe over the eye", 0, 0, 1, 0.01),
  darkWing: num("Flight colour: how far over the wing", 0.2, 0, 1, 0.01),
  wristPatch: num("Patch at the bend of the wing", 0, 0, 1, 0.01),

  wingOpen: num("Wings: folded to open", 0, 0, 1, 0.01),
  wingRaise: num("Open wings: low to high", 0.4, -0.3, 1, 0.01),
  wingLength: num("Wing length", 1, 0.8, 1.15, 0.01),
  wingWidth: num("Wing width", 1, 0.75, 1.2, 0.01),
  fingers: num("Wing end: pointed to fingers", 0.55, 0, 1, 0.01),

  tailLength: num("Tail length", 1, 0.7, 1.4, 0.01),
  tailRaise: num("Tail: low to high", 0, -0.15, 0.6, 0.01),
  tailSpread: num("Tail spread", 0.1, 0, 1, 0.01),

  legLength: num("Leg length", 1, 0.6, 2.1, 0.01),
  legThickness: num("Leg thickness", 1, 0.75, 1.6, 0.01),
  legBend: num("Legs: straight to bent", 0.15, 0, 1, 0.01),
  legsApart: num("Legs: close to apart", 1, 0.8, 1.3, 0.01),
  legLift: num("One leg up", 0, 0, 1, 0.01),
  thighs: num("Feathers down the leg", 0.58, 0.35, 0.95, 0.01),
  toes: num("Length of the toes", 1, 0.5, 1.3, 0.01),
  hindToe: num("Toe behind", 1, 0.3, 1.2, 0.01),
  webs: num("Skin between the toes", 0, 0, 1, 0.01),

  body: color("Back", egret.body),
  coverts: color("Wings", egret.coverts),
  wrist: color("Bend of the wing", egret.wrist),
  flight: color("Flight feathers", egret.flight),
  under: color("Under the wing", egret.under),
  tail: color("Tail", egret.tail),
  breast: color("Breast", egret.breast),
  belly: color("Belly and thighs", egret.belly),
  neck: color("Back of the neck", egret.neck),
  foreneck: color("Front of the neck", egret.foreneck),
  crown: color("Crown", egret.crown),
  cheek: color("Cheek", egret.cheek),
  streak: color("Dashes, stripe and nape", egret.streak),
  plume: color("Plumes", egret.plume),
  mark: color("Pattern", egret.mark),
  eye: color("Eyes", egret.eye),
  face: color("Bare skin", egret.face),
  bill: color("Bill", egret.bill),
  tip: color("End of the bill", egret.tip),
  leg: color("Legs", egret.leg),
  joint: color("Joint of the leg", egret.joint),
  claw: color("Claws", egret.claw),
};

const mixed = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
type Settings = Values<typeof params>;

/** The end of the bill in its own colour. Each corner of the horn takes the nearest place on the line between both halves. */
function dyeBill(group: MATHS.Group, wader: Wader, bird: Bird, { billTip, tip, bill }: Settings): void {
  const line = Array.from({ length: 41 }, (_, i) => bird.onHead(...onBill(wader, i / 40)));
  const at = (p: V3) => line.reduce((best, place, i) => (place.distanceToSquared(p) < line[best]!.distanceToSquared(p) ? i : best), 0) / 40;
  dyeTip(group, "smooth", at, against(tip, bill), 1 - billTip);
}

/** With few triangles a theme brings one thing, its strongest: a collar, a strap or a rope. */
function dressed({ style, theme }: BuildContext): BuildContext["theme"] {
  if (style.detail > 0.5) return theme;
  const { decay, machinery, ornament } = theme;
  const most = Math.max(decay, machinery, ornament);
  const one = (amount: number) => (amount === most ? amount : 0);
  return { ...theme, machinery: one(machinery), ornament: machinery === most ? 0 : one(ornament), decay: one(decay) };
}

function buildWader(p: Settings, context: BuildContext): MATHS.Group {
  const own = Object.fromEntries(FIELDS.map((name) => [name, against(p[name], GROUND)])) as Record<Field, Rgb>;
  const { exaggeration, detail } = context.style;
  const wader = waderOf({ ...p, crown: p.crownHeight, coarse: detail < 0.5 });
  const { species, legs } = wader;
  const flight: Flight = { beat: 0.56 };
  const thick = p.legThickness * (1 + exaggeration * 0.35);
  const long = mixed(own.coverts, own.flight, p.darkWing);
  const settings = {
    // A large bird has more feathers, not only larger ones.
    ...p, featherSize: p.featherSize * Math.min(Math.sqrt(0.42 / p.size), 1), height: p.size / TRUNK, plumage: GROUND, neck: p.cheek, flesh: p.face, lobe: p.face, sit: 0, neckLength: 1, neckThickness: 1, neckRaise: 0.6, billLength: 1, legLength: legs.length, crest: 0,
    comb: "none", combSize: 0, combPoints: 3, wattles: 0, lobes: 0, faceFeathers: 0, bareNeck: 0, cape: 0, sickles: 0, tailUpright: 0.1, footFeathers: 0, down: false, shoulders: false,
  } as const;
  const paint = paintOf({ ...own, streaks: p.streaks, bare: p.bareSkin, eyeStripe: p.eyeStripe, collar: p.collar, edge: p.edge });
  let [actor, bones]: [Actor | null, WaderBones | null] = [null, null];
  const core: [number, number, number] = [0, 0, 0];
  let moved: ReadonlyMap<number, MATHS.Matrix4> = new Map();
  const group = buildFowl(settings, { ...context, theme: dressed(context) }, {
    species,
    coat: { paint, sleek: 1, waves: p.waves, clear: 1.25, trousers: true, tips: [[0.2, 1.5, 0.8], ...(p.fluff > 0.3 ? [[7.4, 10.5, 0.4 + p.fluff * 0.3] as const] : [])] },
    wings: { small: own.coverts, large: long, flight: own.flight, under: own.under, marks: coverts({ wrist: own.wrist, long, small: own.coverts, back: own.body, patch: p.wristPatch, shoulders: p.shoulders }) },
    cere: p.bill,
    claw: p.claw,
    chest: 8.7,
    floats: true,
    more: ({ skins, bird, bones: list, tile }) => {
      bones = addBones(list, bird, wader);
      const { legs: holds, plumes } = bones;
      for (const [s, { side }] of bird.legs.entries()) {
        const [knee, hock, ankle] = (["shin", "shank", "foot"] as const).map((name) => new MATHS.Vector3(...list.list[holds[s]![name]]!.at)) as [V3, V3, V3];
        const leg = { points: [knee.clone().lerp(hock, legs.feathers - 0.14), hock, ankle], hem: 0.14 * knee.distanceTo(hock), side, holds: holds[s]!, radius: bird.species.legs.thick[1] * thick * bird.scale } as const;
        addWaderLeg({ scales: skins.scales, claws: skins.smooth, webs: skins.flesh }, bird, leg, { thick, tint: [1, 1, 1], joint: against(p.joint, p.leg), claw: against(p.claw, LIGHT), webs: p.webs, web: against(p.leg, LIGHT), hind: p.hindToe, detail }, context.rng.fork(`foot ${s}`));
      }
      core[0] = skins.feathers.triangles;
      if (tile > 0) addCore(skins.feathers, bird, list, { neck: mixed(own.neck, own.foreneck, 0.5), thick: p.neckThickness, tile });
      core[1] = skins.feathers.triangles;
      addPlumes(skins.feathers, bird, { bones: list, plumes: [[plumes, 1]] }, { ...p, breast: p.breastPlumes, back: p.backPlumes, paint, tints: { nape: own.streak, shoulders: own.body, wing: own.coverts, breast: own.plume, back: own.plume, bustle: own.plume, crest: own.plume }, detail, tile }, context.rng.fork("plumes"));
      core[2] = skins.feathers.triangles;
    },
    moves: (bird, list) => {
      const up = lifted(wader, bird.scale, p.legLift, { thick: p.legThickness, webs: p.webs });
      actor = { bird, bones: list, wader, own: bones!, resting: [STANDS, up], baked: new Map() };
      moved = restOnOneLeg(actor);
      const all = { Idle: idle, "Look around": lookAround, Walk: stalk, Strike: strike, "Take off": takeOff(flight), Fly: fly(flight), Glide: glide };
      return Object.fromEntries(Object.entries(all).map(([name, move]) => [name, () => move(actor!)]));
    },
  });
  const { bird } = actor!;
  hangNeck(group, bird, bones!);
  mendShoulders(group, actor!.bones);
  dyeHand(group, actor!.bones, own.under, mixed(own.under, own.flight, p.darkWing));
  bakeRest(group, moved);
  orderFeathers(group, actor!.bones, bird.scale, core);
  if (p.billTip > 0.02) dyeBill(group, wader, bird, p);
  return group;
}

/** Everything that the kit does not know of a wader: joints of the neck, bare legs, toes and plumes. */
export default defineGenerator({
  params,
  presets: {
    whiteEgret: { ...egret, size: 0.36, slope: 0.66, neckLength: 1.36, neckThickness: 0.92, neckCurve: 0.52, neckRise: 1.42, billLength: 1.12, billDepth: 0.92, backPlumes: 0.75, breastPlumes: 0.3, legLength: 1.22, thighs: 0.52, wingWidth: 1.02, fingers: 0.4, toes: 1.1, headSize: 0.96 },
    greyHeron: { ...heron, size: 0.4, slope: 0.7, neckLength: 1.1, neckCurve: 0.3, neckRise: 1.5, nape: 0.75, breastPlumes: 0.7, shoulders: 0.8, streaks: 0.9, eyeStripe: 1, wristPatch: 0.8, headTurn: 0.12 },
    whiteStork: { ...stork, size: 0.45, slope: 0.78, neckLength: 0.9, neckThickness: 1.08, neckBase: 1.2, neckCurve: 0.2, neckRise: 1.3, flightNeck: 1, nod: -0.5, billLength: 1.3, billDepth: 1.18, billTip: 0, breastPlumes: 0.28, shoulders: 0.7, legLength: 1.12, legThickness: 1.12, thighs: 0.48, toes: 0.72, hindToe: 0.6, fingers: 1, webs: 0.12, darkWing: 1, legsApart: 1.1 },
    greyCrane: { ...crane, size: 0.5, slope: 0.34, neckLength: 1.02, neckThickness: 1.05, neckBase: 1.2, neckCurve: 0.16, neckRise: 1.32, flightNeck: 1, headSize: 0.86, billLength: 0.74, billDepth: 0.95, bustle: 0.95, legLength: 1.2, legThickness: 1.1, legBend: 0.25, thighs: 0.5, toes: 0.72, hindToe: 0.35, fingers: 1, collar: 0.55, eyeStripe: 0.2, tailRaise: 0.05, nod: 0 },
    flamingo: { ...flamingo, size: 0.38, round: 1.06, slope: 0.34, neckLength: 1.62, neckThickness: 0.82, neckBase: 0.82, neckCurve: 0.34, neckRise: 1.6, flightNeck: 1, nod: -0.7, headSize: 0.98, billLength: 1.02, billDepth: 1.85, billWidth: 1.35, billBend: 0.85, billKnee: 1, billTip: 0.42, legLength: 2, legThickness: 1.05, legBend: 0.06, thighs: 0.35, toes: 0.62, hindToe: 0.3, webs: 1, fingers: 0.1, wingWidth: 0.82, legLift: 1, bustle: 0.12, shoulders: 0.62 },
    nightHeron: { ...night, size: 0.27, round: 1.14, slope: 0.72, neckLength: 0.66, neckThickness: 1.45, neckBase: 0.95, neckCurve: 0.32, neckRise: 1.16, headSize: 1.3, eyeSize: 1.3, crownHeight: 1.05, billLength: 0.82, billDepth: 1.32, billTip: 0, nape: 0.9, legLength: 0.72, legBend: 0.35, thighs: 0.8, wingWidth: 1.05, fingers: 0.35, tailLength: 0.85, collar: 0.66, edge: 0.6, shoulders: 0.72 },
    spoonbill: { ...spoonbill, size: 0.33, slope: 0.42, neckLength: 1, neckThickness: 1.05, neckCurve: 0.4, neckRise: 1.05, flightNeck: 0.9, nod: -0.62, billLength: 2.05, billDepth: 0.95, billWidth: 1.15, billSpoon: 0.95, billTip: 0.16, crest: 0, nape: 0.5, napePairs: 5, legLength: 1.15, thighs: 0.55, toes: 0.8, webs: 0.25, fingers: 0.35 },
    ibis: { ...ibis, size: 0.31, slope: 0.3, neckLength: 0.86, neckThickness: 1.05, neckCurve: 0.24, neckRise: 1.12, flightNeck: 1, nod: -0.3, billLength: 1.8, billDepth: 1.1, billBend: 0.72, billTip: 0, bareSkin: 0, collar: 0.72, edge: 1, bustle: 0.45, legLength: 0.92, legThickness: 1.2, legBend: 0.3, thighs: 0.6, toes: 0.8, fingers: 0.3, wingWidth: 0.95 },
    marabou: { ...marabou, size: 0.56, round: 1.08, slope: 0.88, neckLength: 0.72, neckThickness: 1.22, neckBase: 1.3, neckCurve: 0.62, neckRise: 1.15, nod: -0.62, headSize: 1.06, billLength: 1.9, billDepth: 2.1, billWidth: 1.5, billTip: 0, bareSkin: 1, breastPlumes: 0, legLength: 1.3, legThickness: 1.15, thighs: 0.5, toes: 0.72, hindToe: 0.6, fingers: 1, wingWidth: 1.12, collar: 0.45, legsApart: 1.1 },
    landing: { ...heron, size: 0.4, slope: 0.82, neckLength: 1.1, neckCurve: 0.42, neckRise: 1.3, wingOpen: 1, wingRaise: 0.75, tailSpread: 0.8, legBend: 0.55, nape: 0.5, breastPlumes: 0.4, streaks: 0.9, eyeStripe: 1, wristPatch: 0.8 },
  },
  groups: {
    Size: ["size", "round", "fluff", "slope"],
    Body: ["neckLength", "neckThickness", "neckBase", "neckCurve", "neckRise", "flightNeck"],
    Head: ["headSize", "headTurn", "nod", "crownHeight", "eyeSize", "bareSkin"],
    Mouth: ["billLength", "billDepth", "billWidth", "billBend", "billKnee", "billSpoon", "billHook", "billTip"],
    Ornament: ["shoulders", "nape", "napePairs", "crest", "breastPlumes", "backPlumes", "bustle"],
    Pattern: ["featherSize", "pattern", "patternStrength", "waves", "collar", "edge", "streaks", "eyeStripe"],
    Wings: ["wingOpen", "wingRaise", "wingLength", "wingWidth", "fingers", "darkWing", "wristPatch"],
    Tail: ["tailLength", "tailRaise", "tailSpread"],
    Legs: ["legLength", "legThickness", "legBend", "legsApart", "legLift", "thighs", "toes", "hindToe", "webs"],
  },
  // The colours of one real kind, never a mix of two.
  vary: (rng) => ({ ...COATS[rng.pick(Object.keys(COATS) as (keyof typeof COATS)[])], wingOpen: 0, legLift: rng.chance(0.25) ? 1 : 0, headTurn: rng.range(-0.4, 0.4) }),
  build: buildWader,
});
