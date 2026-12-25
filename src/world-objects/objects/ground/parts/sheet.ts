/** The ground itself: one sheet with a closed lower side. Where two kinds meet it is cut along the border. */
import * as MATHS from "../../../maths/index.ts";
import { Skin, type Tint } from "../../../kit/shape.ts";
import { along, type createField } from "./field.ts";
import { GROUNDS } from "./kinds.ts";
import { smooth } from "./layout.ts";
import { createNet, type Net } from "./net.ts";

type Field = ReturnType<typeof createField>;
interface Corner {
  at: MATHS.Vector3;
  normal: MATHS.Vector3;
  uv: [number, number];
  tint: Tint;
  /** Above 0: the second kind. */
  side: number;
}

/** A large piece is thicker, because a depth buffer cannot tell thin things apart from far away. */
const bottomOf = ({ width, depth }: Field["settings"]) => -Math.max(0.04, Math.max(width, depth) * 0.003);
/** Triangles of the upper side at full detail, before it is cut along a border. */
const MOST = { patch: 2350, tile: 5000, mixed: 2500 };
/** The part of them that is left when there is a border, because the cut and its loose edge add some. */
const WITH_BORDER = 0.58;

/** Puts the points of a square on a disc: `r` is 0 in the middle and 1 on all four sides of the square. */
function toDisc(a: number, b: number): { r: number; angle: number } {
  if (a === 0 && b === 0) return { r: 0, angle: 0 };
  const isWide = Math.abs(a) > Math.abs(b);
  const r = isWide ? a : b;
  const angle = isWide ? (Math.PI / 4) * (b / a) : Math.PI / 2 - (Math.PI / 4) * (a / b);
  return r < 0 ? { r: -r, angle: angle + Math.PI } : { r, angle };
}

function createPlacing(field: Field, columns: number, rows: number) {
  const { isPatch, width, depth } = field.settings;
  return (column: number, row: number): [number, number] => {
    const [a, b] = [(column / (columns - 1)) * 2 - 1, (row / (rows - 1)) * 2 - 1];
    if (!isPatch) return [(a * width) / 2, (b * depth) / 2];
    const { r, angle } = toDisc(a, b);
    const [x, z] = field.rimAt(angle);
    const [mx, mz] = field.middle;
    return [mx + (x - mx) * r, mz + (z - mz) * r];
  };
}

const flat = ({ x, z }: MATHS.Vector3): [number, number] => [x, z];

/** The picture repeats a whole number of times on a tile, so it goes on over every edge. */
export function placeTexture(field: Field, turn: number): (x: number, z: number) => [number, number] {
  const { isPatch, width, depth, scale } = field.settings;
  if (isPatch) {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return (x, z) => {
      const [sx, sz] = field.sway(x, z);
      return [(x + sx) * cos + (z + sz) * sin + turn, (x + sx) * sin - (z + sz) * cos];
    };
  }
  return (x, z) => {
    const [sx, sz] = field.sway(x, z);
    return [along(x, width, scale) + sx, -along(z, depth, scale) - sz];
  };
}

/** Large soft tones, the colour setting and the damp. */
export function createTint({ settings, tones, hollow, isOwn }: Field): (x: number, z: number) => Tint {
  return (x, z) => {
    const own = isOwn(x, z);
    const [tone, wet] = [settings.tone * own, settings.wet * own];
    const [light, warm] = tones(x, z);
    const deep = hollow(x, z);
    const damp = wet * Math.min(0.3 + deep * 0.32 + Math.max(-light, 0) * 0.35, 0.62);
    const all = (1 + light * 0.2 + tone * 0.24) * (1 - deep * 0.1) * (1 - damp);
    const heat = warm * 0.07 + tone * 0.05;
    return [all * (1 + heat), all, all * (1 - heat * 1.3 + damp * 0.08)];
  };
}

/** What both kinds are multiplied with where they meet, so their tones come together at the border. */
export function createMeeting({ settings: { kind, second } }: Field): (side: number, isSecond: boolean) => Tint {
  const [one, two] = [new MATHS.Color(GROUNDS[kind].color), new MATHS.Color(GROUNDS[second].color)];
  const ratio = (["r", "g", "b"] as const).map((c) => Math.min(Math.max(two[c] / one[c], 0.3), 3.2)) as [number, number, number];
  return (side, isSecond) => {
    const share = 0.5 * (1 - smooth(0, isSecond ? 0.24 : 0.15, Math.abs(side))) * (isSecond ? -1 : 1);
    return [ratio[0] ** share, ratio[1] ** share, ratio[2] ** share];
  };
}

const mostOf = ({ isPatch, isMixed, blend }: Field["settings"], detail: number) =>
  (isPatch ? MOST.patch : isMixed ? MOST.mixed : MOST.tile) * Math.max(detail ** 1.6, 0.06) * (blend > 0 && blend < 1 ? WITH_BORDER : 1);
const isSparse = ({ triangles }: Net, isPatch: boolean, most: number) => isPatch && triangles.length / 3 < most * 0.3;
/** Makes the net as fine as the number of triangles allows. */
function fitNet(field: Field, detail: number): { net: Net; place: (column: number, row: number) => [number, number]; edge: number } {
  const { isPatch, width, depth, blend } = field.settings;
  const [long, short] = [Math.max(width, depth), Math.min(width, depth)];
  const squares = isPatch ? 1 : Math.min(Math.max(Math.round(long / short), 1), detail > 0.45 ? 12 : 6);
  const finest = detail > 0.45 ? 128 : 32;
  const cells = Math.max(finest / 2 ** Math.ceil(Math.log2(Math.sqrt(squares))), 16);
  const [across, down] = width >= depth ? [squares, 1] : [1, squares];
  const [columns, rows] = [across * cells + 1, down * cells + 1];
  const place = createPlacing(field, columns, rows);
  const known = new Float64Array(columns * rows * 2).fill(NaN);
  const read = (column: number, row: number): [number, number] => {
    const at = (row * columns + column) * 2;
    if (Number.isNaN(known[at])) {
      const [x, z] = place(column, row);
      known[at] = field.height(x, z);
      known[at + 1] = blend > 0 ? field.second(x, z) : -10;
    }
    return [known[at]!, known[at + 1]!];
  };
  const cell = isPatch ? Math.sqrt(width * depth) / cells : (width / (columns - 1) + depth / (rows - 1)) / 2;
  const most = mostOf(field.settings, detail);
  // All tiles have the same points on their edges.
  const edge = Math.max(cells / (detail > 0.45 ? 32 : 4), 1);
  let net: Net | undefined;
  /** The widest distance between two points, as a part of the piece. A small patch without swells would get too few of them. */
  let widest = 0.13;
  for (let coarse = 1; !net || (net.triangles.length / 3 > most && coarse < 60); coarse *= 1.3) {
    const [error, border, rim] = [0.0012 * coarse, 0.04 * coarse, 0.03 * coarse ** 0.45];
    net = createNet(across, down, cells, (column, row, step, [c0, r0, c1, r1]) => {
      const wide = step * cell;
      const fromEdge = Math.min(column, row, columns - 1 - column, rows - 1 - row);
      if (isPatch ? fromEdge < step && wide >= rim : fromEdge === 0 && step >= edge) return true;
      if (wide > long * widest) return true;
      const [y, side] = read(column, row);
      if (Math.abs(side) < wide * 1.3 && wide >= border) return true;
      if (Math.abs(side) < 0.3 && wide > 0.13 * coarse) return true;
      return Math.abs(y - (read(c0, r0)[0] + read(c1, r1)[0]) / 2) > error;
    });
    if (widest > 0.1 && isSparse(net, isPatch, most)) [net, widest, coarse] = [undefined, most > 1000 ? 0.04 : 0.065, coarse / 1.3];
  }
  return { net, place, edge };
}

const between = (a: Corner, b: Corner): Corner => {
  // From the same end each time, so both triangles beside a line find the same point.
  const [from, to] = a.side < b.side ? [a, b] : [b, a];
  const t = from.side / (from.side - to.side);
  const mix = (p: number, q: number) => p + (q - p) * t;
  return {
    at: from.at.clone().lerp(to.at, t),
    normal: from.normal.clone().lerp(to.normal, t).normalize(),
    uv: [mix(from.uv[0], to.uv[0]), mix(from.uv[1], to.uv[1])],
    tint: [mix(from.tint[0], to.tint[0]), mix(from.tint[1], to.tint[1]), mix(from.tint[2], to.tint[2])],
    side: 0,
  };
};

export function normalAt(field: Pick<Field, "height">, x: number, z: number, by: number): MATHS.Vector3 {
  return new MATHS.Vector3(field.height(x - by, z) - field.height(x + by, z), by * 2, field.height(x, z - by) - field.height(x, z + by)).normalize();
}

/** Returns the skins of the first and of the second kind. `uvAt` says where a place lies on the picture. */
export function buildSheet(field: Field, detail: number, uvAt: (x: number, z: number) => [number, number]): [Skin, Skin] {
  const { isPatch, width, depth, blend } = field.settings;
  const { net, place, edge } = fitNet(field, detail);
  const { columns, rows, triangles } = net;
  const [tintAt, meet] = [createTint(field), createMeeting(field)];
  const reach = Math.max(Math.min(width, depth) / 130, 0.012);
  const own = (x: number, z: number) => ({ y: field.height(x, z), normal: normalAt(field, x, z, reach) });
  const formAt = (column: number, row: number, x: number, z: number): { y: number; normal: MATHS.Vector3 } => {
    // Between the points that all tiles share, an edge runs straight, and so do its normals.
    const isSide = column === 0 || column === columns - 1;
    const isEnd = row === 0 || row === rows - 1;
    const [n, isShared] = isSide ? [row, row % edge === 0] : [column, column % edge === 0];
    if (isPatch || (!isSide && !isEnd) || isShared) return own(x, z);
    const low = Math.floor(n / edge) * edge;
    const [a, b] = [low, low + edge].map((k) => own(...(isSide ? place(column, k) : place(k, row)))) as [ReturnType<typeof own>, ReturnType<typeof own>];
    const t = (n - low) / edge;
    return { y: a.y + (b.y - a.y) * t, normal: a.normal.lerp(b.normal, t).normalize() };
  };
  const corners = new Map<number, Corner>();
  const cornerOf = (point: number): Corner => {
    const known = corners.get(point);
    if (known) return known;
    const [column, row] = [point % columns, Math.floor(point / columns)];
    const [x, z] = place(column, row);
    const side = blend > 0 ? field.second(x, z) : -10;
    const { y, normal } = formAt(column, row, x, z);
    const made = { at: new MATHS.Vector3(x, y, z), normal, uv: uvAt(x, z), tint: tintAt(x, z), side: Math.abs(side) < 1e-4 ? 1e-4 : side };
    corners.set(point, made);
    return made;
  };
  const skins: [Skin, Skin] = [new Skin(), new Skin()];
  const add = (isSecond: boolean, all: readonly [Corner, Corner, Corner]) => {
    const tints = all.map(({ tint, side }): Tint => {
      const [r, g, b] = meet(side, isSecond);
      return [tint[0] * r, tint[1] * g, tint[2] * b];
    });
    const [a, b, c] = all;
    skins[isSecond ? 1 : 0].triangle([a.at, b.at, c.at], [a.uv, b.uv, c.uv], { normals: [a.normal, b.normal, c.normal], tints });
  };
  for (let i = 0; i < triangles.length; i += 3) {
    const all = [cornerOf(triangles[i]!), cornerOf(triangles[i + 1]!), cornerOf(triangles[i + 2]!)] as const;
    const above = all.filter(({ side }) => side > 0).length;
    if (above === 0 || above === 3) {
      add(above === 3, all);
      continue;
    }
    // One corner is alone on its side of the border.
    const alone = all.findIndex(({ side }) => side > 0 === (above === 1));
    const [a, b, c] = [all[alone]!, all[(alone + 1) % 3]!, all[(alone + 2) % 3]!];
    const [p, q] = [between(a, b), between(a, c)];
    add(above === 1, [a, p, q]);
    add(above !== 1, [p, b, c]);
    add(above !== 1, [p, c, q]);
  }
  addLowerSide(field, net, cornerOf, skins);
  return skins;
}

type Uv = [number, number];
/** A triangle laid flat, so its picture is not stretched however steep it is. */
function unfold(a: MATHS.Vector3, b: MATHS.Vector3, c: MATHS.Vector3): [Uv, Uv, Uv] {
  const [ab, ac] = [b.clone().sub(a), c.clone().sub(a)];
  const long = ab.length() || 1;
  const along = ac.dot(ab) / long;
  return [[0, 0], [long, 0], [along, Math.sqrt(Math.max(ac.lengthSq() - along * along, 0))]];
}
/** The picture on an upright side, above and below. A picture of the whole piece goes on over its edge, so the side has the colours of the edge. */
function sidesOf(a: Corner, b: Corner, bottom: number, isMixed: boolean): [readonly [Uv, Uv], readonly [Uv, Uv]] {
  const isAlongX = Math.abs(a.at.x - b.at.x) > Math.abs(a.at.z - b.at.z);
  if (isMixed) {
    const out = ({ at, uv: [u, v] }: Corner): Uv => (isAlongX ? [u, v - Math.sign(at.z) * (at.y - bottom)] : [u + Math.sign(at.x) * (at.y - bottom), v]);
    return [[a.uv, b.uv], [out(a), out(b)]];
  }
  const [s, t] = isAlongX ? [a.at.x, b.at.x] : [a.at.z, b.at.z];
  return [[[s, a.at.y], [t, b.at.y]], [[s, bottom], [t, bottom]]];
}

/** Closes the sheet: a tile has upright sides and a flat bottom, a patch a shallow bowl that starts at its rim. */
function addLowerSide(field: Field, { columns, rows, triangles }: Net, cornerOf: (point: number) => Corner, skins: readonly [Skin, Skin]): void {
  const { isPatch, isMixed } = field.settings;
  const [mx, mz] = isPatch ? field.middle : [0, 0];
  const bottom = bottomOf(field.settings);
  const middle = new MATHS.Vector3(mx, bottom, mz);
  const isTogether = (p: number, q: number) => {
    const [c0, c1, r0, r1] = [p % columns, q % columns, Math.floor(p / columns), Math.floor(q / columns)];
    return (c0 === c1 && (c0 === 0 || c0 === columns - 1)) || (r0 === r1 && (r0 === 0 || r0 === rows - 1));
  };
  for (let i = 0; i < triangles.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [from, to] = [triangles[i + k]!, triangles[i + ((k + 1) % 3)]!];
      if (!isTogether(from, to)) continue;
      const [a, b] = [cornerOf(from), cornerOf(to)];
      const skin = skins[a.side + b.side > 0 ? 1 : 0];
      const dark: Tint = [a.tint[0] * 0.8, a.tint[1] * 0.8, a.tint[2] * 0.8];
      const tints = [dark, dark, dark];
      if (isPatch) {
        skin.triangle([middle, b.at, a.at], unfold(middle, b.at, a.at), { tints });
        continue;
      }
      const [p, q] = [a.at.clone().setY(bottom), b.at.clone().setY(bottom)];
      const [top, low] = sidesOf(a, b, bottom, isMixed);
      skin.triangle([a.at, p, q], [top[0], low[0], low[1]], { tints });
      skin.triangle([a.at, q, b.at], [top[0], low[1], top[1]], { tints });
      skin.triangle([middle, q, p], [flat(middle), flat(q), flat(p)], { tints });
    }
  }
}
