/** What one sees in the open mouth of a big cat: a pouch from the lips to the throat, teeth and tongue. Numbers are in the grid of the head. */
import { clamp, mix, smooth, type V3 } from "../animal/skin.ts";
import type { RimPoint } from "../animal/slit.ts";
import type { Hold } from "../rig.ts";
import type { Skin, Tint } from "../shape.ts";
import { type BigMouth, EYE_OF_LINE, type HeadInClay } from "./big-mouth.ts";
import { gridOf } from "./grid.ts";
import { against, blend } from "./paint.ts";

const [LIP, GUM, ROOF, FLOOR, THROAT] = [against("#1d1210"), against("#a8655c"), against("#b98a7c"), against("#7d3a35"), against("#2a0f0e")];
const [IVORY, ROOT] = [against("#e9dfc6"), against("#b59a68")];
/** From the lip to the middle: how far, and how high over the line the roof and how deep the floor is there. */
const RIBS = [[0, 0, 0], [0.05, 0.3, 0.3], [0.2, 0.9, 1], [0.27, 2.4, 2.2], [0.36, 5, 4.4], [0.52, 7, 6], [0.76, 8, 6.6], [1, 8.4, 6.8]] as const;
/** Upper and lower teeth of one side: place, way they lean to the front, length, and half their length and width at the root. */
type Tooth = readonly [a: number, c: number, lean: number, long: number, thick: number, wide: number];
const UPPER: readonly Tooth[] = [[22, 1.1, 0.12, 2, 0.75, 0.9], [21.6, 3, 0.12, 2.2, 0.8, 0.95], [20.8, 4.9, 0.12, 2.8, 1, 1], [18, 7, 0.1, 5.8, 2.4, 1.9], [12.6, 8.8, 0, 3.6, 1.9, 1], [7.6, 9.8, 0, 4.8, 2.9, 1.1]];
const LOWER: readonly Tooth[] = [[21.6, 0.9, 0.15, 2, 0.65, 0.8], [21.2, 2.6, 0.15, 2.2, 0.7, 0.85], [20.6, 4.2, 0.15, 2.6, 0.85, 0.9], [19.4, 5.8, 0.22, 8, 2.1, 1.7], [12.6, 7.6, 0, 3.4, 1.8, 0.9], [8.6, 8.4, 0, 4, 2.1, 1], [3.6, 9, 0, 4.4, 2.5, 1]];

export interface Inside {
  /** Lips from inside, roof, floor and tongue. */
  mouth: Skin;
  teeth: Skin;
}

interface Soft {
  along: number;
  place: readonly [number, number, number];
}
/** What the parts of the inside need to know of the head. */
interface Room extends BigMouth, ReturnType<typeof gridOf> {
  of3(at: Readonly<V3>): readonly [number, number, number];
  /** The skin under the jaw, that nothing inside may go through. */
  under(a: number, c: number): number;
  /** The height of the line of the lips. */
  lineAt(a: number, c: number): number;
  /** How far the skin is from the middle of the mouth, to one side and at one height. */
  skinAt(angle: number, high: number): number;
  rim: readonly RimPoint[];
  /** The edge of the upper and of the lower lip, without its small steps. */
  soft: readonly [Soft[], Soft[]];
}

/** Behind the edge the lips are smooth, though the edge itself follows each face. */
const softened = (rim: readonly RimPoint[], of3: Room["of3"], isRoof: boolean): Soft[] => rim.map(({ along }, i) => {
  const reach = Math.min(4, i, rim.length - 1 - i);
  const near = rim.slice(i - reach, i + reach + 1).map((point) => of3(isRoof ? point.at : point.low));
  return { along, place: [0, 1, 2].map((k) => near.reduce((sum, place) => sum + place[k]!, 0) / near.length) as [number, number, number] };
});

/** One tube from the edge of both lips to the middle of the mouth, seen from inside. */
function addPouch(mouth: Skin, { rim, soft, at, under, slit, head }: Room): void {
  const wide = Math.max(-rim[0]!.along, rim.at(-1)!.along);
  const [onHead, onJaw]: [Hold, Hold] = [[[head, 1]], [[slit.bone, 1]]];
  const holds = new Map<V3, Hold>();
  const tints = new Map<V3, Tint>();
  const row = ([far, up, down]: readonly [number, number, number], isRoof: boolean): V3[] =>
    rim.map((edge, i) => {
      const point = isRoof ? edge.at : edge.low;
      const { along, place: [a, b, c] } = soft[isRoof ? 0 : 1][i]!;
      const turn = Math.abs(along) / wide;
      // At the corners roof and floor come together, and so they do in the throat.
      const open = smooth(1, 0.7, turn);
      const middle = mix(16, -16, turn ** 0.8);
      const back = smooth(-8, -16, mix(a, middle, far));
      const [x, z] = [mix(a, middle, far), c * (1 - far)];
      const high = b + (isRoof ? up : -down) * open * (1 - 0.75 * back);
      const own = far === 0 ? point.clone() : at(x, isRoof ? high : Math.max(high, Math.min(under(x, z) + 1.4, b)), z);
      const jaw = isRoof ? slit.share(point, turn > 0.995 ? 0 : 1) * (1 - far) : mix(slit.share(point, turn > 0.995 ? 0 : -1), 1, far);
      const stays = isRoof ? jaw : jaw * (1 - 0.5 * back);
      holds.set(own, stays < 0.004 ? onHead : stays > 0.996 ? onJaw : [[head, 1 - stays], [slit.bone, stays]]);
      const inner = blend(isRoof ? ROOF : FLOOR, THROAT, smooth(4, -14, x));
      tints.set(own, blend(LIP, blend(GUM, inner, smooth(0.24, 0.5, far)), smooth(0.16, 0.26, far)));
      return own;
    });
  const rings = RIBS.map((rib) => [...row(rib, true), ...row(rib, false).reverse().slice(1, -1)]);
  mouth.follow = (point) => holds.get(point as V3) ?? onHead;
  mouth.loft(rings, { inward: true, ends: [false, false], crease: 80, tint: (point) => tints.get(point as V3)! });
}

function addTeeth(teeth: Skin, { soft, at, of3, lineAt, skinAt, slit, head }: Room): void {
  const [onHead, onJaw]: [Hold, Hold] = [[[head, 1]], [[slit.bone, 1]]];
  const addTooth = ({ a, c, lean, long, thick, broad, isUpper, base }: { a: number; c: number; lean: number; long: number; thick: number; broad: number; isUpper: boolean; base: number }): void => {
    const down = isUpper ? -1 : 1;
    const isLong = long > 5;
    const steps = isLong ? 8 : 4;
    const rows = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      // A long tooth bends back to its point. The others are low blades.
      const x = a + lean * long * (isLong ? Math.sin(t * 2.2) : t) - (isLong ? 0.22 * long * t * t : 0);
      const y = base + down * (long * t - 1.2 * (1 - t));
      const slim = isLong ? (1 - t ** 1.7) ** 0.75 : (1 - t ** 2.6) ** 0.8;
      return Array.from({ length: isLong ? 10 : 8 }, (__, k) => {
        const angle = (k / (isLong ? 10 : 8)) * Math.PI * 2;
        return at(x + Math.cos(angle) * thick * Math.max(slim, 0.04), y, c + Math.sin(angle) * broad * Math.max(slim, 0.04));
      });
    });
    // The upper fangs come down a little with the jaw, so they are hidden behind the lips when the mouth is closed.
    teeth.follow = (point) => {
      if (!isUpper) return onJaw;
      const deep = clamp((base - of3(point as V3)[1]) / long);
      return isLong && deep > 0.02 ? [[head, 1 - 0.24 * deep], [slit.bone, 0.24 * deep]] : onHead;
    };
    teeth.loft(rows, { crease: 60, ends: [false, true], tint: (_, t) => blend(ROOT, IVORY, smooth(0, 0.35, t)) });
  };
  /** A tooth stands behind the lip, whatever the form of the chin. */
  const behindLip = (a: number, c: number, room: number, isUpper: boolean): readonly [number, number] => {
    const angle = Math.atan2(c, a - EYE_OF_LINE);
    const { place } = soft[isUpper ? 0 : 1].reduce((best, other) => (Math.abs(other.along - angle) < Math.abs(best.along - angle) ? other : best));
    // Under a full lip the skin of the chin goes back, and the root stands behind that too.
    const skin = isUpper ? Infinity : skinAt(angle, lineAt(a, c) - 2.8) - 1.1;
    const far = Math.min(1, (Math.min(Math.hypot(place[0] - EYE_OF_LINE, place[2]), skin) - room) / Math.hypot(a - EYE_OF_LINE, c));
    return [EYE_OF_LINE + (a - EYE_OF_LINE) * far, c * far];
  };
  for (const [list, isUpper] of [[UPPER, true], [LOWER, false]] as const) {
    for (const [x, z, lean, long, thick, broad] of list) {
      for (const left of [1, -1]) {
        const [a, c] = behindLip(x, left * z, broad + (isUpper ? 3 : 0.8), isUpper);
        addTooth({ a, c, lean, long, thick, broad, isUpper, base: lineAt(a, c) + (isUpper ? 2.6 : -1.4) });
      }
    }
  }
}

/** The tongue lies on the floor, with a furrow in its middle and a thin round end. */
function addTongue(mouth: Skin, { at, of3, under, lineAt, slit, tongue }: Room): void {
  const path = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const x = mix(-13, 18.6, t);
    const half = 6.4 * (1 - 0.35 * smooth(0.55, 1, t)) * Math.sqrt(Math.max(1 - Math.max((t - 0.86) / 0.14, 0) ** 2, 0.006));
    const tall = mix(3.4, 1.1, smooth(0.2, 0.95, t)) * Math.sqrt(Math.max(1 - Math.max((t - 0.9) / 0.1, 0) ** 2, 0.02));
    const floor = Math.max(lineAt(Math.max(x, 5), 0) - 6.2, under(x, 0) + 1.6);
    return Array.from({ length: 16 }, (__, k) => {
      const angle = (k / 16) * Math.PI * 2;
      const [s, u] = [Math.cos(angle), Math.sin(angle)];
      return at(x, floor + tall * (0.8 + (u > 0 ? u * (1 - 0.28 * Math.exp(-((s / 0.22) ** 2))) : u * 0.7)), s * half);
    });
  });
  // Its root stays in the jaw, and the rest follows its own bone.
  mouth.follow = (point) => { const free = smooth(-6, 4, of3(point as V3)[0]); return free < 0.004 ? [[slit.bone, 1]] : free > 0.996 ? [[tongue, 1]] : [[slit.bone, 1 - free], [tongue, free]]; };
  mouth.loft(path, { crease: 80, ends: [false, true], tint: (_, t) => blend(against("#6d3230"), against("#b4696a"), smooth(0.05, 0.7, t)) });
}

export function addInside({ mouth, teeth }: Inside, { clay, frame, face: { lines } }: HeadInClay, own: BigMouth, rim: readonly RimPoint[]): void {
  if (rim.length < 8) return;
  const grid = gridOf(frame, lines);
  const { at, of, unit } = grid;
  const of3 = (point: Readonly<V3>) => of(...frame.of(point));
  const room: Room = {
    ...grid, ...own, of3, rim,
    soft: [softened(rim, of3, true), softened(rim, of3, false)],
    under: (a, c) => of3(clay.hit(at(a, -110, c), frame.over, 110 * unit))[1],
    skinAt: (angle, high) => {
      const from = at(EYE_OF_LINE + 60 * Math.cos(angle), high, 60 * Math.sin(angle));
      const way = at(EYE_OF_LINE, high, 0).sub(from);
      const [a, , c] = of3(clay.hit(from, way.clone().normalize(), way.length()));
      return Math.hypot(a - EYE_OF_LINE, c);
    },
    lineAt: (a, c) => { const place = own.slit.over(at(a, 0, c)); return place ? -place.high / unit : -38; },
  };
  addPouch(mouth, room);
  addTeeth(teeth, room);
  addTongue(mouth, room);
}
