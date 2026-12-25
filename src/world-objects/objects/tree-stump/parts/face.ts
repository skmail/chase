/** The top of the stump: the cut with its rings, cracks and steps, the hollow, and the splinters that stand on it. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin } from "../../../kit/shape.ts";
import { rimAt, stepOf, type Plan } from "./form.ts";
import { addSheet, clamp, lerp, normalsOf, smooth, type Grid } from "./sheet.ts";

export interface FaceLook {
  detail: number;
  /** 0 fresh and pale, 1 grey and dark. */
  age: number;
  /** Side of the tile with the rings. */
  metres: number;
}
interface Column { angle: number; crack: number; from: number; wide: number }

const TURN = Math.PI * 2;

function columnsOf(cracks: number, detail: number, rng: Rng): Column[] {
  const count = Math.round(lerp(14, 150, detail ** 1.4));
  const columns: Column[] = Array.from({ length: count }, (_, i) => ({ angle: (i / count) * TURN, crack: 0, from: 1, wide: 0 }));
  if (cracks < 0.03 || detail < 0.35) return columns;
  const many = 2 + Math.round(cracks * 6);
  const start = rng.range(0, TURN);
  for (let i = 0; i < many; i++) {
    const angle = (start + ((i + rng.range(-0.3, 0.3)) / many) * TURN) % TURN;
    const strong = (i === 0 ? 1.5 : rng.range(0.35, 0.9)) * (0.35 + cracks * 0.65);
    const wide = 0.011 + 0.022 * strong;
    for (let k = columns.length - 1; k >= 0; k--) {
      const away = Math.abs(((((columns[k]!.angle - angle) % TURN) + TURN * 1.5) % TURN) - Math.PI);
      if (away < wide * 1.35) columns.splice(k, 1);
    }
    const from = rng.range(0.1, 0.45) * (i === 0 ? 0.4 : 1);
    for (const side of [-1, 0, 1]) columns.push({ angle: (angle + side * wide + TURN) % TURN, crack: side === 0 ? strong : 0, from, wide });
  }
  return columns.toSorted((a, b) => a.angle - b.angle);
}

/** Rows from the rim to the middle. `reach` is the share of the way from the middle to the rim, or to the edge of the hollow. */
interface Ring { reach: number; drop: number; inside: boolean }
function ringsOf(isHollow: boolean, detail: number): Ring[] {
  const n = (count: number) => Math.max(2, Math.round(count * lerp(0.22, 1, detail ** 1.4)));
  const all = n(26);
  if (!isHollow) return Array.from({ length: all }, (_, i) => ({ reach: 1 - (i + 1) / (all + 0.35), drop: 0, inside: false }));
  const [face, wall, floor] = [n(9), n(15), n(6)];
  return [
    ...Array.from({ length: face }, (_, i) => ({ reach: 1 - (i + 1) / face, drop: 0, inside: false })),
    ...Array.from({ length: wall }, (_, i) => ({ reach: 1 - 0.18 * ((i + 1) / wall) ** 1.5, drop: Math.min((i + 0.6) / (wall - 0.4), 1), inside: true })),
    ...Array.from({ length: floor }, (_, i) => ({ reach: 0.82 * (1 - (i + 1) / (floor + 0.3)), drop: 1, inside: true })),
  ];
}

/** Returns the grid of the cut, for the moss that lies on it. */
export function addFace(cut: Skin, fibre: Skin, plan: Plan, { detail, age, metres }: FaceLook, rng: Rng): Grid {
  const { shape: s, R, pith, field, front } = plan;
  const columns = columnsOf(s.cracks, detail, rng.fork("cracks"));
  const hollow = s.hollow > 0.05 ? lerp(0.25, 0.86, s.hollow) : 0;
  const rings = ringsOf(hollow > 0, detail);
  const step = stepOf(plan);
  const inner = Math.round(rings.length * 0.45);
  const forward = (p: MATHS.Vector3) => (p.x * Math.cos(front) + p.z * Math.sin(front)) / R;
  const [bottom, turn] = [s.height * lerp(0.55, 0.08, s.hollowDepth), rng.range(0, TURN)];
  const dark: number[][] = [];
  const grid: Grid = [];
  const reaches: number[][] = [];
  const add = (made: { p: MATHS.Vector3; dark: number; reach: number }[]) => {
    grid.push(made.map(({ p }) => p));
    dark.push(made.map((one) => one.dark));
    reaches.push(made.map(({ reach }) => reach));
  };
  const rims = columns.map(({ angle }) => {
    const y = rimAt(plan, angle);
    const r = plan.radius(angle, y);
    return { p: new MATHS.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r), out: new MATHS.Vector3(Math.cos(angle), 0, Math.sin(angle)) };
  });
  const depthOf = ({ crack, from }: Column, reach: number) => crack * smooth(from, 0.75, reach) * Math.min(R * 0.16, 0.05);
  const below = rims.map((_, c) => plan.ragged(columns[c]!.angle) + s.barkThick * 0.45);
  // The side of the wood behind the edge of the bark, then the rubbed edge of the cut.
  for (const [out, down, share] of [[-0.022, 0.05, 1], [0.0012, -0.004, 1], [-0.0005, 0.006, 0], [-0.0035, 0.0015, 0], [-0.009, 0, 0]] as const) {
    add(rims.map(({ p, out: away }, c) => ({
      p: p.clone().addScaledVector(away, out).setY(p.y - (share ? Math.max(below[c]! + down, 0.009) : down) - depthOf(columns[c]!, 1)),
      dark: columns[c]!.crack ? 0.45 : share ? 0.86 : 0.95, reach: 1 + out / R,
    })));
  }
  rings.forEach(({ reach: even, drop, inside }, k) => add(rims.map(({ p: rim }, c) => {
    const column = columns[c]!;
    let reach = even * (1 - 0.01 / R);
    if (step !== null) {
      const [at, end] = [forward(pith), forward(rim)];
      const most = 0.97 - 0.014 / R;
      const cross = Math.abs(end - at) < 1e-6 ? 2 : (step - at) / (end - at);
      const line = cross > 0.05 && cross < most ? cross : most;
      const last = rings.length - 1;
      reach = k < inner ? lerp(1 - 0.014 / R, line + 0.004, k / (inner - 1)) : lerp(line - 0.004, rings[last]!.reach, (k - inner) / (last - inner));
    }
    if (hollow) {
      const start = 1 - 0.01 / R;
      const edge = Math.min(hollow * (1 + field(Math.cos(column.angle) * 1.8, drop * 1.5, Math.sin(column.angle) * 1.8) * 0.22), start - 0.06);
      reach = inside ? edge * even : lerp(edge, start, even);
    }
    const p = new MATHS.Vector3(lerp(pith.x, rim.x, reach), 0, lerp(pith.z, rim.z, reach));
    const depth = depthOf(column, reach) * (1 - drop);
    const y = plan.top(p.x, p.z);
    const floor = Math.min(bottom + field(p.x * 8, 2, p.z * 8) * 0.03, y - 0.02);
    p.y = lerp(y + field(p.x * 5, 9, p.z * 5) * 0.004 - depth, floor, drop);
    return { p, dark: (column.crack ? lerp(1, 0.36, Math.min(depth / 0.008, 1)) : 1) * lerp(1, 0.3, smooth(0, 0.75, drop)), reach };
  })));
  const normals = normalsOf(grid, true, true);
  const grey = (light: number): [number, number, number] => [light * lerp(1, 0.7, age), light * lerp(1, 0.77, age), light * lerp(1, 0.92, age)];
  // Steep places are a little darker, so steps and chips show in soft light.
  const tint = (p: MATHS.Vector3, r: number, c: number) => grey(dark[r]![c]! * (r < 4 ? 1 : lerp(0.7, 1, smooth(0.4, 0.86, normals[r]![c]!.y))) * (1 + field(p.x * 7, p.y * 3, p.z * 7) * 0.06));
  const facing = (r: number, c: number) => {
    const next = (c + 1) % columns.length;
    return grid[r + 1]![next]!.clone().sub(grid[r]![c]!).cross(grid[r + 1]![c]!.clone().sub(grid[r]![next]!)).normalize();
  };
  // An axe cuts across the fibres on a slope, so rings still show there.
  const flattest = s.wedge > 0.03 && step !== null ? 0.25 : 0.62;
  const steep = (r: number, c: number) => {
    if (r < 2) return true;
    const next = (c + 1) % columns.length;
    if (s.broken > 0.1 && Math.max(...[[r, c], [r, next], [r + 1, c], [r + 1, next]].map(([row, column]) => grid[row!]![column!]!.y)) - Math.min(...[[r, c], [r, next], [r + 1, c], [r + 1, next]].map(([row, column]) => grid[row!]![column!]!.y)) > 0.008) return true;
    return Math.abs(facing(r, c).y) < flattest;
  };
  addSheet(cut, grid, {
    wrap: true, flip: true, normals, tint, keep: (r, c) => !steep(r, c),
    uv: (r, c) => {
      const p = grid[r]![c % columns.length]!;
      if (s.broken > 0.1) return [metres / 2 + p.x - pith.x, metres / 2 + p.z - pith.z];
      const column = columns[c % columns.length]!;
      const reach = reaches[r]![c % columns.length]! * R;
      return [metres / 2 + Math.cos(column.angle + turn) * reach, metres / 2 + Math.sin(column.angle + turn) * reach];
    },
  });
  const warm = (p: MATHS.Vector3, r: number, c: number): [number, number, number] => {
    const [red, green, blue] = tint(p, r, c);
    return [red * 0.98, green * 0.95, blue * 0.92];
  };
  addSheet(fibre, grid, { wrap: true, flip: true, normals, tint: warm, keep: steep, uv: (r, c, faceRow, faceColumn) => {
    // Seen from the side where the face looks to, so the fibres run upwards on every side of a step.
    const [p, n] = [grid[r]![c % columns.length]!, facing(faceRow, faceColumn)];
    return Math.abs(n.x) > Math.abs(n.z) ? [p.z, p.y + p.x * 0.5] : [p.x + 0.2, p.y + p.z * 0.5];
  } });
  // Moss does not reach the dark bottom of the hollow.
  return hollow ? grid.slice(5, 5 + rings.findIndex(({ drop }) => drop >= 0.8)) : grid.slice(5);
}

/** Torn wood: thin slabs that end in one or two points. They start deep inside the stump. */
export function addSplinters(fibre: Skin, plan: Plan, amount: number, age: number, detail: number, rng: Rng): void {
  const { shape: s, R, pith, front } = plan;
  const step = stepOf(plan);
  const isHinge = step !== null && s.hinge > 0.03;
  const place = (along: number, forward: number) => new MATHS.Vector3(Math.cos(front) * forward - Math.sin(front) * along, 0, Math.sin(front) * forward + Math.cos(front) * along).multiplyScalar(R);
  const spots: { p: MATHS.Vector3; long: number; wide: number; facing: number }[] = [];
  const hollow = s.hollow > 0.05 ? lerp(0.25, 0.86, s.hollow) * 1.12 : 0;
  if (isHinge) {
    const many = Math.round(lerp(5, 20, detail) * (0.4 + s.hinge * 0.6));
    for (let i = 0; i < many; i++) {
      const along = lerp(-0.86, 0.86, (i + rng.range(0.1, 0.9)) / many);
      spots.push({ p: place(along, step + rng.range(-0.006, 0.006)), long: R * (0.04 + 0.2 * rng.range(0, 1) ** 2) * (0.4 + amount * 1.2), wide: ((R * 1.7) / many) * rng.range(0.8, 2), facing: front });
    }
  }
  const free = Math.round(lerp(8, 70, detail) * amount * s.broken * clamp(s.height / s.width));
  for (let i = 0; i < free; i++) {
    const angle = rng.range(0, TURN);
    const reach = lerp(Math.max(hollow, 0.12), 0.93, Math.sqrt(rng.range(0, 1)));
    const r = plan.radius(angle, s.height) * reach;
    const p = new MATHS.Vector3(lerp(pith.x, Math.cos(angle) * r, 0.9), 0, lerp(pith.z, Math.sin(angle) * r, 0.9));
    spots.push({ p, long: s.height * lerp(0.05, 0.42, rng.range(0, 1) ** 2.2) * (0.35 + amount * 0.65) * (0.35 + s.broken * 0.65), wide: R * rng.range(0.08, 0.26), facing: angle + rng.range(-0.5, 0.5) });
  }
  for (const { p, long, wide: most, facing } of spots) {
    const wide = Math.min(most, long * 0.6 + 0.004);
    p.y = plan.top(p.x, p.z);
    const down = Math.min(rng.range(0.03, 0.06), s.height * 0.12);
    const out = new MATHS.Vector3(Math.cos(facing), 0, Math.sin(facing));
    const lean = rng.range(-0.05, 0.16);
    const path = Array.from({ length: 7 }, (_, i) => {
      const t = i / 6;
      return p.clone().addScaledVector(out, lean * long * t * t).setY(p.y - down + (long + down) * t);
    });
    const [flat, bite, tone] = [rng.range(0.22, 0.4), rng.range(-0.5, 0.5), rng.range(0.86, 1.06)];
    const light = [tone * lerp(1, 0.74, age), tone * lerp(0.96, 0.75, age), tone * lerp(0.9, 0.82, age)] as const;
    fibre.tube(path, (t) => (wide / 2) * (1 - clamp(t - 0.3) ** 2 * 1.9) + 0.0006, {
      sides: detail > 0.5 ? 10 : 5, up: out, crease: 50, ends: [false, true], tint: () => light, shift: [rng.range(0, 0.5), rng.range(0, 0.5)],
      shape: (t, angle) => 1 / Math.hypot(Math.cos(angle), Math.sin(angle) / flat) * (1 + 0.2 * Math.sin(angle * 3 + bite * 9 + t * 5)),
    });
  }
}
