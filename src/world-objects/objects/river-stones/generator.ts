import * as MATHS from "../../maths/index.ts";
import { color, defineGenerator, num } from "../../kit/contract.ts";
import type { Rng } from "../../kit/rng.ts";
import { Skin, type Tint } from "../../kit/shape.ts";
import ground from "../ground/generator.ts";
import { settle, type Heights } from "./parts/settle.ts";
import { Stone } from "./parts/stone.ts";
import { addDriftwood, addRope, addStrap } from "./parts/themed.ts";
import { driftTexture, ropeTexture, steelTexture, stoneTexture } from "./textures/stone.ts";

/** Triangles for all stones together at full detail. Large stones get more of them than small ones. */
const BUDGET = 7600;
/** Rocks that a river mixes: the main one, a dark one and a warm one. */
const ROCKS: readonly Tint[] = [[1, 1, 1], [0.66, 0.69, 0.73], [1.1, 1, 0.86]];
const GREEN: Tint = [0.72, 0.86, 0.5];
const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Dark where other stones stand close, darker under the waterline, and green just above it. */
function tintOf(stone: Stone, heights: Heights, { mixed, wet, algae }: { mixed: number; wet: number; algae: number }, top: number, rng: Rng): (point: MATHS.Vector3, normal: MATHS.Vector3) => Tint {
  const rock = ROCKS[rng.chance(0.5) ? 0 : rng.int(1, 2)]!;
  const light = 1 + rng.range(-0.2, 0.14) * mixed;
  const near = stone.looks.half * 0.55;
  const line = wet * top * 1.05;
  return (point, normal) => {
    let open = 1;
    for (const k of [0.35, 0.8]) {
      const [x, y, z] = [point.x + normal.x * near * k, point.y + normal.y * near * k, point.z + normal.z * near * k];
      open -= 0.26 * clamp((heights.at(x, z) - y) / (near * 0.6));
    }
    const under = wet > 0 ? clamp((line - point.y) / (0.04 + stone.looks.half * 0.25) + 0.5) : 0;
    const green = algae * clamp(1 - Math.abs(point.y - line * 1.1) / (0.12 + top * 0.3)) * clamp(0.65 + normal.y * 0.5);
    const shade = light * open * (1 - under * 0.45);
    const part = (i: 0 | 1 | 2) => shade * mix(1, rock[i], mixed) * mix(1, GREEN[i], green);
    return [part(0), part(1), part(2)];
  };
}

export default defineGenerator({
  params: {
    count: num("Stones", 9, 1, 240, 1),
    largest: num("Largest stone", 0.34, 0.05, 1.4, 0.01),
    sizes: num("Small ones between", 0.65, 0, 0.9, 0.01),
    width: num("Width of the bed", 1, 0.1, 8, 0.05),
    depth: num("Depth of the bed", 0.9, 0.1, 8, 0.05),
    heap: num("Heaped up", 0.3, 0, 1, 0.01),
    hollow: num("Open middle", 0, 0, 0.95, 0.01),
    tower: num("Stacked in the middle", 0, 0, 9, 1),
    flat: num("Flat stones", 0.5, 0, 1, 0.01),
    long: num("Long stones", 0.45, 0, 1, 0.01),
    worn: num("Worn round", 0.75, 0, 1, 0.01),
    uneven: num("Different from each other", 0.6, 0, 1, 0.01),
    tilt: num("Tipped against each other", 0.5, 0, 1, 0.01),
    stone: color("Stone", "#928f89"),
    mixed: num("Mixed rocks", 0.7, 0, 1, 0.01),
    veins: num("Quartz veins", 0.5, 0, 1, 0.01),
    layers: num("Layers in the rock", 0.35, 0, 1, 0.01),
    wet: num("Wet from below", 0, 0, 1, 0.01),
    algae: num("Algae", 0, 0, 1, 0.01),
    gravel: num("Fine pebbles under them", 0, 0, 1, 0.01),
  },
  presets: {
    group: {},
    single: { count: 1, largest: 0.42, flat: 0.45, long: 0.35, veins: 0.9, width: 0.45, depth: 0.45 },
    tower: { count: 7, tower: 7, largest: 0.32, sizes: 0.68, flat: 0.72, long: 0.25, uneven: 0.5, width: 0.35, depth: 0.35, worn: 0.8 },
    bank: { count: 58, largest: 0.46, sizes: 0.74, width: 2.9, depth: 1.25, heap: 0.12, flat: 0.55, tilt: 0.7, wet: 0.3 },
    heap: { count: 42, largest: 0.34, sizes: 0.5, width: 1.35, depth: 1.25, heap: 0.95, flat: 0.35, long: 0.4 },
    ring: { count: 16, largest: 0.32, sizes: 0.22, width: 1.7, depth: 1.7, heap: 0, hollow: 0.93, flat: 0.25, long: 0.4, tilt: 0.3 },
    steps: { count: 6, largest: 0.62, sizes: 0.25, width: 4.2, depth: 0.7, heap: 0, flat: 0.92, long: 0.3, tilt: 0, worn: 0.5, mixed: 0.3 },
    guard: { count: 6, largest: 0.95, sizes: 0.76, width: 2.7, depth: 2, heap: 0, flat: 0.05, long: 0.3, worn: 0.62, tilt: 0.2, algae: 0.4, wet: 0.12 },
  },
  groups: {
    Size: ["count", "largest", "sizes", "width", "depth"],
    Shape: ["heap", "hollow", "tower", "tilt"],
    Body: ["flat", "long", "worn", "uneven"],
    Material: ["mixed", "veins", "layers"],
    Ground: ["wet", "algae", "gravel"],
  },
  build(p, { rng, style, theme, surface, use }) {
    const { detail, exaggeration } = style;
    const group = new MATHS.Group();
    const add = (skin: Skin, material: MATHS.Material) => {
      if (skin.triangles > 0) group.add(new MATHS.Mesh(skin.geometry(), material));
    };
    // A drawn style has fewer and larger stones.
    const count = Math.max(Math.round(p.count * (p.count > 12 ? mix(0.3, 1, clamp((detail - 0.2) / 0.8)) : 1)), 1);
    const grown = Math.min((p.count / count) ** 0.4, 1.5);
    const stones = Array.from({ length: count }, (_, i) => {
      const own = rng.fork(`stone ${i}`);
      const small = count === 1 ? 0 : (i / (count - 1)) ** (count > 20 ? 0.45 : 0.8);
      const vary = (value: number) => clamp(value + own.range(-0.3, 0.3) * p.uneven);
      const half = (p.largest / 2) * (1 - p.sizes * small) * (1 + (i > 0 ? own.range(-0.08, 0) : 0)) * grown;
      return new Stone({ half, flat: vary(p.flat), long: vary(p.long), worn: clamp(p.worn + own.range(-0.14, 0.14) * p.uneven + exaggeration * 0.1), uneven: 0.25 + p.uneven * 0.75 }, own);
    });
    const heights = settle(stones, { ...p, detail }, rng.fork("settle"));

    const top = Math.max(...stones.map(({ at, axes }) => at.y + axes.y));
    const rocks = new Skin();
    const share = Math.sqrt((BUDGET * detail ** 1.3) / 8 / stones.reduce((sum, { looks }) => sum + looks.half, 0));
    stones.forEach((stone, i) => {
      const own = rng.fork(`skin ${i}`);
      const n = clamp(Math.round(share * Math.sqrt(stone.looks.half)), count > 24 ? 3 * Math.sqrt(detail) : 3, 15 * detail ** 0.8);
      stone.addTo(rocks, Math.round(n), [own.range(0, 9), own.range(0, 9)], tintOf(stone, heights, p, top, own));
    });
    add(rocks, surface({ name: "river stone", color: p.stone, texture: stoneTexture(p.veins, p.layers) }));

    if (theme.ornament > 0) {
      const rope = new Skin();
      addRope(rope, stones[0]!, theme.ornament, detail, rng.fork("rope"));
      add(rope, surface({ name: "straw rope", color: "#8d7a57", texture: ropeTexture }));
    }
    if (theme.machinery > 0) {
      const steel = new Skin();
      addStrap(steel, stones[0]!, theme.machinery, detail, rng.fork("strap"));
      add(steel, surface({ name: "steel", color: "#7b7f82", texture: steelTexture }));
    }
    if (theme.decay > 0) {
      const wood = new Skin();
      addDriftwood(wood, stones, heights, { reach: Math.hypot(p.width, p.depth) / 2 + p.largest, amount: theme.decay, detail }, rng.fork("wood"));
      add(wood, surface({ name: "driftwood", color: "#9a9185", texture: driftTexture }));
    }
    if (p.gravel > 0) {
      const bed = use(ground, { kind: "pebbles", second: "sand", outline: "patch", width: Math.max(p.width * (1 + p.gravel * 0.3), 0.6), depth: Math.max(p.depth * (1 + p.gravel * 0.3), 0.6), relief: 0.1 + p.gravel * 0.3, level: 0.9, plants: 0, stones: 0 }, rng.fork("ground").int(1, 3));
      bed.position.y = p.largest * 0.1 * p.gravel;
      group.add(bed);
    }
    const box = new MATHS.Box3().setFromObject(group);
    group.position.set(-(box.min.x + box.max.x) / 2, 0, -(box.min.z + box.max.z) / 2);
    return new MATHS.Group().add(group);
  },
});
