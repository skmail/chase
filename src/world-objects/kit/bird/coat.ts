import { type Dye, mix, type Place, smooth, vec } from "../animal/skin.ts";
import type { Tint } from "../shape.ts";
import type { Growth } from "./feathers.ts";
import type { OnWing } from "./under.ts";
import type { Bird } from "./species.ts";

export interface CoatLook {
  /** The colour at a place, for a bird with fields of colour. Without it a coat has a neck, a belly and a body. */
  paint?: (key: number, angle: number) => Tint;
  /** 0 is the loose neck of a hen, 1 the short dense feathers of a water bird. */
  sleek?: number;
  /** How strong the fine waves on the feathers of a water bird are. With them the coat is smoother too. 0 is a hen. */
  waves: number;
  /** Between which sections loose feathers lie on the skin, so the outline is not smooth. `apart` is 1 when they nearly touch, and 0.45 for a full cover.
   * With `beside` they stand only so far from the line of the belly, in radians: there they break the outline. */
  tips?: readonly (readonly [from: number, to: number, apart: number, beside?: number])[];
  /** For a bird that flies: feathers of breast and shoulder lie over the front edge of its folded wing. */
  shoulders?: boolean;
  /** The thighs have all their feathers, like the trousers of a bird of prey. */
  trousers?: boolean;
  /** A ring with a clean edge around the neck: its colour, and how far inside it a place is, in sections of the neck. */
  band?: { tint: Tint; inside: (key: number, angle: number) => number };
  /** No down grows over the eyes: how far around them, in parts of their size. */
  clear?: number;
  featherSize: number;
  fluff: number;
  crest: number;
  bareNeck: number;
  faceFeathers: number;
  /** Long narrow feathers of a rooster, 0 for none: a cape from the neck over the shoulders, and one from the back over the wings. */
  cape: number;
  /** 0 is a grown hen, 1 a chick in its down. */
  down: number;
  /** Against the colour of the body. */
  neck: Tint;
  belly: Tint;
  flesh: Tint;
  face: Tint;
}
/** Skin without blood, against the pale surface of the flesh. */
const PALE: Tint = [0.62, 0.3, 0.2];
const over = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** The colour of the feathers at a place: the hackle ends in long points, so its border is ragged. */
export function shadeAt({ neck, belly, cape, paint }: CoatLook, key: number, angle: number): Tint {
  if (paint) return paint(key, angle);
  const under = 0.5 + 0.5 * Math.cos(angle);
  const hackle = smooth(8.4, 10.6, key + 0.5 * Math.sin(angle * 9) * 0.5 - under * (1.4 + cape * 1.7) + cape * 1.1);
  const saddle = cape * smooth(4.9, 3.9, key + 0.3 * Math.sin(angle * 11)) * smooth(0.62, 0.4, under);
  return over(over([1, 1, 1], belly, smooth(0.45 - 0.1 * cape, 0.95 - 0.3 * cape, under) * smooth(9 + 3 * cape, 6 + 3 * cape, key)), neck, Math.max(hackle, saddle));
}

/** Where the skin is bare: the face, and on some hens the neck. The mask is in metres from the border. */
export function dyeOf(bird: Bird, look: CoatLook): (place: Place) => Dye {
  const { face } = bird.species.head;
  const { scale, build } = bird;
  const { band } = look;
  const middle = bird.onHead(...face.at);
  const [ahead, up] = [bird.onHead(face.at[0] + 0.1, face.at[1]).sub(middle).normalize(), bird.onHead(face.at[0], face.at[1] + 0.1).sub(middle).normalize()];
  const size = scale * build.headSize * (1 - look.faceFeathers * 0.75);
  return ({ limb, key, level, at }) => {
    const angle = Math.acos(Math.min(Math.max(-level, -1), 1));
    if (band && limb < 0) return { own: shadeAt(look, key, angle), mark: band.tint, mask: band.inside(key, angle) * 0.07 * scale };
    let mask = -1;
    if (limb < 0 && key > 11 && !bird.species.head.feathered) {
      const p = vec(at.x, at.y, at.z).sub(middle);
      const far = Math.hypot(p.dot(ahead) / face.reach[0], p.dot(up) / face.reach[1]) / size;
      // Small feathers grow into it, so its border is ragged.
      mask = (1 - far + 0.09 * Math.sin(at.x * (62 / scale)) * Math.sin(at.y * (55 / scale) + 1)) * face.reach[1] * size;
      // At the bill the skin is always bare.
      if (look.down < 0.5) mask = Math.max(mask, (key - 16.35 + look.faceFeathers * 0.3) * 0.045 * scale);
    }
    if (limb < 0 && look.bareNeck > 0.02 && key > 8) mask = Math.max(mask, Math.min(key - mix(12.4, 9.1, look.bareNeck) + 0.16 * Math.sin(angle * 13) + 0.1 * Math.sin(angle * 29), 13.5 - key) * 0.05 * scale);
    // Between the small feathers of a face one looks into their shade.
    const deep = bird.species.head.ridge && limb < 0 ? 1 - 0.42 * smooth(11, 12.5, key) : 1;
    const [r, g, b] = limb < 0 ? shadeAt(look, key, angle) : look.belly;
    return { own: [r * deep, g * deep, b * deep], mark: key > 9 && look.bareNeck < 0.02 ? over(PALE, look.face, 0.45 + 0.55 * smooth(0, 0.026 * scale, mask)) : look.flesh, mask };
  };
}

/** Where bristles grow on the face. */
export function faceOf(bird: Bird, look: CoatLook) {
  const dye = dyeOf(bird, look);
  const depth = (key: number, angle: number) => dye({ limb: -1, key, level: -Math.cos(angle), along: 0, at: bird.spine.at(key, angle) }).mask;
  return { from: 12.6, to: 16.6, depth, reach: 0.05 * bird.scale, length: 0.03 * bird.scale * bird.build.headSize, count: 150, tint: look.neck };
}

/** Lengths of the feathers of a bird of prey from the neck to the bill, section by section. */
const ON_FACE = [0.115, 0.1, 0.084, 0.069, 0.054, 0.039, 0.027, 0.018] as const;
const onFace = (key: number) => {
  const at = Math.min(Math.max(key - 10, 0), ON_FACE.length - 1);
  const i = Math.min(Math.floor(at), ON_FACE.length - 2);
  return mix(ON_FACE[i]!, ON_FACE[i + 1]!, at - i);
};

/** Tiny at the bill, and each a little longer than the one before it, down to the neck. */
function onHunter(key: number, [length, width]: readonly [number, number], headSize: number): [number, number] {
  const near = smooth(10.2, 11.6, key);
  const long = mix(length, onFace(key) * headSize, near);
  return [long, mix(width, long * mix(0.35, 0.46, smooth(12, 16.5, key)), near)];
}

/** Size and form of the feathers: tiny on the head, long and narrow on the neck, round on the breast, large on the back, loose under the tail. */
/** How far feathers of the body still grow under each edge of the folded wing: those of the breast and the shoulder lie over it. */
const HIDES = { front: 0.075, top: 0.05, back: 0.1, low: 0.03 } as const;
export function growthOf(bird: Bird, look: CoatLook, wingAt: (x: number, y: number) => OnWing): (key: number, angle: number) => Growth {
  const { scale, build } = bird;
  const { featherSize: size, fluff, down } = look;
  const dye = dyeOf(bird, look);
  const { eye, ridge } = bird.species.head;
  const isHunter = ridge !== undefined && down < 0.5;
  const pupils = [1, -1].map((side) => bird.onHead(...eye.at, side * bird.spine.section(eye.key).half / (scale * build.headSize)));
  const onEye = (at: Place["at"]) => look.clear !== undefined && pupils.some((p) => p.distanceTo(vec(at.x, at.y, at.z)) < look.clear! * eye.size * build.headSize * scale);
  // A feather in front of the eye ends before it, and one behind it grows from under the lid.
  const ahead = bird.onHead(eye.at[0] + 0.1, eye.at[1]).sub(bird.onHead(...eye.at)).normalize();
  const beforeEye = (at: Place["at"], long: number) => Math.min(...pupils.map((pupil) => {
    const way = vec(at.x, at.y, at.z).sub(pupil);
    const far = way.length();
    const [ball, toBill] = [eye.size * build.headSize * scale * (look.clear ?? 1), way.dot(ahead) / Math.max(far, 1e-6)];
    // Behind the pupil they grow from under the lid.
    if (toBill < -0.25) return far > ball * 0.6 ? 1 : 0;
    const room = far - ball * 1.8;
    return room < 0 ? 0 : room / Math.max(toBill, toBill > 0.05 ? 0.6 : 1e-6) / long;
  }));
  const front = isHunter ? 17 : 16.4;
  /** The part of its length that a feather has at the eyes: 0 is none. */
  const atEye = (key: number, at: Place["at"]): number => {
    if (key <= 13) return 1;
    if (!isHunter) return onEye(at) ? 0 : 1;
    const room = beforeEye(at, onFace(key) * build.headSize * scale);
    return room > 0.4 ? Math.min(room, 1) : 0;
  };
  return (key, angle) => {
    const under = 0.5 + 0.5 * Math.cos(angle);
    const onHead = smooth(11.6, 14, key);
    const onNeck = smooth(8, 10, key) * (1 - onHead);
    const loose = smooth(5.4, 2.6, key) * smooth(0.3, 0.75, under);
    let length = mix(mix(mix(0.118, 0.1, under), mix(0.135, 0.075, look.sleek ?? 0), onNeck), 0.03 * build.headSize, onHead);
    let width = mix(mix(0.072, mix(0.034, 0.046, look.sleek ?? 0), onNeck), 0.019 * build.headSize, onHead);
    length = mix(length, 0.17, loose) * (1 + fluff * 0.45 * (1 - onHead));
    width = mix(width, 0.085, loose) * (1 + fluff * 0.12);
    // Long points that hang over each other: on the neck down to the shoulders, on the back down to the wings.
    const saddle = smooth(5.2, 3.6, key) * smooth(-1, 0.4, key) * smooth(0.6, 0.35, under);
    const point = look.cape * Math.max(smooth(7.4, 8.8, key) * (1 - onHead), saddle);
    length = mix(length, mix(0.21, 0.32, saddle), point);
    width = mix(width, mix(0.034, 0.031, saddle), point);
    const grown = mix(size, 1, onHead * 0.8);
    const place = { limb: -1, key, level: -Math.cos(angle), along: 0, at: bird.spine.at(key, angle) };
    const [x, y] = [place.at.x / scale, (place.at.y - bird.lift) / scale];
    // Under the folded wing nothing shows but the skin, with its own drawing.
    const { depth, edge } = down < 0.5 && key < 10 ? wingAt(x, y) : { depth: -1, edge: "low" as const };
    const covered = depth > HIDES[edge] + look.cape * { front: 0.035, top: 0.11, back: 0.04, low: 0 }[edge];
    const isOver = edge === "front" || edge === "top" ? smooth(-0.05, 0.05, depth) : 0;
    const share = atEye(key, place.at);
    const bare = covered || share === 0 || key > 8 && dye(place).mask > 0.004 * scale;
    const soft = down > 0.5;
    if (soft) [length, width] = [mix(0.1, 0.075, onHead), mix(0.075, 0.055, onHead)];
    if (isHunter) [length, width] = onHunter(key, [length, width], build.headSize);
    return {
      length: bare || key > (soft ? 17 : front) ? 0 : share * length * scale * (soft ? 1 : grown),
      width: width * scale * (soft ? 1 : grown),
      lift: soft ? 0.24 : mix(0.05, 0.16, loose) + fluff * 0.09 + onNeck * 0.02,
      rise: Math.max(isOver * 0.014, isHunter ? 0.0027 * smooth(10.5, 12, key) * smooth(17, 15.5, key) : 0, look.cape * 0.04 * Math.max(saddle * smooth(-0.12, 0, depth), isOver * smooth(5, 7, key))) * scale,
      tint: shadeAt(look, key, angle),
      drift: mix(mix(0.32, 0.05, onNeck), 0.85, saddle * look.cape),
      kind: soft || (loose > 0.75 && fluff > 0.2) ? "down" : "contour",
      ...(isHunter && { plain: key > 8.6 }),
    };
  };
}
