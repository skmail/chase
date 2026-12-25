/**
 * Lays the pieces, on the graphics card. For each point of a wall it calculates which piece lies there and how large it is, then
 * takes the picture of a body with about that form. Nothing is stored for a wall, so it can be as long as it wants.
 */
import {
  attribute, bitXor, dFdx, dFdy, float, Fn, If, int, max, mix, normalWorldGeometry, property, shiftRight, smoothstep, texture, uint, uniform, uv, uvec4, vec2, vec3, vec4,
} from "three/tsl";
import * as MATHS from "../../maths/index.ts";
import { LAP, piecesOf } from "./bodies.ts";
import { CLOUDS, GRAINS, SHEETS } from "./sheets.ts";
import type { Laid } from "./spec.ts";
import { pieceTexture, sheetTexture } from "./store.ts";

type Float = MATHS.Node<"float">;
type Vec2 = MATHS.Node<"vec2">;
type Vec3 = MATHS.Node<"vec3">;
type Vec4 = MATHS.Node<"vec4">;

/** What a material carries for its wall. All materials with the same form share one program and read their own numbers. */
export interface LaidNumbers {
  numbers: Record<string, number>;
  colors: Record<string, MATHS.Color>;
}
const NUMBERS = ["rise", "wide", "joint", "irregular", "split", "offset", "heads", "alternate", "relief", "vary", "share", "left", "seed", "damp", "moss", "streaks", "sun", "corners", "clouds", "dots"] as const;
const COLORS = ["color", "second", "bed", "cover"] as const;

const ownOf = (frame: { material?: MATHS.Material | null }) => frame.material!.userData.laid as LaidNumbers;
const knobs = Object.fromEntries(NUMBERS.map((name) => [name, uniform(0).onObjectUpdate((frame) => ownOf(frame as never).numbers[name]!)])) as unknown as Record<(typeof NUMBERS)[number], Float>;
const paints = Object.fromEntries(COLORS.map((name) => [name, uniform(new MATHS.Color()).onObjectUpdate((frame) => ownOf(frame as never).colors[name]!)])) as unknown as Record<(typeof COLORS)[number], Vec3>;

/** `dots` is how many points per metre a style with visible pixels shows, or 0. */
export function numbersOf({ weather, plaster, ...laid }: Laid, color: string, own: number, relief: number, dots: number): LaidNumbers {
  const all: Record<string, unknown> = { ...laid, ...weather, dots, left: plaster?.left ?? 0, relief: laid.relief * relief, vary: laid.vary * own, share: laid.share * own };
  return {
    numbers: Object.fromEntries(NUMBERS.map((name) => [name, all[name] as number])),
    colors: { color: new MATHS.Color(laid.main ?? color), second: new MATHS.Color(laid.second), bed: new MATHS.Color(laid.bed), cover: new MATHS.Color(plaster?.color ?? color) },
  };
}

type Bits = MATHS.Node<"uvec4">;
// These work on four numbers at once too, and their types do not know that.
const [xor, right] = [bitXor, shiftRight] as unknown as [(a: Bits, b: Bits) => Bits, (a: Bits, by: Bits) => Bits];

/** Four fixed random numbers for a place, 0 to 1. The same as `chances` in plan.ts. */
const chances = (a: Float, b: Float, c: Float): Vec4 => {
  const v = uvec4(uint(int(a)), uint(int(b)), uint(int(c)), uint(int(knobs.seed))).mul(1664525).add(1013904223).toVar();
  const stir = () => {
    v.x.addAssign(v.y.mul(v.w));
    v.y.addAssign(v.z.mul(v.x));
    v.z.addAssign(v.x.mul(v.y));
    v.w.addAssign(v.y.mul(v.z));
  };
  stir();
  v.assign(xor(v, right(v, uvec4(16))));
  stir();
  return vec4(right(v, uvec4(8))).div(16777216);
};

interface Place {
  /** Left, lower, right and upper side in metres. */
  box: Vec4;
  /** Fixed random numbers of the piece. */
  id: Vec4;
}

/** The piece of a row at `x`. `run` is where the wall ends on both sides: no piece there is a thin rest. */
function pieceIn(row: Float, x: Float, run: Vec2, wide: Float): Pick<Place, "id"> & { ends: Vec2 } {
  const { irregular, offset, heads, alternate } = knobs;
  const own = chances(row, float(70007), float(3));
  const odd = row.mod(2).abs();
  const unit = wide.mul(alternate.mul(odd).mul(0.5).oneMinus()).toVar();
  const pace = heads.mul(-0.25).add(1).toVar();
  const shift = row.mul(offset).fract().mul(pace.mul(2)).mul(mix(float(0.5), float(1), heads)).add(own.x.sub(0.5).mul(irregular)).toVar();
  const jointAt = (n: Float): Float => {
    const even = n.mul(pace).add(n.mod(2).abs().mul(heads).mul(0.25));
    return even.add(chances(n, row, float(1)).x.sub(0.5).mul(0.62).mul(irregular)).add(shift).mul(unit);
  };
  const n = x.div(unit).sub(shift).div(pace).floor().toVar();
  const left = jointAt(n).toVar();
  const right = jointAt(n.add(1)).toVar();
  // Each joint costs a random number, so only the ones that matter are asked for.
  const back = () => {
    n.subAssign(1);
    right.assign(left);
    left.assign(jointAt(n));
  };
  const on = () => {
    n.addAssign(1);
    left.assign(right);
    right.assign(jointAt(n.add(1)));
  };
  If(x.lessThan(left), back).ElseIf(x.greaterThanEqual(right), on);
  const least = unit.mul(0.45);
  If(right.lessThan(run.x.add(least)), on).ElseIf(left.greaterThan(run.y.sub(least)), back);
  If(left.lessThan(run.x.add(least)), () => void left.assign(run.x));
  If(right.greaterThan(run.y.sub(least)), () => void right.assign(run.y));
  return { ends: vec2(left, right), id: chances(n, row, float(2)) };
}

/** Cuts a place into large and small stones: three times, on its longer side, where the stones of a mason would meet. */
function cut(box: Vec4, id: Vec4, at: Vec2): void {
  const path = float(1).toVar();
  for (let i = 0; i < 3; i++) {
    const own = chances(id.x.mul(65535), id.y.mul(65535), path).toVar();
    const [wide, tall] = [box.z.sub(box.x), box.w.sub(box.y)];
    const where = own.y.mul(0.32).add(0.34);
    const middle = vec2(mix(box.x, box.z, where), mix(box.y, box.w, where)).toVar();
    const aspect = wide.div(tall).toVar();
    // A stone twice as wide as high stands often. One that is higher than wide does not.
    const most = mix(float(3.2), float(1.5), own.z);
    const [side, over] = [at.x.greaterThan(middle.x), at.y.greaterThan(middle.y)];
    If(own.w.lessThan(knobs.split), () => {
      If(aspect.greaterThan(most), () => {
        box.x.assign(side.select(middle.x, box.x));
        box.z.assign(side.select(box.z, middle.x));
        path.assign(path.mul(2).add(side.select(1, 0)));
      }).ElseIf(tall.greaterThan(knobs.rise.mul(0.8)), () => {
        box.y.assign(over.select(middle.y, box.y));
        box.w.assign(over.select(box.w, middle.y));
        path.assign(path.mul(2).add(over.select(5, 4)));
      });
    });
  }
  id.assign(chances(id.x.mul(65535), id.y.mul(65535), path.add(40)));
}

interface Slopes {
  dx: Vec2;
  dy: Vec2;
}

/** The body in a place: slopes, height and tone. Around it there is only the bed. */
function bodyAt(laid: Laid, { box, id }: Place, at: Vec2, { dx, dy }: Slopes): Vec4 {
  const { aspects, layers } = piecesOf(laid.piece);
  const size = max(box.zw.sub(box.xy).sub(knobs.joint), 0.004).toVar();
  const spot = at.sub(box.xy).sub(knobs.joint.mul(0.5)).div(size).toVar();
  // A tile goes on under the rows above it.
  if (laid.lapped) spot.y.assign(spot.y.min(0.96));
  const flip = vec2(id.x.greaterThan(0.5).select(-1, 1), laid.lapped ? float(1) : id.y.greaterThan(0.5).select(-1, 1)).toVar();
  const turned = spot.sub(0.5).mul(flip).add(0.5);
  const fits = size.x.div(size.y).div(aspects[0]).log().div(Math.log(aspects[1] / aspects[0])).mul(layers - 1);
  const layer = fits.add(id.z.sub(0.5).mul(2.6)).round().clamp(0, layers - 1);
  const found = texture(pieceTexture(laid.piece), turned).depth(int(layer)).grad(dx.div(size), dy.div(size)).toVar();
  // Outside its own box the picture would go on with its last points. There is the joint, and a pixel shows as much of it as lies in the
  // pixel. Drawn or not drawn at all, a joint far away would flicker and make waves with its neighbours.
  const beyond = spot.sub(0.5).abs().sub(0.5).mul(size);
  const pixel = dx.abs().add(dy.abs()).max(1e-5);
  const joint = beyond.add(pixel.mul(0.5)).min(vec2(knobs.joint)).sub(beyond.sub(pixel.mul(0.5)).max(0)).max(0).div(pixel);
  const cover = joint.x.oneMinus().mul(joint.y.oneMinus());
  return vec4(found.xy.sub(128 / 255).mul(2).mul(flip), found.z.mul(cover), found.w.sub(0.5));
}

const sheetAt = (layer: number, at: Vec2): Vec4 => texture(sheetTexture(), at).depth(int(layer)) as unknown as Vec4;
const sheetFrom = (layer: number, at: Vec2, { dx, dy }: Slopes): Vec4 => texture(sheetTexture(), at).depth(int(layer)).grad(dx, dy) as unknown as Vec4;
/** Clouds around 0, about -0.5 to 0.5. They repeat only after `metres`, and two of them together not at all. */
const cloudsAt = (at: Vec2, metres: number): Vec4 => sheetAt(CLOUDS, at.div(metres)).sub(0.5);

interface Seen {
  color: Vec3;
  /** Slope along and up, as in a normal map. */
  slope: Vec2;
  /** 1 on a piece, 0 in the bed. */
  solid: Float;
}

/** The grain of the material under a point of a piece. Each piece shows another part of the sheet. */
function grainOf(laid: Laid, at: Vec2, id: Vec4, { dx, dy }: Slopes): Vec4 {
  const size = vec2(...SHEETS[laid.grain].metres);
  return sheetFrom(GRAINS.indexOf(laid.grain), at.div(size).add(id.zw.mul(7.3)), { dx: dx.div(size), dy: dy.div(size) });
}

interface Found {
  body: Vec4 & { assign(value: Vec4): unknown };
  id: Vec4 & { assign(value: Vec4): unknown };
  /** Less where a piece above throws its shadow. */
  shade: Float & { assign(value: Float | number): unknown; mulAssign(value: Float): unknown };
}

/** Looks up what lies at a point: a row, a place in it, a piece there, and what is below it where it has a gap. */
function findPiece(laid: Laid, at: Vec2, run: Vec2, slopes: Slopes, { body, id, shade }: Found): void {
  const { rise, wide, irregular } = knobs;
  if (laid.lapped) {
    // The row on top is asked first. Where it is split or worn away, one sees the row below.
    const look = (row: Float) => {
      const { ends, id } = pieceIn(row, at.x, run, wide);
      const low = row.add(id.w.sub(0.5).mul(0.2).mul(irregular)).mul(rise);
      return { box: vec4(ends.x, low, ends.y, low.add(rise.mul(LAP))), id };
    };
    const row = at.y.div(rise).add(0.12).floor().toVar();
    const take = ({ box, id: own }: Place) => {
      const kept = { box: vec4(box).toVar(), id: vec4(own).toVar() };
      id.assign(kept.id);
      body.assign(bodyAt(laid, kept, at, slopes));
      return kept;
    };
    const depth = laid.piece === "straw" ? 0.07 : 0.36;
    const top = take(look(row));
    If(body.z.lessThan(0.1), () => {
      const over = bodyAt(laid, top, at.add(vec2(0, 0.012)), slopes).z;
      const second = take(look(row.sub(1)));
      shade.assign(smoothstep(0.02, 0.2, over).mul(-depth).add(0.97));
      If(body.z.lessThan(0.1), () => {
        shade.mulAssign(smoothstep(0.02, 0.2, bodyAt(laid, second, at.add(vec2(0, 0.012)), slopes).z).mul(-depth).add(0.97));
        take(look(row.sub(2)));
      });
    });
  } else {
    const rows = laid.split > 0 ? 2 : 1;
    const tall = rise.mul(rows).toVar();
    const lineAt = (k: Float) => k.add(rows === 1 ? 0 : chances(k, float(30003), float(5)).x.sub(0.5).mul(0.24).mul(irregular)).mul(tall);
    const row = at.y.div(tall).floor().toVar();
    If(at.y.lessThan(lineAt(row)), () => void row.subAssign(1)).ElseIf(at.y.greaterThanEqual(lineAt(row.add(1))), () => void row.addAssign(1));
    const { ends, id: own } = pieceIn(row, at.x, run, wide.mul(rows));
    const box = vec4(ends.x, lineAt(row), ends.y, lineAt(row.add(1))).toVar();
    id.assign(own);
    if (rows > 1) cut(box, id, at);
    body.assign(bodyAt(laid, { box, id }, at, slopes));
    // A mason closes the gaps between large stones with small ones, deeper in the wall.
    if (rows > 1) If(body.z.lessThan(0.16), () => {
      const row = at.y.div(rise.mul(0.3)).floor().toVar();
      const { ends, id: own } = pieceIn(row, at.x, run, rise.mul(0.42));
      const small = { box: vec4(ends.x, row.mul(rise).mul(0.3), ends.y, row.add(1).mul(rise).mul(0.3)).toVar(), id: vec4(own).toVar() };
      const chip = bodyAt(laid, small, at, slopes).toVar();
      If(chip.z.greaterThan(0.2), () => {
        body.assign(vec4(chip.xy.mul(0.35), 0.16, chip.w));
        id.assign(small.id);
        shade.assign(0.88);
      });
    });
  }
}

/** Colour and slope of the laid pieces at a point, in the direction of the rows. */
function layPieces(laid: Laid, at: Vec2, run: Vec2, slopes: Slopes, seenFrom: Float): Seen {
  const { rise, wide, vary, share, relief } = knobs;
  const body = vec4(0).toVar();
  const id = vec4(0).toVar();
  const shade = float(1).toVar();
  // From far away a point shows several pieces and their joints. Then it takes the mean of all, or thin joints would flicker.
  const near = smoothstep(rise.mul(0.22), rise.mul(0.75), seenFrom).oneMinus().toVar();
  If(near.greaterThan(0), () => findPiece(laid, at, run, slopes, { body, id, shade }));

  const grain = grainOf(laid, at, id, slopes).toVar();
  const mortar = sheetAt(GRAINS.indexOf("plaster"), at.mul(2.1)).toVar();
  const { joint } = knobs;
  const filled = joint.div(rise).oneMinus().mul(joint.div(wide).oneMinus()).mul(0.93);
  body.assign(mix(vec4(0, 0, 0.5, -0.04), body, near));
  shade.assign(mix(float(laid.lapped ? 0.93 : 1), shade, near));
  const solid = mix(filled, smoothstep(0.03, 0.13, body.z), near).toVar();
  const other = smoothstep(-0.08, 0.08, share.sub(id.z)).mul(id.x.mul(0.6).add(0.4));
  const own = mix(paints.color, paints.second, mix(share.mul(0.7), other, near));
  const tone = id.w.sub(0.5).mul(vary).mul(0.5).mul(near).add(body.w.mul(1.3)).add(grain.w.sub(0.5).mul(0.8)).add(1);
  const bed = paints.bed.mul(mortar.w.sub(0.5).mul(1.2).add(laid.lapped ? 0.8 : laid.split > 0 ? 0.76 : 0.88));
  const slope = mix(mortar.xy.sub(128 / 255).mul(1.4), body.xy.add(grain.xy.sub(128 / 255).mul(1.6)), solid).mul(relief);
  return { color: mix(bed, own.mul(tone), solid).mul(shade), slope, solid };
}

/** Plaster that still holds, with its broken edge, over the pieces. */
function plasterOver(under: Seen, at: Vec2, foot: Float, clouds: Vec4): Seen {
  const sheet = sheetAt(GRAINS.indexOf("plaster"), at.div(SHEETS.plaster.metres[0])).toVar();
  const fine = sheetAt(CLOUDS, at.div(0.83)).sub(0.5).toVar();
  const hold = (part: Vec4) => part.x.mul(1.5).add(part.y.mul(0.5));
  // It goes first at the foot, where it is wet.
  const height = knobs.left.mul(2.3).sub(1.15).add(hold(clouds)).add(fine.z.mul(0.16)).add(smoothstep(0, 1.4, foot).sub(1).mul(knobs.left.oneMinus()).mul(0.9)).toVar();
  const width = knobs.dots.greaterThan(0).select(0.004, max(height.fwidth(), 0.004));
  const covers = smoothstep(width.negate(), width, height).toVar();
  const lip = smoothstep(0, 0.03, height).oneMinus().mul(covers).toVar();
  const below = smoothstep(-0.035, 0, height).mul(0.38).oneMinus();
  const tone = sheet.w.sub(0.5).mul(1.1).add(fine.w.mul(0.05)).add(1).add(lip.mul(0.05));
  return {
    color: mix(under.color.mul(below), paints.cover.mul(tone), covers),
    slope: mix(under.slope, sheet.xy.sub(128 / 255).mul(1.3), covers),
    solid: mix(under.solid, float(1), covers),
  };
}

/** What the years did, from the place on the building. `place`: metres over the ground, under the eave, under a sill, and place across that sill. */
function weathered({ color, solid }: Seen, at: Vec2, run: Vec4, place: Vec4, clouds: Vec4): Vec3 {
  const { damp, moss, streaks, sun, corners } = knobs;
  const shown = vec3(color).toVar();
  const [foot, eave] = [place.x, place.y];
  const wet = smoothstep(0.1, 1.1, foot.sub(clouds.z.mul(1.3))).oneMinus().mul(damp).toVar();
  const bleached = smoothstep(1, 7, foot.add(clouds.x.mul(3))).mul(normalWorldGeometry.z.mul(0.3).add(0.7)).mul(sun);
  shown.assign(mix(shown, vec3(shown.dot(vec3(0.3, 0.5, 0.2))).mul(1.16), bleached.mul(0.3)));
  shown.mulAssign(smoothstep(0, 0.5, eave).oneMinus().mul(0.13).mul(corners).oneMinus());
  shown.mulAssign(vec3(0.62, 0.6, 0.55).sub(1).mul(wet).mul(0.75).add(1));
  // Water leaves a sill at its ends, runs down in soft bands and dries.
  const runs = sheetAt(CLOUDS, vec2(at.x.mul(1.3), at.y.mul(0.05))).y.sub(0.3).mul(2.2).clamp(0, 1);
  const across = place.w.mul(place.w.oneMinus()).mul(4).clamp(0, 1);
  const fall = smoothstep(0, 0.06, place.z).mul(place.z.max(0).mul(-0.75).exp()).mul(smoothstep(0, 1, across));
  shown.mulAssign(fall.mul(runs).mul(streaks).mul(0.5).oneMinus());
  // Outer corners are rubbed, inner ones keep the dust.
  const near = vec2(at.x.sub(run.x), run.y.sub(at.x)).max(0).div(vec2(0.07)).negate().exp().mul(run.zw);
  shown.mulAssign(near.x.add(near.y).mul(corners).mul(0.16).add(1));
  const grows = clouds.y.add(clouds.w.mul(0.8)).add(wet.mul(0.42)).add(solid.oneMinus().mul(0.16)).add(moss.mul(0.62)).sub(0.62);
  return mix(shown, vec3(0.105, 0.118, 0.05).mul(clouds.x.add(1)), smoothstep(0, 0.22, grows).mul(moss.greaterThan(0).select(0.72, 0)));
}

const laidSlope = property("vec2", "laidSlope");

/** The colour of a laid surface. It also leaves the slope for `laidNormal`, so both come from one look at the wall. */
function laidColor(laid: Laid): Vec3 {
  return Fn(() => {
    const exact = uv();
    const at = mix(exact, exact.mul(knobs.dots).floor().add(0.5).div(knobs.dots.max(1)), knobs.dots.greaterThan(0).select(1, 0)).toVar();
    const run = (laid.placed ? attribute<"vec4">("run", "vec4") : vec4(-1e4, 1e4, 0, 0)).toVar();
    const place = (laid.placed ? attribute<"vec4">("place", "vec4") : vec4(50, 50, -1, 0)).toVar();
    const turn = (p: Vec2) => (laid.upright ? p.yx : p);
    const slopes = { dx: turn(dFdx(exact)).toVar(), dy: turn(dFdy(exact)).toVar() };
    const seenFrom = max(slopes.dx.length(), slopes.dy.length()).toVar();
    const ends = laid.upright ? vec2(-1e4, 1e4) : run.xy;
    const wide = cloudsAt(at.add(vec2(3.1, 7.7)), 23.7);
    const clouds = cloudsAt(at, 6.3).mul(0.62).add(vec4(wide.yzwx).mul(0.62)).toVar();
    let seen = layPieces(laid, turn(at).toVar(), ends, slopes, seenFrom);
    seen = { ...seen, slope: turn(seen.slope) };
    if (laid.plaster) seen = plasterOver(seen, at, place.x, clouds);
    const color = vec3(seen.color.mul(clouds.x.mul(knobs.clouds).mul(0.34).add(1))).toVar();
    laidSlope.assign(seen.slope);
    return laid.placed ? weathered({ ...seen, color }, at, run, place, clouds) : color;
  })() as unknown as Vec3;
}

export interface LaidNodes {
  color: Vec3;
  /** As the numbers of a normal map, 0 to 1. */
  normal: Vec3;
}
const graphs = new Map<string, LaidNodes>();

/** Surfaces that differ only in numbers and colours get the same nodes, and so the same program. */
export function laidNodes(laid: Laid): LaidNodes {
  const { piece, grain, split, lapped, upright, plaster, placed } = laid;
  const key = JSON.stringify([piece, grain, split > 0, lapped, upright, plaster !== null, placed]);
  const known = graphs.get(key);
  if (known) return known;
  const slope = laidSlope.clamp(-0.95, 0.95);
  const normal = vec3(slope, slope.dot(slope).oneMinus().max(0.05).sqrt()).mul(0.5).add(0.5);
  // The program is made later, and the pictures are needed then.
  pieceTexture(piece);
  sheetTexture();
  const made = { color: laidColor(laid), normal };
  graphs.set(key, made);
  return made;
}
