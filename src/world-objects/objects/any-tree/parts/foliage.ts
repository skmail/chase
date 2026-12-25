import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Genes } from "./genes.ts";
import { clamp, lerp, type Limb } from "./growth.ts";
import type { Mesh } from "./mesh.ts";

const UP = new MATHS.Vector3(0, 1, 0);

interface Blade {
  base: MATHS.Vector3;
  along: MATHS.Vector3;
  face: MATHS.Vector3;
  length: number;
  width: number;
  /** How far the tip hangs, as a part of the length. */
  hang: number;
  round: MATHS.Vector3;
  light: number;
  warm: number;
}

/** A leaf folded along its middle: two faces on each side. */
function addBlade({ base, along, face, length, width, hang, round, light, warm }: Blade, out: Mesh): void {
  const across = along.clone().cross(face).normalize();
  const up = across.clone().cross(along).normalize();
  const at = (x: number, y: number, z: number) => base.clone().addScaledVector(across, x * width).addScaledVector(along, y * length).addScaledVector(up, z * length);
  const [foot, rib, tip] = [at(0, 0, 0), at(0, 0.5, -hang * 0.25), at(0, 1, -hang)];
  for (const s of [1, -1]) {
    const edge = at(s * 0.5, 0.45, (0.25 * width) / length - hang * 0.2);
    const n = edge.clone().sub(foot).cross(rib.clone().sub(foot)).multiplyScalar(s).normalize().lerp(round, 0.6).normalize();
    for (const [a, b, c] of [[foot, edge, rib], [rib, edge, tip]] as const) {
      const corners = s > 0 ? [a, b, c] : [a, c, b];
      for (const p of corners) {
        const [x, y] = p === foot ? [0, 0] : p === tip ? [0, 1] : p === rib ? [0, 0.5] : [s * 0.5, 0.45];
        out.corner(p, n, x * width, y * length, light, warm);
      }
    }
  }
}

/** Two rows of narrow leaflets along the middle rib. */
function addFrond(limb: Limb, g: Genes, pairs: number, rng: Rng, out: Mesh): void {
  const last = limb.path.length - 1;
  for (let i = 0; i < pairs; i++) {
    const t = lerp(0.12, 1, (i + 0.5) / pairs);
    const low = Math.min(Math.floor(t * last), last - 1);
    const [a, b] = [limb.path[low]!, limb.path[low + 1]!];
    const start = a.clone().lerp(b, t * last - low);
    const along = b.clone().sub(a).normalize();
    const side = along.clone().cross(UP).normalize();
    const size = g.leaf * Math.sin(Math.PI * lerp(0.12, 0.9, t)) ** 0.7;
    for (const s of [1, -1]) {
      const direction = along.clone().multiplyScalar(lerp(0.35, 1.2, t)).addScaledVector(side, s).addScaledVector(UP, rng.range(-0.35, 0.05)).normalize();
      addBlade({ base: start, along: direction, face: UP, length: size * rng.range(0.9, 1.1), width: Math.max(size * g.leafWidth, 0.02), hang: 0.35, round: UP, light: rng.range(0.82, 1.1), warm: rng.range(0.94, 1.08) }, out);
    }
  }
}

/** Leaves and flowers on the last branches. `most` is the number of triangles that the style can afford. */
export function addFoliage(limbs: readonly Limb[], g: Genes, most: number, rng: Rng, leaves: Mesh, flowers: Mesh): void {
  if (g.cover < 0.02) return;
  const carriers = limbs.filter(({ leafy }) => leafy);
  if (carriers.length === 0) return;
  if (g.frond > 0.5) {
    const pairs = clamp(Math.floor(most / carriers.length / 8), 4, 34);
    carriers.forEach((limb, i) => addFrond(limb, g, pairs, rng.fork(`frond${i}`), leaves));
    return;
  }
  const lengths = carriers.map(({ path }) => path.reduce((sum, p, i) => sum + (i ? p.distanceTo(path[i - 1]!) : 0), 0));
  const total = lengths.reduce((a, b) => a + b, 0);
  const crown = Math.PI * g.height * g.width * g.height * (1 - g.clear);
  const wanted = g.cover * crown * 1.7;
  const ratio = Math.max(g.leafWidth, 0.1);
  const single = g.leaf * g.leaf * ratio * 0.5;
  const count = Math.min(Math.round(most / 4), Math.ceil(wanted / single));
  // Too few leaves for a full crown grow larger, so the crown stays closed at every level of detail.
  const grow = clamp(Math.sqrt(wanted / (count * single)), 1, 7);
  const wide = clamp(ratio * lerp(1, 1.8, clamp((grow - 1) / 4, 0, 1)), 0, 0.95);
  const heart = new MATHS.Vector3(0, g.height * lerp(g.clear, 1, 0.4), 0);
  carriers.forEach((limb, i) => {
    const own = rng.fork(`leaves${i}`);
    const share = (count * lengths[i]!) / total;
    const n = Math.floor(share) + (own.chance(share % 1) ? 1 : 0);
    const last = limb.path.length - 1;
    for (let k = 0; k < n; k++) {
      const t = lerp(0.12, 1, (k + own.range(0, 1)) / n) * last;
      const low = Math.min(Math.floor(t), last - 1);
      const [a, b] = [limb.path[low]!, limb.path[low + 1]!];
      const base = a.clone().lerp(b, t - low);
      const along = b.clone().sub(a).normalize();
      const outward = base.clone().sub(heart).normalize();
      const side = new MATHS.Vector3(own.range(-1, 1), own.range(-0.5, 0.8) * (1 - g.layers * 0.8), own.range(-1, 1));
      const direction = side.addScaledVector(along, 0.7).addScaledVector(outward, 0.35).addScaledVector(UP, -g.weep * 1.4).normalize();
      const face = new MATHS.Vector3(own.range(-0.5, 0.5), 1, own.range(-0.5, 0.5)).addScaledVector(outward, 0.4).normalize();
      const length = g.leaf * grow * own.range(0.75, 1.2);
      const flower = own.chance(g.bloom);
      addBlade({ base, along: direction, face, length, width: length * (flower ? 0.9 : wide), hang: own.range(0, 0.25), round: outward, light: own.range(0.78, 1.12), warm: own.range(0.92, 1.1) }, flower ? flowers : leaves);
    }
  });
}
