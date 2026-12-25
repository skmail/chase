/** The stiff short feathers that lie over the root of the bill and hide the nostrils. A crow has them, and a grown rook has lost them. */
import { mix } from "../../../kit/animal.ts";
import { type Bird, feather } from "../../../kit/bird.ts";
import type { Hold } from "../../../kit/rig.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";

export function addNoseFeathers(skin: Skin, bird: Bird, { amount, tint, hold, detail, tile }: { amount: number; tint: Tint; hold: Hold; detail: number; tile: number }, rng: Rng): void {
  const { upper } = bird.species.head;
  const [[root, edge], [ahead, under]] = [upper[0]!, upper[2]!];
  /** A place on the skin of the bill: `along` from its root to a third of it, `up` from the mouth to the ridge. */
  const on = (along: number, up: number, side: number, off: number) => {
    const half = mix(upper[0]![2], upper[2]![2], Math.max(along, 0)) * Math.sqrt(1 - (0.94 * up) ** 2);
    const low = [mix(edge[0], under[0], along), mix(edge[1], under[1], along)] as const;
    const high = [mix(root[0], ahead[0], along), mix(root[1], ahead[1], along)] as const;
    return bird.onHead(mix(low[0], high[0], up), mix(low[1], high[1], up) + off * up, side * (half + off * (1 - 0.6 * up)));
  };
  skin.follow = () => hold;
  const rows = detail < 0.5 ? 2 : 5;
  const each = detail < 0.5 ? 2 : 6;
  for (const side of [1, -1]) for (let row = 0; row < rows; row++) for (let i = 0; i < each; i++) {
    const up = mix(0.28, 1, (i + rng.range(0.2, 0.8)) / each);
    const start = mix(-0.42, 0.12, row / rows) + rng.range(-0.04, 0.04);
    const long = amount * rng.range(0.75, 1) * mix(0.8, 1.05, up);
    const steps = [0, 0.35, 0.7, 1];
    const path = steps.map((t) => on(start + long * t, up - 0.12 * t * up, side, 0.004 + 0.0012 * (rows - row) + 0.004 * t * t));
    const out = bird.onHead(0, up, side * (1.15 - up)).sub(bird.onHead(0, 0, 0)).normalize();
    const shade = rng.range(0.8, 1.15);
    feather(skin, path, path.map(() => out), { kind: "contour", width: 0.02 * bird.scale * bird.build.headSize, arch: 0.1, tint: [tint[0] * shade, tint[1] * shade, tint[2] * shade], tile, taper: (t) => 1 - 0.75 * t }, rng);
  }
}
