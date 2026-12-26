import { addThemeParts, type Animal, bonesOf, clamp, growClay, makeLegs, mix, onClay, shapeAnimal, smooth, spineSlices, standUp, type V3 } from "../../kit/animal.ts";
import { Clay } from "../../kit/clay.ts";
import { defineGenerator } from "../../kit/contract.ts";
import { addBigEars, addBigMuzzle, addBigSkull, addEarHair, addEyeball, addLids, addLocks, addManeMass, addTail, addWildLeg, against, bigEarAt, bigEarLook, bigEarPaint, type BigFace, bigEyes, bigFine, bigMask, blend, eyeRims, faceBones, fineOf, hairWay, HeadFrame, maned, type ManeLook, nearestOn, nearLine, onSkin, tailOf, wayOf } from "../../kit/creature.ts";
import { Skin } from "../../kit/shape.ts";
import { lionBody } from "./parts/body.ts";
import { lionCoat, scarsOf } from "./parts/coat.ts";
import { CONTROLS, GROUPS } from "./parts/controls.ts";
import { addFaceHair, addFringe, addManeBone, addTuft, addWhiskers } from "./parts/hair.ts";
import { LOOKS, varyLion } from "./parts/looks.ts";
import { hasThings, materialsOf } from "./parts/materials.ts";

type Painter = ReturnType<typeof lionCoat>;
/** The leather that the themes put on an animal. */
/** The faces that the skin may have in a style, so locks and head have room beside it. */
const skinFaces = (detail: number) => (detail < 0.25 ? 2300 : detail < 0.35 ? 5500 : detail < 0.5 ? 16000 : detail < 0.8 ? 40000 : 56000);
/** One unit of the traced head in metres: the pupils of a big cat are 32 of them apart. */
const unitOf = ({ lines }: BigFace, frame: HeadFrame) => ((lines.top[4]! - lines.bottom[4]!) / 80) * frame.cm;

/** A bite out of the rim of the left ear. */
function nickEar(clay: Clay, ear: ReturnType<typeof bigEarAt>, at: (t: number, a: number, over: number) => V3, amount: number, cm: number): void {
  if (amount < 0.05) return;
  const rim = at(1.35, 0.55, 0);
  if (ear(at(0.8, 0.3, 0)).on > 0) clay.ball(rim, [2.6 * amount * cm, 2.6 * amount * cm, 5 * cm], { cut: true, melt: 0.25 * cm });
}
/** The black back of the ears, as strong as wished. */
const softEars = (black: Painter, coat: Painter, ear: ReturnType<typeof bigEarAt>, amount: number): Painter => (spot) => {
  const full = black(spot);
  return spot.part !== 0 || spot.limb >= 0 || ear(spot.at).on === 0 ? full : { ...full, tint: blend(coat(spot).tint, full.tint, amount) };
};
const eyesMiddle = (eyes: readonly { middle: V3 }[]) => eyes[0]!.middle.clone().add(eyes[1]!.middle).multiplyScalar(0.5);
/** The skin of the whole animal, about, in square metres. */
const areaOf = ({ scale, build }: Animal) => scale ** 2 * build.bodyLength * (2.1 + 0.4 * build.belly + 0.5 * build.legThickness * build.legLength);

function maneLook(p: Record<"maneCrown" | "maneCheeks" | "maneNeck" | "maneBreast" | "shoulders" | "maneMany" | "maneCurl" | "maneWild" | "maneFall" | "wind" | "maneDark", number> & Record<"maneFront" | "maneBack", string>): ManeLook {
  const front = against(p.maneFront);
  return { front, back: blend(front, against(p.maneBack), smooth(0, 0.35, p.maneDark)), darkFrom: mix(0.6, 0.05, p.maneDark), crown: p.maneCrown, cheeks: p.maneCheeks, neck: p.maneNeck, breast: p.maneBreast, shoulders: p.shoulders * 1.3, many: p.maneMany, curl: p.maneCurl, wild: p.maneWild, fall: p.maneFall, wind: p.wind };
}

export default defineGenerator({
  params: CONTROLS,
  presets: LOOKS,
  groups: GROUPS,
  vary: varyLion,
  build(p, { rng, style, theme, surface, plays }) {
    const { exaggeration, strands } = style;
    const detail = Math.min(style.detail, 1);
    const hasLids = detail > 0.5;
    const { species, lines, traits, build, tail: tailThick } = lionBody(p);
    const lion = shapeAnimal(species, { ...build, headSize: build.headSize * (1 + exaggeration * 0.12), legThickness: build.legThickness * mix(1.35, 1, smooth(0.3, 0.8, detail)) });
    const { scale, spine, drop, keys: { poll } } = lion;
    const legs = makeLegs(lion, exaggeration);
    const middle = tailOf(lion, { length: p.tailLength, raise: p.tailRaise, curl: p.tailCurl, swing: 0.25, thick: tailThick });
    const bones = bonesOf(lion, legs, middle);
    const frame = new HeadFrame(lion, { cm: 1 / 75, at: [-lines.back, lines.rise] });
    const { cm } = frame;
    const face: BigFace = { lines, traits, eyeSize: p.eyeSize * (1 + exaggeration * 0.35), eyeOpen: p.eyeOpen, eyeAside: p.eyeAside, ruff: p.ruff, mouth: { chin: p.chin, line: p.lipLine, spots: Math.max(p.whiskerSpots, 0.01) } };
    const unit = unitOf(face, frame);

    const mane = p.mane < 0.05 ? 0 : p.mane;
    const hang: ManeLook = { ...maneLook(p), flow: addManeBone(bones, frame.at(-lines.back * 0.7, lines.rise * 0.5), 0.6) };
    const clay = new Clay(true).run(spineSlices(spine, 0, poll));
    if (mane > 0) addManeMass(clay, lion, frame, face, mane);
    addBigSkull(clay, frame, face);
    const eyes = bigEyes(clay, frame, face);
    const earLook = bigEarLook({ traits }, { earLength: p.earSize, earWidth: p.earWide, earAside: p.earAside, earHang: 0, earWave: 0 }, 1 + exaggeration * 0.2)!;
    const ears = addBigEars(clay, frame, face, earLook);
    const ear = bigEarAt(frame, face, earLook);
    nickEar(clay, ear, ears[1].at, p.nick, unit / 0.37);
    if (hasLids) addLids(clay, eyes, cm, 0.2 * cm);
    const muzzle = addBigMuzzle(clay, frame, face);
    const bare = new Clay().run(spineSlices(spine, 0, poll));
    const most = skinFaces(detail);
    const size = Math.max((0.018 * scale) / Math.max(detail, 0.315), Math.sqrt((4.4 * areaOf(lion)) / most));
    for (const leg of legs) for (const own of [clay, bare]) addWildLeg(own, leg, lion, detail, size * 0.66);
    const tail = addTail(clay, lion, middle, (t) => Math.max(tailThick(t), (0.66 * size) / scale) / (0.056 - 0.014 * t));
    const tailAt = nearestOn(Array.from({ length: 25 }, (_, i) => middle(i / 24)));

    const scars = scarsOf(p.scars, p.scarLong, { frame, scale, hit: (at, out) => clay.hit(at.clone().addScaledVector(out, 0.5 * scale), out.clone().negate(), 0.6 * scale) }, rng.fork("scars"));
    const lips = nearLine([muzzle.edge!, muzzle.furrow!], (0.42 + lines.nose * 0.01) * p.lipLine * cm);
    const coat = lionCoat(p, { frame, muzzle, mask: bigMask(frame, face), rims: eyeRims(eyes, cm), lips, poll, scale, drop, tail, tailAt, scars, hasLeather: hasLids });
    const paint = softEars(bigEarPaint(maned(coat, lion, frame, face, { amount: mane, look: hang }), coat, frame, face, earLook), coat, ear, p.earBack);
    const skins = { coat: new Skin(), hair: new Skin(), eye: new Skin(), whisker: new Skin(), leather: new Skin(), mouth: new Skin(), teeth: new Skin() };
    const wide = clamp((lines.nose + lines.back) / 12, 1.3, 2.8);
    const [ahead, low, high, half] = muzzle.fine!;
    const fine = hasLids ? bigFine(fineOf(frame, eyes, { paws: (drop + 0.08) * scale, coarse: 1.55 * detail ** -1.5, lips: [ahead / wide, low / wide, high / wide, half / wide], open: eyes[0].half / cm / wide, unit: wide }), ear, cm, muzzle) : () => 1;
    const alive = faceBones({ clay, frame, face }, { muzzle, ears, eyes, bones, onEar: (at) => ear(at).on }, hasLids);
    const rim = growClay({
      ...alive.coat,
      skins: [skins.coat, skins.mouth],
      clay,
      size,
      most,
      fine,
      ...(hasLids && { focus: { at: eyesMiddle(eyes), reach: eyes[0].middle.distanceTo(eyes[1].middle) * 0.5 + 4.5 * cm, size: 0.5 * cm, also: muzzle.holes } }),
      paint,
      sharp: (hasLids ? 0.021 : 0.03) * scale,
      hold: (part, at) => (part === tail ? bones.tail(at) : bones.onBody(at)),
      turn: (_, at, normal) => { const way = wayOf(middle, tailAt(at)); return Math.atan2(normal.z, normal.y * way.x - normal.x * way.y); },
      stiff: poll + 0.5,
      soft: true,
      ...hairWay(lion, frame, tailAt, p.tailLength, 2),
    }, lion, legs, bones);

    // An animal has six materials at most, and things of a theme bring their own.
    alive.addInside({ mouth: skins.mouth, teeth: hasThings(theme) ? skins.whisker : skins.teeth }, rim);
    // The drawing of a lock is as large as the longest one, so none is pulled apart.
    const tile = Math.max(Math.round(0.62 * p.height * p.headSize * mix(0.8, 1.15, Math.max(mane, 0.3)) * 20) / 20, 0.15);
    const how = { size: tile, strands, detail };
    addLocks(skins.hair, clay, lion, frame, { face, ear, rng: rng.fork("locks"), amount: mane, onBody: bones.onBody, onHead: alive.onHead, mane: hang, ...how });
    skins.hair.follow = alive.onHead;
    addFaceHair(skins.hair, clay, frame, { unit, cm, beard: p.beard, cheeks: p.cheekHair * smooth(0, 0.4, mane), tint: (at) => paint({ at, normal: frame.side, part: 0, limb: -1, key: poll + 1, level: 0, around: 0, along: 0 }).tint, mane: hang.front, isBare: (at) => ear(at).on > 0.1 || lips(at) > 0.01, ...how }, rng.fork("face hair"));
    addTuft(skins.hair, scale, middle, { hold: bones.tail, much: p.tuft, thick: tailThick(0.95) * scale, tint: against(p.tip), ...how }, rng.fork("tuft"));
    addFringe(skins.hair, clay, { animal: lion, legs, bones }, { belly: p.bellyMane * smooth(0, 0.4, mane), elbows: p.elbows, tint: hang.back, ...how }, rng.fork("fringe"));
    skins.leather.follow = bones.onBody;
    addThemeParts(skins.leather, { ...lion, spine: onClay(spine, bare, 0.1 * scale, 0) }, theme, hasLids ? Math.max(detail, 0.8) : detail, rng.fork("theme"));
    skins.whisker.follow = skins.eye.follow = () => bones.head;
    addWhiskers(skins.whisker, clay, frame, { long: p.whiskers, at: (x, y, z) => frame.at((x / 36) * lines.nose, (y * unit) / cm, (z * unit) / cm), unit, detail }, rng.fork("whiskers"));
    if (hasLids) ears.forEach((own, i) => {
      skins.whisker.follow = alive.ears[i]!;
      addEarHair(skins.whisker, [own], frame, against(p.light), { amount: 0.4, tuft: 0, tips: blend(against(p.light), against(p.dark), 0.4), unit: 2.2, apart: 1.6, detail, strands }, rng.fork(`ears ${i}`));
    });
    // The pupil of a lion is round.
    for (const [i, eye] of eyes.entries()) {
      skins.eye.follow = skins.whisker.follow = () => alive.eyes[i]!;
      addEyeball(skins.eye, skins.whisker, hasLids ? eye : onSkin(eye, clay, cm), { slit: 1, pupil: p.pupil, detail, metres: eyes[0].radius * 2 });
    }

    const materials = materialsOf(surface, { eye: p.eye, metres: eyes[0].radius * 2, tile, strands });
    return standUp((Object.keys(skins) as (keyof typeof skins)[]).map((name) => [skins[name], materials[name]] as const), [], { ...lion, plays }, legs, bones);
  },
});
