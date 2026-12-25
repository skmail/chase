/** A post that measures the water, for worlds full of machines: an iron staff with rings, a housing and a float on a wire. */
import * as MATHS from "../../../maths/index.ts";
import type { BuildContext } from "../../../kit/contract.ts";
import { Skin } from "../../../kit/shape.ts";
import { stemTexture } from "../textures/stem.ts";

export function addGauge(foot: MATHS.Vector3, high: number, { detail, exaggeration }: BuildContext["style"], surface: BuildContext["surface"]): MATHS.Mesh {
  const skin = new Skin();
  const sides = detail > 0.5 ? 14 : 7;
  const half = 0.016 * (1 + exaggeration);
  const up = new MATHS.Vector3(0, 1, 0);
  const at = (y: number) => foot.clone().setY(y);
  skin.tube([at(-high * 0.05), at(high * 0.5), at(high)], half, { sides, crease: 60 });
  for (let i = 1; i < 6; i++) skin.lathe(at(high * 0.13 * i), up, [[half * 0.97, 0], [half * 1.35, half * 0.25], [half * 1.35, half * 0.75], [half * 0.97, half]], { sides, crease: 50 });
  const big = half * 3.2;
  skin.lathe(at(high - big * 0.4), up, [[half * 0.97, 0], [big * 0.86, big * 0.08], [big, big * 0.3], [big, big * 1.9], [big * 1.18, big * 2], [big * 1.1, big * 2.2], [big * 0.5, big * 2.6], [big * 0.1, big * 2.7]], { sides: sides + 6, crease: 45 });
  const mesh = new MATHS.Mesh(skin.geometry(), surface({ name: "water gauge", color: "#6f7774", texture: { ...stemTexture(0.3, 0), reliefDepth: 0.0004 } }));
  return mesh;
}
