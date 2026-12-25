import * as MATHS from "../../maths/index.ts";
import { choice, color, defineGenerator, num, toggle } from "../../kit/contract.ts";
import { barkOf, clamp, cutTexture, fibreTexture, lerp, mossTexture, ringTile, softTexture } from "../tree-stump/generator.ts";
import { addLog, logOf, type Shape, type Skins } from "./parts/log.ts";
import { birchTexture } from "./textures/birch.ts";

interface Spot { y: number; z: number; r: number }
/** Round logs in rows. Each one lies in the gap between the two below it. */
function stackOf(radii: readonly number[]): Spot[] {
  let wide = 1;
  while ((wide * (wide + 1)) / 2 < radii.length) wide++;
  const spots: Spot[] = [];
  let below: Spot[] = [];
  for (let row = wide; spots.length < radii.length && row > 0; row--) {
    const now: Spot[] = [];
    for (let i = 0; i < row && spots.length < radii.length; i++) {
      const r = radii[spots.length]!;
      const last = now.at(-1);
      let spot: Spot = { y: r, z: last ? last.z + 2 * Math.sqrt(last.r * r) : 0, r };
      if (below.length) {
        const [a, b] = [below[i]!, below[i + 1]!];
        const [dz, dy, da, db] = [b.z - a.z, b.y - a.y, a.r + r, b.r + r];
        const far = Math.hypot(dz, dy);
        const along = (da * da - db * db + far * far) / (2 * far);
        const up = Math.sqrt(Math.max(da * da - along * along, 0));
        spot = { z: a.z + (dz * along - dy * up) / far, y: a.y + (dy * along + dz * up) / far, r };
      }
      now.push(spot);
      spots.push(spot);
    }
    below = now;
  }
  const middle = (Math.min(...spots.map(({ z, r }) => z - r)) + Math.max(...spots.map(({ z, r }) => z + r))) / 2;
  return spots.map(({ y, z, r }) => ({ y, z: z - middle, r }));
}

export default defineGenerator({
  params: {
    length: num("Length", 1.9, 0.6, 6, 0.05),
    width: num("Thickness", 0.4, 0.15, 0.9, 0.01),
    count: num("Logs in the stack", 1, 1, 10, 1),
    taper: num("Thinner at one end", 0.35, 0, 1, 0.01),
    bend: num("Bent", 0.35, 0, 1, 0.01),
    lumps: num("Swellings", 0.5, 0, 1, 0.01),
    flat: num("Flat upper side", 0, 0, 1, 0.01),
    raised: toggle("Lies on two short logs", false),
    branches: num("Broken branches", 2, 0, 14, 1),
    branchLength: num("Length of the branches", 0.04, 0, 1.6, 0.01),
    barkKind: choice("Kind of bark", "furrowed", ["furrowed", "birch"]),
    barkThick: num("Bark thickness", 0.013, 0.005, 0.03, 0.001),
    barkLoss: num("Bark that fell off", 0.12, 0, 1, 0.01),
    hollow: num("Hollow", 0, 0, 1, 0.01),
    cracks: num("Cracks", 0.35, 0, 1, 0.01),
    moss: num("Moss", 0, 0, 1, 0.01),
    fungi: num("Bracket fungus", 0, 0, 1, 0.01),
    sink: num("Sunk into the ground", 0.04, 0, 0.5, 0.01),
    age: num("Grey with age", 0.12, 0, 1, 0.01),
    bark: color("Bark", "#7c6a58"),
    wood: color("Wood", "#cdb18b"),
    mossColor: color("Moss", "#6a7046"),
  },
  presets: {
    freshLog: {},
    fallenTrunk: { length: 5.2, width: 0.46, taper: 0.95, bend: 0.55, lumps: 0.7, branches: 9, branchLength: 1.1, barkLoss: 0.25, moss: 0.15, age: 0.4 },
    hollowLog: { length: 2.1, width: 0.72, hollow: 0.8, bend: 0.12, taper: 0.25, lumps: 0.8, branches: 1, barkLoss: 0.3, moss: 0.3, cracks: 0.5, sink: 0.08, age: 0.6 },
    mossyRotten: { length: 2.9, width: 0.56, moss: 0.72, fungi: 0.8, sink: 0.36, barkLoss: 0.5, bend: 0.6, lumps: 1, taper: 0.6, branches: 4, branchLength: 0.12, cracks: 0.7, age: 0.9 },
    logBench: { length: 1.7, width: 0.44, flat: 0.75, raised: true, branches: 0, bend: 0.1, taper: 0.12, lumps: 0.4, barkLoss: 0, cracks: 0.45, sink: 0, age: 0.3 },
    stackOfLogs: { length: 1.5, width: 0.3, count: 6, branches: 0, bend: 0.2, taper: 0.15, lumps: 0.4, barkLoss: 0.08, sink: 0.03, cracks: 0.4 },
    birchLog: { length: 2.4, width: 0.24, barkKind: "birch", barkThick: 0.007, bark: "#dcd8cd", bend: 0.6, taper: 0.3, lumps: 0.35, branches: 4, branchLength: 0.35, barkLoss: 0.06, age: 0.1 },
  },
  groups: {
    Size: ["length", "width", "count"],
    Shape: ["taper", "bend", "lumps", "flat", "raised"],
    Branches: ["branches", "branchLength"],
    Trunk: ["barkKind", "barkThick", "barkLoss"],
    Body: ["hollow", "cracks"],
    Plants: ["moss", "fungi"],
    Age: ["age", "sink"],
  },
  places: { top: "Top" },
  build(p, { rng, style, theme, surface, use, fill }) {
    const { detail } = style;
    const count = Math.round(p.count);
    const isStack = count > 1;
    // Logs in a stack are straight, or they would not lie on each other.
    const calm = isStack ? 0.15 : 1;
    const radii = Array.from({ length: count }, (_, i) => (p.width / 2) * (i && isStack ? rng.range(0.84, 1.08) : 1));
    const spots = isStack ? stackOf(radii) : [{ y: 0, z: 0, r: radii[0]! }];
    const around = Math.PI * p.width;
    const barkTile = around / Math.max(1, Math.round(around / (p.barkKind === "birch" ? 0.7 : 0.55)));
    const tile = ringTile(p.width * 1.3);
    const materials = {
      bark: () => (p.barkKind === "birch" ? surface({ name: "birch bark", color: p.bark, texture: birchTexture(barkTile) }) : barkOf(use, p.bark, barkTile)),
      cut: () => surface({ name: "cut wood", color: p.wood, texture: cutTexture(tile) }),
      fibre: () => surface({ name: "split wood", color: p.wood, texture: fibreTexture }),
      moss: () => surface({ name: "moss", color: p.mossColor, texture: mossTexture }),
      fungus: () => surface({ name: "fungus", color: "#c2ab8b", texture: softTexture }),
      iron: () => surface({ name: "iron", color: "#6a6561", texture: softTexture }),
    } satisfies Record<keyof Skins, () => MATHS.Material>;
    const group = new MATHS.Group();
    const lay = (shape: Shape, name: string, place: (lowest: number) => MATHS.Vector3, turn: number, isDressed: boolean, columns: number) => {
      const own = rng.fork(name);
      const log = logOf(shape, own.fork("form"));
      const skins = addLog(log, { detail, columns: Math.max(9, Math.round(columns * lerp(0.1, 1, detail ** 1.3))), barkTile, ringTile: tile, step: isStack ? 0.05 + count * 0.024 : 0.05, bands: isDressed && theme.machinery > 0, studs: isDressed && theme.ornament > 0.3 }, own);
      let lowest = -Infinity;
      for (let i = 0; i <= 24; i++) for (let k = -4; k <= 4; k++) lowest = Math.max(lowest, log.at(i / 24, k * 0.12).x + shape.barkThick * (1 - shape.loss));
      const lying = new MATHS.Group();
      for (const [key, skin] of Object.entries(skins) as [keyof Skins, Skins["bark"]][]) if (skin.triangles) lying.add(new MATHS.Mesh(skin.geometry(), materials[key]()));
      const [holder, across] = [new MATHS.Group(), log.centre(0.5)];
      lying.position.set(-shape.length / 2, 0, -across.z / 2);
      lying.rotation.z = -Math.PI / 2;
      holder.add(lying);
      holder.position.copy(place(lowest));
      holder.rotation.y = turn;
      group.add(holder);
    };
    const thick = (radius: number) => Math.min(p.barkThick * (1 + style.exaggeration * 0.4), radius * 0.16);
    const shared = { cracks: p.cracks, age: p.age, loss: p.barkLoss, moss: p.moss };
    const support = p.raised && !isStack ? Math.max(p.width * 0.24, 0.05) : 0;
    const mushrooms = p.fungi + theme.decay * 0.6;
    spots.forEach(({ y, z, r }, i) => {
      const barkThick = thick(r);
      const shape: Shape = {
        ...shared, length: p.length * (isStack ? 1 + rng.range(-0.03, 0.03) : 1), radius: r - barkThick, barkThick, taper: p.taper * (isStack ? 0.2 : 1), bend: p.bend * calm, lumps: p.lumps * (isStack ? 0.3 : 1),
        flat: isStack ? 0 : p.flat, hollow: p.hollow, fungi: isStack && i % 3 ? 0 : mushrooms, branches: isStack ? 0 : detail > 0.5 ? p.branches : Math.min(p.branches, 6), branchLength: p.branchLength,
      };
      const sunk = Math.min(p.sink * p.width, 0.12 * Math.max(p.length, p.width));
      lay(shape, `log ${i}`, (lowest) => new MATHS.Vector3(isStack ? rng.range(-0.02, 0.02) * p.length : 0, support ? support * 1.86 + lowest - 0.012 : isStack ? y * 0.985 - sunk * 0.5 - 0.009 : lowest - sunk - 0.012, z), 0, i === count - 1, isStack ? (count > 6 ? 36 : 52) : 84);
    });
    if (support) for (const side of [-1, 1]) {
      const shape: Shape = { ...shared, moss: p.moss * 0.5, length: Math.max(p.width * 1.25, 0.3), radius: support - thick(support), barkThick: thick(support), taper: 0.1, bend: 0, lumps: 0.15, flat: 0, hollow: 0, fungi: 0, branches: 0, branchLength: 0 };
      lay(shape, `support ${side}`, (lowest) => new MATHS.Vector3(side * p.length * 0.31, lowest - support * 0.06, 0), Math.PI / 2 + side * 0.04, false, 48);
    }
    group.updateMatrixWorld(true);
    const isFree = !isStack && p.flat > 0.3;
    const top = isFree ? new MATHS.Box3().setFromObject(group).max.y : 0;
    const wide = p.width * clamp(p.flat * 1.1, 0.3, 0.75);
    group.add(fill("top", isFree ? [{ at: new MATHS.Vector3(0, top + 0.002, 0), width: p.length * 0.8, depth: wide }] : []));
    return group;
  },
});
