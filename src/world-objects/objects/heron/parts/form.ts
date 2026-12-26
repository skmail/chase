import { mix, smooth, type V3 } from "../../../kit/animal.ts";
import type { BirdSpecies } from "../../../kit/bird.ts";
import { BILL_ROOT, type BillShape, billOf, mouthLine, nostrilOf } from "./bill.ts";
import { type LegPlan, planLegs } from "./legs.ts";
import { HEAD_FROM, lineOf, mixNeck, mostSwing, neckInAir, type NeckShape, PLACES, wayAt } from "./neck.ts";

type Row = BirdSpecies["rows"][number];
type XY = readonly [number, number];

/** What the sliders say about the form. Lengths are 1 for a grey heron. */
export interface Form {
  slope: number;
  neckLength: number;
  neckThickness: number;
  neckBase: number;
  neckCurve: number;
  neckRise: number;
  nod: number;
  crown: number;
  eyeSize: number;
  billLength: number;
  billDepth: number;
  billWidth: number;
  billBend: number;
  billKnee: number;
  billSpoon: number;
  billHook: number;
  wingLength: number;
  wingWidth: number;
  fingers: number;
  legLength: number;
  legThickness: number;
  legBend: number;
  legsApart: number;
  thighs: number;
  toes: number;
  flightNeck: number;
  wingOpen: number;
  tailLength: number;
  fluff: number;
  /** For styles with few triangles. */
  coarse: boolean;
}
export interface Wader {
  species: BirdSpecies;
  neck: NeckShape;
  neckInAir: NeckShape;
  /** Where the neck comes out of the trunk, in the table. */
  root: XY;
  /** Where the skull sits on it, and how far the bill points up or down. */
  skull: XY;
  nod: number;
  bill: BillShape;
  legs: LegPlan;
  slope: number;
}

/** The middle of the trunk in the table. */
const MIDDLE: XY = [0, 0.72];
/** Sections of the trunk on its own axis, from the tail to the breast: how far along, the back line, the belly line, half the width. Traced on side photos of a grey heron and a stork. */
const TRUNK = [
  [-0.43, 0.036, -0.036, 0.042],
  [-0.345, 0.085, -0.082, 0.086],
  [-0.24, 0.128, -0.138, 0.126],
  [-0.12, 0.158, -0.183, 0.153],
  [0.01, 0.176, -0.206, 0.168],
  [0.13, 0.177, -0.208, 0.168],
  [0.24, 0.158, -0.188, 0.15],
  [0.335, 0.118, -0.146, 0.118],
] as const;
/** Half the depth of the neck at its sections. */
const NECK = [0.092, 0.069, 0.055, 0.0485, 0.045, 0.0435] as const;
/** The skull from its back to the root of the bill, from the place where it sits on the neck: crown, throat, half the width. The bill points to +x. */
const SKULL = [
  [[-0.014, 0.035], [0.026, -0.044], 0.0365],
  [[0.04, 0.0545], [0.066, -0.043], 0.0405],
  [[0.106, 0.046], [0.114, -0.036], 0.0325],
  [[0.166, 0.0195], [0.163, -0.0265], 0.0185],
] as const;
const EYE: XY = [0.1, 0.0135];
/** The length of a bill of 1, in parts of the height unit. */
const BILL = 0.25;

const turned = ([x, y]: XY, by: number): XY => [x * Math.cos(by) - y * Math.sin(by), x * Math.sin(by) + y * Math.cos(by)];
const plus = ([a, b]: XY, [x, y]: XY): XY => [a + x, b + y];

function neckRows(form: Form, neck: NeckShape, root: XY): Row[] {
  const line = lineOf(neck);
  const { slope, neckThickness, neckBase, neckLength } = form;
  // A neck that is thick at its foot would fold over itself where it bends out of the trunk, so it grows ever slower.
  const [wanted, most] = [neckThickness * neckBase, mix(1.2, 1.7, smooth(0.55, 1, neckLength))];
  const foot = wanted < most ? wanted : most + 0.4 * (1 - Math.exp((most - wanted) / 0.4));
  const [u, top, bottom, half] = TRUNK[7];
  // The breast goes over into the neck: its section stands between those of both.
  const first = mix(slope, wayAt(neck, 0), 0.42);
  const deep = (top - bottom) / 2;
  const own = plus(MIDDLE, turned([u, (top + bottom) / 2], slope));
  const rows: Row[] = [[plus(own, turned([0, deep], first)), plus(own, turned([0, -deep], first)), half]];
  for (const [i, wide] of NECK.entries()) {
    const s = PLACES[i + 1]!;
    const at = line(s);
    // A thin neck gets as thick as the skull before it comes there.
    const thick = mix(neckThickness, Math.max(neckThickness, 1), smooth(0.55, 0.95, s));
    const r = wide * mix(foot, thick, smooth(0, 0.45, s));
    const way = mix(first, wayAt(neck, s), Math.min(0.55 + i * 0.3, 1));
    const middle: XY = [root[0] + at.x, root[1] + at.y];
    rows.push([plus(middle, turned([0, r], way)), plus(middle, turned([0, -r], way)), r * 0.9]);
  }
  return rows;
}

function headOf(form: Form, skull: XY): { rows: Row[]; head: BirdSpecies["head"]; bill: BillShape } {
  const { nod, crown, billLength, billDepth, billWidth, billBend, billKnee, billSpoon, billHook, eyeSize, neckThickness } = form;
  const bill: BillShape = { long: BILL * billLength, deep: billDepth, wide: billWidth, bend: billBend * 1.35, knee: billKnee, spoon: billSpoon, hook: billHook };
  const on = (p: XY): XY => plus(skull, turned(p, nod));
  // A heavy bill needs a high forehead, and a thick neck a full nape.
  const heavy = (i: number) => mix(1, mix(1, billDepth, billDepth < 1 ? 1 : 0.72), [0, 0.12, 0.5, 1][i]!);
  const full = (i: number) => mix(1, Math.min(Math.max(neckThickness, 0.9), 1.4), [0.75, 0.35, 0, 0][i]!);
  const rows = SKULL.map(([top, bottom, half], i): Row => {
    const [h, f] = [heavy(i), full(i)];
    const lift = 1 + (crown - 1) * [0.45, 1, 0.8, 0][i]!;
    return [on([top[0], BILL_ROOT[1] + (top[1] * lift - BILL_ROOT[1]) * h * f]), on([bottom[0], BILL_ROOT[1] + (bottom[1] - BILL_ROOT[1]) * h * f]), half * f * mix(1, billWidth, [0, 0.1, 0.4, 0.95][i]!)];
  });
  const { upper, lower } = billOf(bill, form.coarse ? 6 : undefined);
  const put = (list: typeof upper) => list.map(([a, b, half]): Row => [on(a), on(b), half]);
  return {
    rows,
    bill,
    head: {
      feathered: true,
      cere: 0.07,
      brow: 0,
      narrow: 0.12,
      eye: { at: on(EYE), size: 0.0135 * eyeSize, key: 15.75 },
      bumps: [{ key: 14.9, level: -0.3, reach: [0.8, 0.5], push: 0.004 }],
      upper: put(upper),
      lower: put(lower),
      nostril: nostrilOf(put(upper)),
      comb: { back: on([0.02, 0.05 * crown]), front: on([0.1, 0.045 * crown]) },
      // Nose and lips of a small bill are small.
      size: 0.6 * Math.max(Math.min(billLength * 1.25, 1) * Math.min(billDepth, 1) * mix(1, Math.cos(nod + mouthLine(bill)(0.15).way), Math.max(smooth(1.4, 0.9, billDepth), smooth(1.3, 1.6, billWidth))), 0.45),
      face: { at: on([0.15, 0]), reach: [0.03, 0.03] },
      wattle: on([0.12, -0.035]),
      lobe: on([0.05, -0.03]),
    },
  };
}

/** The table of the kit for these sliders, with the lines of neck, bill and legs that the movements need. */
export function waderOf(form: Form): Wader {
  const { wingLength, wingWidth, fingers, toes, nod, tailLength, neckLength: long, neckThickness: thick } = form;
  const legs = planLegs(form);
  // An upright bird with short legs would put its tail and the ends of its wings into the ground.
  const behind = Math.max(0.96 * wingLength - 0.27, 0.42 + 0.28 * tailLength);
  const slope = Math.min(form.slope, Math.asin(Math.min((MIDDLE[1] + legs.lift - 0.09) / behind, 1)));
  const onTrunk = (u: number, v: number): XY => plus(MIDDLE, turned([u, v], slope));
  const air = neckInAir(long, thick, form.flightNeck);
  // A short neck cannot stand up at once from a level trunk.
  const steepest = slope + mix(1.1, 1.7, smooth(0.5, 0.95, long));
  const standing: NeckShape = { up: Math.min(form.neckRise, steepest), swing: Math.min(form.neckCurve * 1.75, mostSwing(long, thick * mix(1, Math.max(form.neckBase, 1), 0.45))), long, bill: nod };
  // With open wings the neck is on its way to the form that it has in the air.
  const neck = mixNeck(standing, air, 0.45 * smooth(0.3, 1, form.wingOpen));
  const root = onTrunk(TRUNK[7][0], (TRUNK[7][1] + TRUNK[7][2]) / 2);
  const end: V3 = lineOf(neck)(1);
  const skull: XY = [root[0] + end.x, root[1] + end.y];
  const { rows, head, bill } = headOf({ ...form, nod: neck.bill }, skull);
  const reach = 0.98 * wingLength;
  const species: BirdSpecies = {
    rows: [...TRUNK.slice(0, 7).map(([u, top, bottom, half]): Row => [onTrunk(u, top), onTrunk(u, bottom), half]), ...neckRows({ ...form, slope }, neck, root), ...rows],
    neck: { root: 7.5, joints: [8.6, 10.2, 11.8], head: HEAD_FROM },
    legs: legs.table,
    toes: { length: 0.185 * toes, thick: 0.0084, claw: 0.032 * toes },
    wing: {
      shoulder: onTrunk(0.27, 0.062), elbow: onTrunk(0.27 - 0.37 * wingLength, 0.045), wrist: onTrunk(0.27 + 0.065 * wingLength, -0.035), hand: onTrunk(0.27 - 0.2 * wingLength, -0.072),
      tip: onTrunk(0.27 - 0.2 * wingLength - reach, -0.045), inner: onTrunk(0.27 - 0.37 * wingLength - 0.5 * wingWidth, 0.04), flight: [0.53 * wingWidth, reach], width: 0.135,
      flies: { pitch: slope, primaries: 10, secondaries: 17, fingers },
    },
    tail: { at: onTrunk(-0.4, 0.004), angle: -slope - 0.04, length: 0.28, width: 0.12, coverts: 0.7, wide: 0.05, graded: 0.14 },
    head,
  };
  return { species, neck, neckInAir: air, root, skull, nod: neck.bill, bill, legs, slope };
}
/** A place on the bill in the table: 0 is its root, 1 its end. */
export function onBill({ bill, skull, nod }: Wader, t: number): XY {
  return plus(skull, turned(mouthLine(bill)(t).at, nod));
}
