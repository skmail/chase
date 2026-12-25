/** What a frog has beside its skin: the balls of its eyes, the skin between its toes, and the sac of its voice. */
import { mix, type V3, vec } from "../../../kit/animal.ts";
import { blend } from "../../../kit/creature.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { FIRST } from "./bones.ts";
import type { Made, Toe } from "./form.ts";
import type { Frame } from "./frame.ts";

export const PUPILS = ["level", "slit", "round", "heart"] as const;
const isBlack: Record<(typeof PUPILS)[number], (x: number, y: number, k: number) => boolean> = {
  level: (x, y, k) => (Math.abs(x) / (0.72 * k)) ** 2.4 + (Math.abs(y) / (0.34 * k)) ** 2.4 < 1,
  slit: (x, y, k) => Math.abs(x) < 0.24 * k * Math.sqrt(Math.max(1 - (y / (0.78 * k)) ** 2, 0)),
  round: (x, y, k) => Math.hypot(x, y) < 0.52 * k,
  heart: (x, y, k) => (Math.abs(x) / (0.6 * k)) ** 2 + ((y + 0.12 - 0.3 * Math.abs(x)) / (0.36 * k)) ** 2 < 1,
};
/** The front of the ball laid flat, as metres. */
const uvOf = (turn: number, angle: number, r: number): readonly [number, number] => [turn * Math.cos(angle) * r, turn * Math.sin(angle) * r];
const BLACK: Tint = [0.012, 0.012, 0.014];

export function addEyeballs(skin: Skin, { eyes }: Pick<Made, "eyes">, { pupil, wide, iris, ring, detail, scale }: { pupil: (typeof PUPILS)[number]; wide: number; iris: Tint; ring: Tint; detail: number; scale: number }): void {
  skin.follow = () => [[1, 1]];
  const sides = Math.max(Math.round(44 * detail ** 0.8), 8);
  const angles = Array.from({ length: sides }, (_, k) => (k / sides) * Math.PI * 2);
  // The edge of the pupil in each direction: a row of corners lies on both sides of it, so it is sharp.
  const edges = angles.map((angle) => {
    let far = 0.02;
    while (far < 0.82 && isBlack[pupil](Math.cos(angle) * far, Math.sin(angle) * far, wide)) far += 0.01;
    return far;
  });
  /** From the back of the ball to the middle of the pupil: how far out, and the colour. */
  const zones: readonly (readonly [(edge: number) => number, Tint])[] = [
    [() => 1.249, blend(iris, BLACK, 0.85)], [() => 1.02, blend(iris, BLACK, 0.85)], [() => 1, blend(iris, BLACK, 0.7)], [() => 0.94, blend(iris, BLACK, 0.7)], [() => 0.925, iris],
    [(edge) => mix(edge * 1.1 + 0.02, 0.92, 0.66), iris], [(edge) => mix(edge * 1.1 + 0.02, 0.92, 0.33), iris], [(edge) => edge * 1.1 + 0.02, iris], [(edge) => edge * 1.09 + 0.01, ring], [(edge) => edge * 1.01, ring], [(edge) => edge, BLACK], [(edge) => edge * 0.6, BLACK], [(edge) => edge * 0.25, BLACK], [() => 0.01, BLACK],
  ];
  for (const { at, out, r } of eyes) {
    const up = vec(0, 1, 0).addScaledVector(out, -out.y).normalize();
    const side = up.clone().cross(out);
    const point = (turn: number, angle: number): V3 => at.clone().addScaledVector(out, Math.cos(turn) * r).addScaledVector(up, Math.sin(turn) * Math.sin(angle) * r).addScaledVector(side, Math.sin(turn) * Math.cos(angle) * r).multiplyScalar(scale);
    const back = angles.map((angle) => point(1.95, angle));
    const turns = [angles.map(() => 1.95), ...zones.map(([far]) => edges.map((edge) => Math.asin(Math.min(far(edge) * 0.8, 1))))];
    const rings = [back, ...turns.slice(1).map((row) => row.map((turn, k) => point(turn, angles[k]!)))];
    for (let j = 1; j < rings.length; j++) {
      const [low, high] = [j === 1 ? zones[0]![1] : zones[j - 2]![1], zones[j - 1]![1]];
      const tintOf = (row: number, k: number): Tint => {
        const own = row === 0 ? low : high;
        if (own !== iris) return own;
        const veins = (0.8 + 0.35 * Math.abs(Math.sin(angles[k % sides]!))) * (1 + 0.16 * Math.sin(k * 2.9 + j));
        return [iris[0] * veins, iris[1] * veins, iris[2] * veins];
      };
      for (let k = 0; k < sides; k++) {
        const corner = (row: number, n: number) => ({ at: rings[j - 1 + row]![n % sides]!, tint: tintOf(row, n), uv: uvOf(turns[j - 1 + row]![n % sides]!, angles[n % sides]!, r * scale) });
        const [a, b, c, d] = [corner(0, k), corner(0, k + 1), corner(1, k + 1), corner(1, k)];
        for (const face of [[a, b, c], [a, c, d]] as const) skin.triangle([face[0].at, face[1].at, face[2].at], face.map(({ uv }) => uv), { tints: face.map(({ tint }) => tint), normals: face.map(({ at: place }) => place.clone().addScaledVector(at, -scale).normalize()) });
      }
    }
  }
}

const on = ({ from, joint, tip }: Toe, t: number) => (t < 0.5 ? from.clone().lerp(joint, t * 2) : joint.clone().lerp(tip, t * 2 - 1));
/** The gap between the lips: a dark thread that lies in the skin, so it stays a clean line. */
export function addMouth(skin: Skin, line: readonly V3[], { wide, detail, scale }: { wide: number; detail: number; scale: number }): void {
  if (wide < 0.03) return;
  skin.follow = () => [[1, 1]];
  skin.tube(line.filter((_, i) => detail > 0.5 || i % 3 === 0 || i === line.length - 1).map((place) => place.clone().multiplyScalar(scale)), (t) => scale * 0.0042 * wide * Math.min(0.35 + 6 * Math.min(t, 1 - t), 1), { sides: detail > 0.5 ? 6 : 4, tint: () => [0.05, 0.035, 0.03] });
}

/** Its volume is below 0 when the faces of `lay` look into the body. */
function isInsideOut(rings: readonly (readonly V3[])[]): boolean {
  const from = rings[0]![0]!;
  const count = rings[0]!.length;
  let volume = 0;
  const add = (...[a, b, c]: readonly [V3, V3, V3]) => { volume += a.clone().sub(from).dot(b.clone().sub(from).cross(c.clone().sub(from))); };
  for (let j = 1; j < rings.length; j++) for (let k = 0; k < count; k++) {
    const [a, b, c, d] = [rings[j - 1]![k]!, rings[j - 1]![(k + 1) % count]!, rings[j]![(k + 1) % count]!, rings[j]![k]!];
    add(a, b, c);
    add(a, c, d);
  }
  return volume < 0;
}
/** Closes rings to a thin sheet. Its drawing lies flat on the ground, and only the narrow edges show it from the side. */
function lay(skin: Skin, rings: readonly (readonly V3[])[], tint: Tint): void {
  const face = (...[a, b, c]: readonly [V3, V3, V3]) => {
    const out = b.clone().sub(a).cross(c.clone().sub(a));
    if (out.lengthSq() < 1e-20) return;
    const [x, y, z] = [Math.abs(out.x), Math.abs(out.y), Math.abs(out.z)];
    const flat = (p: V3): [number, number] => (y >= x && y >= z ? [p.x, p.z] : z >= x ? [p.x, p.y] : [p.z, p.y]);
    skin.triangle([a, b, c], [flat(a), flat(b), flat(c)], { tints: [tint, tint, tint] });
  };
  const count = rings[0]!.length;
  for (let j = 1; j < rings.length; j++) for (let k = 0; k < count; k++) {
    const [a, b, c, d] = [rings[j - 1]![k]!, rings[j - 1]![(k + 1) % count]!, rings[j]![(k + 1) % count]!, rings[j]![k]!];
    face(a, b, c);
    face(a, c, d);
  }
  const half = count / 2;
  for (const [ring, isLast] of [[rings[0]!, false], [rings.at(-1)!, true]] as const) for (let k = 1; k < half; k++) {
    const [a, b, c, d] = [ring[k - 1]!, ring[k]!, ring[count - 1 - k]!, ring[count - k]!];
    for (const [one, two, three] of [[a, b, c], [a, c, d]] as const) face(one, isLast ? two : three, isLast ? three : two);
  }
}

/** A thin skin from toe to toe, with a hollow edge. */
export function addWebs(skin: Skin, frame: Frame, toes: readonly (readonly Toe[])[], { web, tint, detail, scale }: { web: number; tint: Tint; detail: number; scale: number }): void {
  if (web < 0.04) return;
  const [rows, columns] = detail > 0.4 ? [6, 6] : [3, 2];
  [...frame.hind, ...frame.front].forEach((_, limb) => {
    const own = limb < 2 ? web : web * 0.45;
    if (own < 0.06) return;
    skin.follow = () => [[FIRST[limb as 0] + (limb < 2 ? 3 : 2), 1]];
    const list = toes[limb]!;
    for (let i = 1; i < list.length; i++) {
      const [one, two] = [list[i - 1]!, list[i]!];
      // It begins where the toes part. Toes without a gap have no web.
      const start = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6].find((t) => on(one, t + 0.1).distanceTo(on(two, t + 0.1)) > 1.9 * (one.thick + two.thick) * 0.5) ?? 1;
      if (own * 0.7 < start + 0.12) continue;
      const row = (lift: number) => (j: number): V3[] => Array.from({ length: columns + 1 }, (_unused, k) => {
        const u = k / columns;
        const reach = mix(start, own * 0.93 * (1 - 0.42 * Math.sin(Math.PI * u) * (1.15 - 0.6 * own)), j / rows);
        const at = on(one, reach).lerp(on(two, reach), u);
        return at.add(vec(0, lift - 0.004 * Math.sin(Math.PI * u) + 0.001, 0)).multiplyScalar(scale);
      });
      const [top, low] = [row(0.0022), row(-0.0022)].map((of) => Array.from({ length: rows + 1 }, (_unused, j) => of(j))) as [V3[][], V3[][]];
      // Once around: over the web, and back under it.
      const rings = top.map((line, j) => [...line, ...low[j]!.toReversed()]);
      lay(skin, isInsideOut(rings) ? rings.map((ring) => ring.toReversed()) : rings, tint);
    }
  });
}

/** The sac lies in the throat and comes out of it when the frog calls. */
export function addSac(skin: Skin, frame: Frame, eyes: Made["eyes"], { size, out, tint, detail, scale }: { size: number; out: number; tint: Tint; detail: number; scale: number }): { way: V3; reach: number; low: V3 } {
  const { at, up, along, under, over, half } = frame.at(0.8);
  // It fits into the head at rest.
  const middle = at.clone().addScaledVector(up, (over - under) / 2);
  const free = Math.min(...eyes.map((eye) => eye.at.distanceTo(middle) - eye.r * 0.7));
  const r = Math.min(Math.min(Math.min(over + under, half * 1.7) * 0.47, 0.115) * size, Math.max(free, 0.03));
  const way = up.clone().multiplyScalar(-0.86).addScaledVector(along, 0.5).normalize();
  const room = Math.max(at.y - r - 0.006, 0) / Math.max(-way.y, 0.2);
  const reach = Math.min(under + r * 0.5, room);
  skin.follow = () => [[3, 1]];
  const base = middle.clone().addScaledVector(way, reach * out);
  const [sides, steps] = [Math.max(Math.round(30 * detail), 8), Math.max(Math.round(16 * detail), 5)];
  const rings = Array.from({ length: steps }, (_, i) => {
    const turn = mix(0.03, Math.PI - 0.03, i / (steps - 1));
    return Array.from({ length: sides }, (_unused, k) => base.clone().add(vec(Math.sin(turn) * Math.cos((k / sides) * Math.PI * 2), -Math.cos(turn), -Math.sin(turn) * Math.sin((k / sides) * Math.PI * 2)).multiplyScalar(r)).multiplyScalar(scale));
  });
  skin.loft(rings, { crease: 80, tint: () => tint });
  return { way, reach: reach * (1 - out), low: base.addScaledVector(vec(0, 1, 0), -r) };
}
