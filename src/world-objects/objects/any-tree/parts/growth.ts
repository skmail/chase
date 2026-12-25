import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Genes } from "./genes.ts";

export interface Limb {
  path: MATHS.Vector3[];
  radii: number[];
  /** 0 trunk, 1 branch, 2 and up side branches, -1 root. */
  order: number;
  /** Carries leaves along its length. */
  leafy: boolean;
  /** The limb that carries it. */
  parent?: Limb;
}
export interface Tree {
  limbs: Limb[];
}

const UP = new MATHS.Vector3(0, 1, 0);
const GOLDEN = 2.39996;
/** Metres. A thinner twig cannot be seen and has triangles without an area. */
const THINNEST = 0.0005;
export const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Half the width of the crown at a height, both as a part of the largest: a cone, an egg, a ball or a table. */
function crownAt(g: Genes, t: number): number {
  const peak = clamp(g.peak, 0.02, 0.95);
  if (t < peak) return lerp(0.42, 1, Math.sqrt(clamp(t / peak, 0, 1)));
  const s = clamp((t - peak) / (1 - peak), 0, 1);
  return (1 - s ** 2 ** (g.flat * 4)) ** Math.max(1 - g.flat, 0.25);
}

/** A place that is pushed out of the free room, and the way out. */
interface Way {
  point: MATHS.Vector3;
  normal: MATHS.Vector3;
}
/** Where a limb ends up when it may not enter the room: a box with very round edges. */
function leaveRoom(g: Genes, p: MATHS.Vector3, margin: number): Way | null {
  if (g.room < 0.05) return null;
  const middle = new MATHS.Vector3(g.roomX, (g.roomFrom + g.roomTo) / 2, g.roomZ);
  const [wide, high] = [g.room + margin, Math.max(g.roomTo - g.roomFrom, 0.2) / 2 + margin];
  const from = p.clone().sub(middle);
  const flat = Math.hypot(from.x, from.z);
  const [q, w] = [flat / wide, from.y / high];
  const inside = q ** 4 + w ** 4;
  if (inside >= 1) return null;
  const normal = new MATHS.Vector3((from.x / (flat || 1)) * (q ** 3 / wide), w ** 3 / high, (from.z / (flat || 1)) * (q ** 3 / wide));
  if (normal.lengthSq() < 1e-12) normal.set(0, 1, 0);
  return { point: from.multiplyScalar(1 / Math.max(inside, 1e-4) ** 0.25).add(middle), normal: normal.normalize() };
}

interface Place {
  base: MATHS.Vector3;
  /** Lean away from the other stems. */
  outward: MATHS.Vector3;
  /** Height and crown width as a part of the whole tree. */
  scale: number;
  share: number;
}
interface Walk {
  length: number;
  /** Ends here: 1 is the outside of the crown. */
  limit: number;
  /** Turn up or down along the way, from 0 to 1. */
  turn: (t: number) => number;
  wander: number;
}

/** One stem with its own crown around it. */
class Stem {
  readonly limbs: Limb[] = [];
  private readonly trunk: Limb;
  private readonly height: number;
  private readonly foot: number;
  private readonly half: number;
  private readonly g: Genes;
  private readonly depth: number;

  constructor(g: Genes, depth: number, { base, outward, scale, share }: Place, rng: Rng) {
    this.g = g;
    this.depth = depth;
    this.height = g.height * scale;
    // With a room the crown starts above it, and only a few limbs start below.
    this.foot = g.room > 0.05 ? Math.min(g.roomTo + 0.15, this.height * 0.9) : this.height * g.clear;
    this.half = (g.height * g.width * share) / 2;
    this.trunk = this.growTrunk(base, outward, rng.fork("trunk"));
    this.limbs.push(this.trunk);
    this.growBoughs(rng.fork("boughs"));
  }

  private growTrunk(base: MATHS.Vector3, outward: MATHS.Vector3, rng: Rng): Limb {
    const { g, height } = this;
    const crown = this.foot / height;
    const top = Math.max(lerp(crown + 0.04, 1, g.room > 0.05 ? Math.max(g.leader, 0.4) : g.leader), 0.12) * height;
    const steps = 18;
    const phase = [rng.range(0, 6.3), rng.range(0, 6.3), rng.range(0, 6.3)] as const;
    const lean = new MATHS.Vector3(Math.cos(phase[2]), 0, Math.sin(phase[2])).multiplyScalar(g.lean).add(outward);
    const radius = g.height * g.girth * (0.75 + 0.25 * (height / g.height));
    // A trunk that goes through a room stays nearly straight.
    const bends = g.room > 0.05 ? Math.min(top * 0.018, 0.13) : top * 0.045;
    const path: MATHS.Vector3[] = [];
    const radii: number[] = [];
    for (let i = 0; i <= steps; i++) {
      // Close points at the foot, where the roots begin.
      const t = (i / steps) ** 1.3;
      const y = t * top;
      const free = Math.min(t * 3, 1) * g.crook * bends;
      const x = Math.sin(t * 5.5 + phase[0]) - Math.sin(phase[0]);
      const z = Math.sin(t * 4.3 + phase[1]) - Math.sin(phase[1]);
      // A leaning trunk turns back to the light.
      const away = (t - 0.35 * t * t) * top;
      path.push(new MATHS.Vector3(base.x + x * free + lean.x * away, y, base.z + z * free + lean.z * away));
      const taper = 1 - lerp(0.42, 0.95, g.leader) * t ** lerp(1, 0.85, g.leader);
      const belly = 1 + g.bottle * 1.3 * Math.sin(Math.PI * clamp(t * 1.05 + 0.05, 0, 1)) ** 0.8;
      radii.push(radius * taper * belly * (1 + g.flare * 0.9 * Math.exp(-y / (radius * 2.2))));
    }
    return { path, radii, order: 0, leafy: false };
  }

  /** The middle of the crown at a height: it follows the trunk, and goes on above it. */
  private axis(y: number): MATHS.Vector3 {
    const { path } = this.trunk;
    const i = path.findIndex((p) => p.y >= y);
    if (i < 0) return path.at(-1)!.clone().setY(y);
    if (i === 0) return path[0]!.clone().setY(y);
    const [a, b] = [path[i - 1]!, path[i]!];
    return a.clone().lerp(b, (y - a.y) / (b.y - a.y || 1));
  }

  private trunkRadius(y: number): number {
    const { path, radii } = this.trunk;
    const i = Math.max(path.findIndex((p) => p.y >= y), 1);
    return radii[i]!;
  }

  /** How far a point is out: 0 on the axis, 1 on the outside of the crown. */
  private outness(p: MATHS.Vector3): number {
    const middle = this.axis(p.y);
    const t = (p.y - this.foot) / (this.height - this.foot);
    if (t >= 1) return 2;
    // Next to the room the crown is as wide as the room and a little more.
    const beside = this.g.room > 0.05 && t < 0.15 ? Math.hypot(this.g.roomX, this.g.roomZ) + this.g.room + this.half * 0.3 : 0;
    return Math.hypot(p.x - middle.x, p.z - middle.z) / Math.max(this.half * crownAt(this.g, Math.max(t, 0)), beside, 1e-3);
  }

  /** Below the room only the heavy limbs grow, which start at the trunk, and nothing grows in front of its open side. */
  private isInTheWay(p: MATHS.Vector3, start: MATHS.Vector3): boolean {
    const { g } = this;
    if (g.room < 0.05 || p.y > g.roomTo - 0.2) return false;
    const [x, z] = [p.x - g.roomX, p.z - g.roomZ];
    if (z > g.room * 0.3 && Math.abs(x) < g.room * 0.3 + z * 0.55) return true;
    return p.y < g.roomFrom + 0.1 && Math.hypot(start.x, start.z) > this.trunk.radii[0]! + 0.3;
  }

  /** Walks until the crown ends. */
  private walk(start: MATHS.Vector3, direction: MATHS.Vector3, { length, limit, turn, wander }: Walk, rng: Rng): MATHS.Vector3[] {
    const steps = 9;
    const path = [start.clone()];
    const heading = direction.clone().normalize();
    const drift = new MATHS.Vector3(rng.range(-1, 1), rng.range(-0.5, 0.5), rng.range(-1, 1));
    for (let i = 1; i <= steps; i++) {
      if (i % 3 === 0) drift.set(rng.range(-1, 1), rng.range(-0.6, 0.6), rng.range(-1, 1));
      heading.addScaledVector(UP, turn(i / steps) / steps).addScaledVector(drift, wander / steps).normalize();
      let next = path.at(-1)!.clone().addScaledVector(heading, length / steps);
      const way = leaveRoom(this.g, next, 0.25);
      if (way) {
        next = way.point;
        heading.addScaledVector(way.normal, Math.max(-heading.dot(way.normal), 0)).normalize();
      }
      if (next.y < this.g.height * 0.03 || this.isInTheWay(next, path[0]!)) break;
      if (path.length > 2 && this.g.frond < 0.5 && this.outness(next) > limit) break;
      path.push(next);
    }
    return path;
  }

  /** Heavy limbs that leave the trunk under the room, go out below it and climb beside it. The side to +z stays open. */
  private growAround(count: number, rng: Rng): void {
    const { g } = this;
    const low = Math.min(this.height * g.clear, g.roomFrom - 0.5);
    for (let i = 0; i < count; i++) {
      const own = rng.fork(`around${i}`);
      const y = lerp(Math.max(low, 0.4), g.roomFrom - 0.35, (((i * 2) % count) + 0.5) / count);
      const turn = -Math.PI / 2 + lerp(-1.95, 1.95, i / (count - 1)) + own.range(-0.18, 0.18);
      const direction = new MATHS.Vector3(Math.cos(turn), 0.45, Math.sin(turn));
      const length = (g.room + Math.max(g.roomX * Math.cos(turn) + g.roomZ * Math.sin(turn), -g.room * 0.4)) * 1.2 + (g.roomTo - g.roomFrom) * own.range(0.65, 1.05);
      const path = this.walk(this.axis(y), direction, { length, limit: 9, turn: (t) => 0.2 + t * 1.9, wander: g.crook * 1.3 }, own);
      if (path.length < 3) continue;
      const limb = this.addLimb(path, this.trunkRadius(y) * own.range(0.4, 0.52), 0.25, 1);
      this.split(limb, length * 0.72, 2, own.fork("split"));
    }
  }

  private growBoughs(rng: Rng): void {
    const { g, height, foot } = this;
    const around = g.room > 0.05 ? clamp(Math.round(g.boughs * 0.25), 2, 5) : 0;
    if (around) this.growAround(around, rng.fork("around"));
    const count = Math.max(Math.round(g.boughs) - around, 3);
    const top = this.trunk.path.at(-1)!.y;
    const tiers = Math.max(Math.round(count / 5), 1);
    const reach = Math.hypot(this.half, (height - foot) * lerp(0.85, 0.12, g.leader)) * 1.15;
    const turnStart = rng.range(0, 6.3);
    for (let i = 0; i < count; i++) {
      const own = rng.fork(`bough${i}`);
      const u = (i + 0.5) / count;
      const tier = Math.floor(u * tiers);
      const place = lerp(u, (tier + 0.5) / tiers, g.whorl * 0.92);
      const y = lerp(foot, Math.max(top * 0.985, foot), place ** 0.92);
      const spiral = i * GOLDEN;
      const ring = ((i - (tier * count) / tiers) / (count / tiers)) * Math.PI * 2 + tier * 1.3;
      const turn = turnStart + (g.whorl > 0.5 ? ring : spiral) + own.range(-0.25, 0.25);
      // Without a leading trunk the middle branches stand up and fill the top of the crown.
      const steep = lerp(Math.sqrt(1 - (i + 1) / count) * 1.12 + 0.04, 1 - 0.4 * place, g.leader);
      const angle = MATHS.MathUtils.degToRad(g.angle * steep + own.range(-7, 7));
      const direction = new MATHS.Vector3(Math.cos(turn) * Math.sin(angle), Math.cos(angle), Math.sin(turn) * Math.sin(angle));
      const t = (y - foot) / Math.max(height - foot, 1e-3);
      const length = g.frond > 0.5 ? this.half * 1.15 : g.leader > 0.6 ? Math.min((this.half * crownAt(g, clamp(t, 0, 0.97))) / Math.max(Math.sin(angle), 0.3), reach * 1.4) * 1.25 : reach;
      if (length < g.height * 0.012) continue;
      const start = this.axis(y);
      const path = this.walk(start, direction, { length, limit: own.range(0.86, 1.06), turn: (s) => g.curve * 1.9 * (g.frond > 0.5 ? s * 1.6 : 1), wander: g.crook * 1.5 }, own);
      if (path.length < 3) continue;
      const thick = Math.min(this.trunkRadius(y) * lerp(0.66, 0.45, g.leader), length * lerp(0.035, 0.012, g.frond));
      const limb = this.addLimb(path, thick, lerp(0.22, 0.12, g.frond), 1);
      if (g.frond < 0.5) this.split(limb, length, 2, own.fork("split"));
      else limb.leafy = true;
    }
  }

  private addLimb(path: MATHS.Vector3[], radius: number, end: number, order: number, parent = this.trunk): Limb {
    const limb: Limb = { path, radii: path.map((_, i) => Math.max(radius * lerp(1, end, i / (path.length - 1)), THINNEST)), order, leafy: false, parent };
    this.limbs.push(limb);
    return limb;
  }

  /** Side branches along the outer part of a branch. The last ones carry the leaves. */
  private split(parent: Limb, length: number, order: number, rng: Rng): void {
    const { g } = this;
    const last = order >= this.depth;
    const count = Math.max(2, Math.round(g.forks * (order === 2 ? 1 : 0.7)));
    const flip = rng.range(0, 6.3);
    if (last) parent.leafy = true;
    for (let i = 0; i < count; i++) {
      const own = rng.fork(`twig${i}`);
      const t = lerp(order === 2 ? 0.24 : 0.15, 1, (i + own.range(0.2, 0.8)) / count);
      const at = t * (parent.path.length - 1);
      const [low, part] = [Math.min(Math.floor(at), parent.path.length - 2), at % 1];
      const [a, b] = [parent.path[low]!, parent.path[low + 1]!];
      const start = a.clone().lerp(b, at >= parent.path.length - 1 ? 1 : part);
      const along = b.clone().sub(a).normalize();
      const flatSide = along.clone().cross(UP);
      if (flatSide.lengthSq() < 1e-4) flatSide.set(1, 0, 0);
      flatSide.normalize().multiplyScalar(i % 2 ? 1 : -1);
      const free = flatSide.clone().applyAxisAngle(along, flip + i * GOLDEN);
      const side = free.lerp(flatSide, g.layers).normalize();
      const spread = own.range(0.6, 0.95);
      const direction = along.clone().multiplyScalar(Math.cos(spread)).addScaledVector(side, Math.sin(spread));
      direction.y += (1 - g.layers) * 0.25 * (1 - g.weep);
      const curtain = last ? g.weep : 0;
      const size = length * lerp(lerp(0.74, 0.62, g.leader), lerp(0.42, 0.3, g.leader), t) * own.range(0.75, 1.15) * (1 + curtain * 1.1);
      const path = this.walk(start, direction, { length: size, limit: own.range(0.98, 1.14), turn: (s) => curtain * -7 * s + g.curve * 0.5, wander: g.crook * 1.6 }, own);
      if (path.length < 3) continue;
      const radius = parent.radii[low]! * 0.62;
      const limb = this.addLimb(path, radius, 0.25, order, parent);
      if (last) limb.leafy = true;
      else this.split(limb, size, order + 1, own.fork("next"));
    }
  }
}

/** Roots that leave the trunk above the ground and bend down into it. */
function growStilts(g: Genes, trunk: Limb, rng: Rng): Limb[] {
  // One support root alone looks like an accident.
  const count = Math.max(4, Math.round(g.stilts * 13));
  const radius = trunk.radii[0]!;
  return Array.from({ length: count }, (_, i) => {
    const turn = i * GOLDEN + rng.range(-0.2, 0.2);
    const high = g.height * lerp(0.07, 0.24, (i + 0.5) / count) * rng.range(0.85, 1.15);
    const far = high * rng.range(0.95, 1.35);
    const start = trunk.path.find((p) => p.y >= high) ?? trunk.path[0]!;
    const path = Array.from({ length: 9 }, (__, k) => {
      const t = k / 8;
      return new MATHS.Vector3(start.x + Math.cos(turn) * far * Math.sin((t * Math.PI) / 2), high * Math.cos((t * Math.PI) / 2) ** 0.8 - t * g.height * 0.012, start.z + Math.sin(turn) * far * Math.sin((t * Math.PI) / 2));
    });
    return { path, radii: path.map((__, k) => radius * lerp(0.42, 0.26, k / 8)), order: -1, leafy: false, parent: trunk };
  });
}

/** `depth` is how often a branch divides. */
export function growTree(g: Genes, depth: number, rng: Rng): Tree {
  const stems = Math.round(g.stems);
  const limbs: Limb[] = [];
  for (let i = 0; i < stems; i++) {
    const own = rng.fork(`stem${i}`);
    const ring = Math.sqrt((i + (stems > 1 ? 0.5 : 0)) / stems);
    const turn = i * GOLDEN;
    const outward = new MATHS.Vector3(Math.cos(turn), 0, Math.sin(turn)).multiplyScalar(stems > 1 ? ring : 0);
    const base = outward.clone().multiplyScalar(g.height * Math.min(g.width * 0.12, g.girth * stems * 0.9));
    const scale = stems > 1 ? own.range(0.68, 1) : 1;
    const stem = new Stem(g, depth, { base, outward: outward.multiplyScalar(g.width * 0.28), scale, share: stems > 1 ? 1.3 / Math.sqrt(stems) : 1 }, own);
    limbs.push(...stem.limbs);
    if (g.stilts > 0.05) limbs.push(...growStilts(g, stem.limbs[0]!, own.fork("stilts")));
  }
  return { limbs };
}
