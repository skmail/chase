import { mix, type V3, vec } from "../../../kit/animal.ts";
import type { Bird } from "../../../kit/bird.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import type { BirdBones } from "./rig.ts";

export interface CoreLook {
  neck: Tint;
  /** How thick the neck is, 1 for a grey heron. */
  thick: number;
  tile: number;
}
/** How wide they are in parts of the height unit. They lie inside the skin. */
const WIDE = 0.05;
/** The pieces of the neck, by sections. They overlap a little. */
const PIECES = [[7, 8.7], [8.5, 9.9], [9.7, 11.1], [10.9, 12.3], [12.1, 13.5], [13.3, 14.6], [14.4, 16.9]] as const;
/** Where the drawing of the feathers has no hole, in parts of a tile. */
const [ACROSS, ALONG] = [[0.312, 0.344], [0.4, 0.56]] as const;

/**
 * Ribbons inside the neck. From close by nobody sees them. Far away a thin neck falls together to a line, but the kit makes the feathers
 * that are left wider, and so these keep the necks of a flock. Each one is straight, because the kit makes a bend wider too, and
 * slanting, so that one sees it from the side and from below.
 */
export function addCore(skin: Skin, bird: Bird, bones: BirdBones, { neck, thick, tile }: CoreLook): void {
  const { spine, scale } = bird;
  const width = WIDE * Math.min(thick, 1.3) * scale;
  // At its ends a ribbon is never wider than the bird there.
  const room = (key: number) => Math.min(width, 0.8 * spine.at(key, 0).distanceTo(spine.at(key, Math.PI)), 0.8 * spine.at(key, Math.PI / 2).distanceTo(spine.at(key, -Math.PI / 2)));
  const ribbon = (a: V3, b: V3, wide: readonly [number, number]) => {
    const along = b.clone().sub(a).normalize();
    const out = vec(0, 0, 1).applyAxisAngle(along, Math.PI / 4);
    const side = along.cross(out).normalize();
    const corner = (end: V3, by: number, t: 0 | 1) => end.clone().addScaledVector(side, (by * wide[t]) / 2);
    // Its light goes round it as on a tube. The kit takes that for a form, and does not let both edges fall together.
    const light = (by: number) => out.clone().addScaledVector(side, by * 4).normalize();
    const corners = [[a, -1, 0], [a, 1, 0], [b, 1, 1], [b, -1, 1]] as const;
    for (const three of [[0, 1, 2], [0, 2, 3]] as const) {
      const list = three.map((n) => corners[n]);
      skin.triangle(list.map(([end, by, t]) => corner(end, by, t)) as [V3, V3, V3], list.map(([, by, t]) => [ACROSS[by < 0 ? 0 : 1] * tile, ALONG[t] * tile] as const), { normals: list.map(([, by]) => light(by)), tints: [neck, neck, neck] });
    }
  };
  const middle = (key: number) => spine.at(key, 0).add(spine.at(key, Math.PI)).multiplyScalar(0.5);
  for (const [from, to] of PIECES) {
    const [a, b] = [middle(from), middle(to)];
    const way = b.clone().sub(a);
    skin.follow = (p) => bones.body(mix(from, to, Math.min(Math.max(vec(p.x, p.y, p.z).sub(a).dot(way) / way.lengthSq(), 0), 1)));
    ribbon(a, b, [room(from), room(to)]);
  }
}
