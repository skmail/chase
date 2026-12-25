/** The wooden body: one surface that runs from the cut down the trunk, spreads into the roots and goes into the ground. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import { clamp, createField, lerp, smooth, type Bunches, type Field, type Grid } from "./sheet.ts";

export interface Shape {
  height: number; width: number; oval: number; lumps: number;
  roots: number; rootLength: number; rootThick: number; flare: number; fork: number; wander: number;
  tilt: number; hinge: number; wedge: number; broken: number; hollow: number; hollowDepth: number; breach: number; cracks: number;
  barkThick: number;
}
interface Root {
  angle: number; from: number; to: number; strong: number; length: number; bend: number; fork: number; split: number; weak: number;
}
export interface Plan {
  shape: Shape;
  /** Mean radius of the wood. */
  R: number;
  roots: Root[];
  /** Height where the trunk begins to open into roots, and the lowest place of the cut. */
  spread: number;
  low: number;
  /** The middle of the year rings. */
  pith: MATHS.Vector3;
  front: number;
  field: Field;
  radius(angle: number, height: number): number;
  /** Height of the cut over a point of the ground. */
  top(x: number, z: number): number;
  /** The bark ends a little under the cut. */
  ragged(angle: number): number;
}

const TURN = Math.PI * 2;
/** The ridge of an axe cut is this far behind the middle of the rings, in radii. */
const WEDGE = 0.14;

function rootsOf(s: Shape, rng: Rng): Root[] {
  const count = Math.max(3, Math.round(s.roots));
  const start = rng.range(0, TURN);
  const angles = Array.from({ length: count }, (_, i) => start + ((i + rng.range(-0.2, 0.2)) / count) * TURN);
  return angles.map((angle, i) => {
    const before = i === 0 ? angles[count - 1]! - TURN : angles[i - 1]!;
    const after = i === count - 1 ? angles[0]! + TURN : angles[i + 1]!;
    const strong = rng.range(0.75, 1.2);
    return {
      angle, from: (before + angle) / 2, to: (angle + after) / 2, strong,
      length: s.rootLength * s.width * strong * rng.range(0.7, 1.15), bend: rng.range(-1, 1),
      fork: clamp((s.fork * 1.3 - rng.range(0.05, 1)) * 4), split: rng.range(0.22, 0.4), weak: rng.range(-1, 1),
    };
  });
}

/** Each blow of the axe leaves a flat place and a short steep one. */
function terrace(v: number, step: number): number {
  const [at, part] = [Math.floor(v / step), (((v / step) % 1) + 1) % 1];
  return (at + (part < 0.78 ? part * 0.62 : 0.4836 + ((part - 0.78) / 0.22) * 0.5164)) * step;
}

export function planOf(s: Shape, rng: Rng): Plan {
  const R = s.width / 2 - s.barkThick;
  const field = createField(rng.int(1, 1e6));
  const hasRoots = s.rootLength > 0.05;
  const roots = hasRoots ? rootsOf(s, rng.fork("roots")) : [];
  const spread = hasRoots ? Math.min(s.height * 0.54, s.width * (0.18 + s.flare * 0.62)) : 0;
  const low = hasRoots ? Math.max(spread + Math.max(s.height * 0.16, 0.05), s.height * 0.4) : s.height * 0.4;
  const [turn, front, side] = [rng.range(0, TURN), 0.85 + rng.range(-0.35, 0.35), rng.range(0, TURN)];
  const pith = new MATHS.Vector3(Math.cos(side), 0, Math.sin(side)).multiplyScalar(R * 0.17);
  const breachAt = front + rng.range(-0.5, 0.5);

  const radius = (angle: number, height: number) => {
    const [x, z] = [Math.cos(angle), Math.sin(angle)];
    let ridge = 0;
    for (const root of roots) {
      const away = Math.abs(((((angle - root.angle) % TURN) + TURN * 1.5) % TURN) - Math.PI);
      const wide = (root.to - root.from) / 2;
      if (away < wide) ridge = Math.cos((away / wide) * Math.PI * 0.5) ** 2 * root.strong - 0.4;
    }
    const down = 1 - clamp(height / s.height);
    const soft = field(x * 1.1, height * 1.1, z * 1.1) * 0.1 + field(x * 2.6 + 9, height * 3, z * 2.6) * 0.035;
    return R * (1 + s.oval * 0.16 * Math.cos(2 * (angle - turn)) + s.lumps * soft + ridge * s.flare * (0.05 + 0.24 * down * down) + down * down * (roots.length ? 0.1 : 0.03));
  };
  const top = (x: number, z: number) => {
    const f = (x * Math.cos(front) + z * Math.sin(front)) / R;
    let y = s.height - s.tilt * 0.42 * R * (f + 1);
    if (f > 0.35) y -= s.hinge * R * (0.16 + (f - 0.35) * 0.3);
    const away = Math.abs(f - wedgeLine);
    const chip = field(x * 9, 3, z * 9) * 0.12 * Math.min(away * 3, 1);
    y -= s.wedge * R * 1.05 * Math.max(terrace(away + chip * 0.7, 0.3), 0);
    if (s.broken > 0) {
      const slab = field((x / R) * 1.5 + 4, 7, (z / R) * 1.5) * 0.55 + 0.42 + f * 0.24;
      const fibre = field(x * 26, 1, z * 26) * 0.17;
      y -= s.broken * s.height * 0.62 * clamp(slab + fibre, 0, 1.1);
    }
    if (s.breach > 0) {
      const angle = Math.atan2(z, x);
      const away = Math.abs(((((angle - breachAt) % TURN) + TURN * 1.5) % TURN) - Math.PI) + field(x * 7, 0, z * 7) * 0.12;
      y -= s.breach * (s.height - low) * (1 - smooth(0.1, 0.45 + s.breach * 0.75, away));
    }
    y -= s.hollow * 0.1 * R * clamp(field(x * 6, 5, z * 6) + 0.4);
    return clamp(y, low, s.height);
  };
  const pithFront = (pith.x * Math.cos(front) + pith.z * Math.sin(front)) / R;
  const wedgeLine = pithFront - WEDGE;
  const ragged = (angle: number) => {
    const r = radius(angle, s.height);
    const room = top(Math.cos(angle) * r, Math.sin(angle) * r) - spread - s.barkThick * 0.45 - Math.max(s.height * 0.07, 0.02);
    return Math.min(0.002 + (0.012 * s.cracks + s.broken * s.height * 0.16 + s.hollow * 0.03) * clamp(field(Math.cos(angle) * 4, 2, Math.sin(angle) * 4) + 0.35), Math.max(room, 0.001));
  };
  return { shape: s, R, roots, spread, low, pith, front, field, radius, top, ragged };
}

/** Where a straight step of the cut runs, in radii towards the front. */
export function stepOf({ shape: s, pith, front, R }: Plan): number | null {
  if (s.hollow > 0.05) return null;
  if (s.hinge > 0.03) return 0.35;
  return s.wedge > 0.03 ? (pith.x * Math.cos(front) + pith.z * Math.sin(front)) / R - WEDGE : null;
}

export function rimAt(plan: Plan, angle: number): number {
  const high = plan.radius(angle, plan.shape.height);
  const r = plan.radius(angle, plan.top(Math.cos(angle) * high, Math.sin(angle) * high));
  return plan.top(Math.cos(angle) * r, Math.sin(angle) * r);
}

const on = (angle: number, radius: number, y: number) => new MATHS.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);

/** An arch over the ground from one foot to the other. */
function arch(left: MATHS.Vector3, right: MATHS.Vector3, top: MATHS.Vector3, q: number): MATHS.Vector3 {
  const s = Math.sin((q * Math.PI) / 2);
  const c = Math.max(Math.cos((q * Math.PI) / 2), 0) ** 0.9;
  const middle = left.clone().add(right).multiplyScalar(0.5);
  return left.clone().lerp(right, (1 + s) / 2).addScaledVector(top.clone().sub(middle), c);
}

const FOOT = -0.04;

/** One root from the trunk to its tip. Returns the point at `q` across it, -1 to 1, for each row. */
function rootRows(plan: Plan, root: Root, open: number, rows: number, inner: number, angleAt: (q: number) => number): ((q: number) => MATHS.Vector3)[] {
  const { shape: s, spread, R, field } = plan;
  const foot = plan.radius(root.angle, 0);
  const tall = Math.min(R * 0.34 * s.rootThick * root.strong, spread * 0.6);
  // Few roots are wider, or the bark would become very narrow on them.
  const broad = Math.max(tall, (root.to - root.from) * R * 0.16);
  const out = Math.min(spread * 0.75, root.length * 0.45);
  const [left, right] = [root.from, root.to].map((angle) => (y: number, e: number) => on(angle, plan.radius(angle, Math.max(y, 0)) * (1 + 0.05 * e), y)) as [(y: number, e: number) => MATHS.Vector3, (y: number, e: number) => MATHS.Vector3];
  const made: ((q: number) => MATHS.Vector3)[] = [];
  for (let j = 1; j <= open; j++) {
    const e = j / open;
    const bend = e * (Math.PI / 2);
    const y = lerp(spread, FOOT, e);
    const top = on(root.angle, lerp(plan.radius(root.angle, spread), foot, e * 0.5) + out * (1 - Math.cos(bend)), tall + (spread - tall) * (1 - Math.sin(bend)));
    const [a, b, blend] = [left(y, e), right(y, e), smooth(0, 1, e)];
    made.push((q) => {
      const angle = angleAt(q);
      const h = Math.max(y, 0);
      return on(angle, plan.radius(angle, h), y).lerp(arch(a, b, top, q), blend);
    });
  }
  const at = on(root.angle, lerp(plan.radius(root.angle, spread), foot, 0.5) + out, 0);
  const [a0, b0] = [left(FOOT, 1), right(FOOT, 1)];
  const far = Math.max(root.length - out, root.length * 0.4);
  for (let j = 1; j <= rows; j++) {
    const d = j / rows;
    const heading = root.angle + s.wander * (root.bend * d * 0.9 + field(d * 2.4, root.angle * 7, 1) * 0.9 * Math.min(d * 3, 1));
    const ahead = new MATHS.Vector3(Math.cos(heading), 0, Math.sin(heading));
    const across = new MATHS.Vector3(-ahead.z, 0, ahead.x);
    at.addScaledVector(ahead, far / rows);
    const lump = 1 + field(d * 4, root.angle * 3, 8) * 0.22 * Math.min(d * 4, 1);
    const [high, half] = [tall * lerp((1 - d) ** 0.8, (1 - d) ** 1.5, 0.45) * lump, broad * lerp(1, 0.12, d ** 0.62) * lump + 0.004];
    const sink = 0.022 * d ** 2;
    const free = smooth(0, 0.3, d);
    const middle = at.clone();
    const point = (side: number, y: number) => middle.clone().addScaledVector(across, side).setY(y);
    const [a, b, top] = [a0.clone().lerp(point(-half, FOOT), free), b0.clone().lerp(point(half, FOOT), free), point(0, high - sink)];
    const parted = smooth(root.split, root.split + 0.25, d) * root.fork;
    const gap = Math.max(d - root.split, 0) * far * 0.36;
    made.push((q) => {
      const whole = arch(a, b, top, q);
      if (parted === 0) return whole;
      const side = q < 0 ? -1 : 1;
      // The column between the two arms stays under the ground, and its neighbours are their inner feet.
      if (Math.abs(q) < inner * 0.5) return whole.lerp(point(0, FOOT - 0.02), parted);
      const part = side * (clamp((Math.abs(q) - inner) / (1 - inner)) * 2 - 1);
      const small = 1 - Math.max(side * root.weak, 0) * 0.45 * parted;
      const [c, w] = [side * (gap + half * 0.42), half * 0.74 * small];
      return whole.lerp(arch(point(c - w, FOOT), point(c + w, FOOT), point(c, high * 0.9 * small - sink - (1 - small) * 0.02), part), parted);
    });
  }
  return made;
}

export interface Body {
  grid: Grid;
  angles: number[];
  /** Rows of the upright trunk. What follows are roots. */
  trunkRows: number;
  /** Columns of each root, and the row where the roots part. */
  bunches: Bunches | undefined;
}

export function bodyOf(plan: Plan, detail: number): Body {
  const { roots, spread, shape: s } = plan;
  const total = Math.round(lerp(14, 168, detail ** 1.4));
  const each = roots.length ? Math.max(6, Math.round(total / roots.length / 2) * 2) : total;
  const sectors = roots.length ? roots : [{ angle: Math.PI, from: 0, to: TURN }];
  const angles = sectors.flatMap(({ from, angle, to }) => Array.from({ length: each }, (_, k) => {
    const q = (2 * k) / each - 1;
    return q < 0 ? lerp(from, angle, q + 1) : lerp(angle, to, q);
  }));
  const rows = Math.max(4, Math.round(lerp(3, 30, detail ** 1.4) * clamp(((s.height - spread) / s.height) * 1.6, 0.4, 1)));
  const end = roots.length ? spread : -0.004;
  let bunches: Bunches | undefined;
  const grid: Grid = Array.from({ length: rows + 1 }, (_, j) => angles.map((angle) => {
    const from = rimAt(plan, angle) - plan.ragged(angle) - s.barkThick * 0.45;
    const y = lerp(from, end, j / rows);
    return on(angle, plan.radius(angle, y), y);
  }));
  if (roots.length) {
    const [open, long] = [Math.round(lerp(4, 18, detail ** 1.4)), Math.round(lerp(5, 34, detail ** 1.4))];
    bunches = { each, from: rows + open };
    const made = roots.map((root) => rootRows(plan, root, open, long, 1.998 / (each - 2), (q) => (q < 0 ? lerp(root.from, root.angle, q + 1) : lerp(root.angle, root.to, q))));
    for (let j = 0; j < open + long; j++) {
      grid.push(roots.flatMap((root, i) => Array.from({ length: each }, (_, k) => {
        // Two roots share one column. After they part it stays under the ground between them.
        if (k === 0) return j < open ? made[i]![j]!(-1) : on(root.from, plan.radius(root.from, 0) * 1.08, FOOT - 0.02);
        const q = (2 * k) / each - 1;
        return made[i]![j]!(lerp(q, clamp((q * each) / (each - 2), -1, 1), j < open ? smooth(0, 1, (j + 1) / open) : 1));
      })));
    }
  }
  return { grid, angles, trunkRows: rows, bunches };
}
