import * as MATHS from "../../maths/index.ts";
import { defineGenerator, type BuildContext } from "../../kit/contract.ts";
import { createRock, type Rock, type RockSettings } from "./parts/body.ts";
import { carpet, lichen } from "./parts/cover.ts";
import { clamp, createField, step, type Field } from "./parts/field.ts";
import { outlineOf, rubble, stack, wedge, type Seat } from "./parts/foot.ts";
import { createForm, reachAlong, sharpnessOf, type Form, type Joint } from "./parts/form.ts";
import { createBeds, createCracks, createScoops, rockTint } from "./parts/marks.ts";
import type { Triple } from "./parts/mesh.ts";
import { params, sinkOf, type P } from "./parts/settings.ts";
import type { Spot } from "./parts/surface.ts";
import { anchors, carving, deadTree, type Taken } from "./parts/themed.ts";
import { createWarp } from "./parts/warp.ts";
import { granite } from "./textures/granite.ts";
import { lichenCrust, mossCushion, snowCrust } from "./textures/growth.ts";
import { deadWood, oldSteel } from "./textures/themed.ts";

/** What every step of the build needs to know. */
interface Site {
  p: P;
  context: BuildContext;
  field: Field;
  /** Longest and shortest side in metres. */
  size: number;
  small: number;
  /** Dents and cracks fit the thickness of the rock, not only its longest side. */
  bulk: number;
  /** Enough detail for small parts. Without it they are merged or left out. */
  fine: boolean;
  weathering: number;
  add(geometry: MATHS.BufferGeometry | null, material: MATHS.Material): void;
}

/** The tilt of the rock, or a share of it. */
function leaning(p: P, middle: number, share: number): MATHS.Matrix4 {
  // A low wide rock can only tip a little before one end is in the air.
  const tip = p.lean * clamp(p.height / (p.width * 0.35), 0.15, 1);
  const front = p.leanFront * clamp(p.height / (p.depth * 0.35), 0.15, 1);
  const lean = new MATHS.Matrix4().makeRotationZ((-tip * share * Math.PI) / 180);
  if (front !== 0) lean.premultiply(new MATHS.Matrix4().makeRotationX((front * share * Math.PI) / 180));
  return lean.setPosition(0, middle, 0);
}

/** As much of a tilt as leaves the middle of the piece over its foot, or it would stand on one corner in the air. */
function standing(form: Form, { centre, cut }: Pick<RockSettings, "centre" | "cut">, sink: number, placeAt: (share: number) => MATHS.Matrix4): MATHS.Matrix4 {
  for (let share = 1; share > 0; share -= 0.08) {
    const place = placeAt(share);
    const down = new MATHS.Vector3(0, -1, 0).transformDirection(place.clone().invert());
    const free = [...form.joints, ...(cut ? [cut] : [])].reduce((least, { normal, reach }) => Math.min(least, normal.dot(down) > 0 ? (reach - normal.dot(centre)) / normal.dot(down) : Infinity), Infinity);
    if (free > (centre.clone().applyMatrix4(place).y + sink) * 1.2) return place;
  }
  return placeAt(0);
}

/** The rock at its place. When its foot does not reach the ground, it is let down. */
function landed(settings: RockSettings, rng: () => BuildContext["rng"]): Rock {
  const rock = createRock(settings, rng());
  const low = rock.spots.reduce((least, { at }) => Math.min(least, at.y), Infinity);
  if (low < -settings.sink * 0.5) return rock;
  return createRock({ ...settings, place: new MATHS.Matrix4().makeTranslation(0, -low - settings.sink * 0.8, 0).multiply(settings.place) }, rng());
}

/** One rock, or the two halves that frost pushed apart. */
function createRocks({ p, context, field, bulk, small, fine, weathering }: Site): { rocks: Rock[]; stuck: MATHS.BufferGeometry | null } {
  const { rng, style, theme } = context;
  const middle = p.height * 0.4;
  // A drawn style wants stronger forms.
  const form = createForm({ ...p, weathering, irregular: clamp(p.irregular * (1 + style.exaggeration * 0.3), 0, 1) }, middle, rng.fork("form"));
  const warp = createWarp(p);
  const grid = Math.round(7 + 51 * clamp((style.detail - 0.2) / 0.8, 0, 1));
  const common: Omit<RockSettings, "centre" | "cut" | "place" | "grid"> = {
    form,
    field,
    weathering,
    size: bulk,
    half: 1,
    cracks: createCracks(p, clamp(p.cracks + theme.decay * 0.35, 0, 1), bulk, middle, rng.fork("cracks")),
    peel: p.peel,
    scoops: createScoops(p, form, weathering, rng.fork("scoops")),
    beds: createBeds(p, small * 1.4, rng.fork("beds")),
    bumps: p.bumps,
    warp,
    sink: sinkOf(p),
    roughness: p.roughness * (1 + style.exaggeration * 0.3) * (fine ? 1 : 0.8),
    tint: rockTint(p, field, bulk, fine ? 0 : p.lichen),
  };
  if (p.split === 0) {
    const whole = { centre: new MATHS.Vector3(), cut: null };
    return { rocks: [landed({ ...common, ...whole, place: standing(form, whole, common.sink, (share) => leaning(p, middle, share)), grid }, () => rng.fork("rock"))], stuck: null };
  }

  const own = rng.fork("split");
  const across = p.splitFacing === "to the front";
  const turn = (across ? 0 : Math.PI / 2) + own.range(-0.22, 0.22);
  const normal = new MATHS.Vector3(Math.cos(turn), own.range(-0.12, 0.12), Math.sin(turn)).normalize();
  const long = across ? p.width : p.depth;
  const reach = long * clamp(own.range(-0.09, 0.09) + p.splitPlace * 0.16, -0.17, 0.17);
  const axis = new MATHS.Vector3(normal.z, 0, -normal.x).normalize();
  // The same spot of the break on both halves, high in the gap.
  const high = new MATHS.Vector3(0, 1, 0).addScaledVector(normal, -normal.y).multiplyScalar(p.height * 0.2).addScaledVector(normal, reach);
  const sides: MATHS.Vector3[] = [];
  const farOf = (sign: number) => reachAlong(form, sharpnessOf(weathering), normal.clone().multiplyScalar(sign));
  // Dents and cracks fit the thinner half. Both have the same, because the two breaks belong together.
  const halfBulk = Math.min(bulk, 3 * Math.min(farOf(1) - reach, farOf(-1) + reach));
  const share = halfBulk / bulk;
  const shared = { ...common, size: halfBulk, cracks: common.cracks.map((crack) => ({ ...crack, width: crack.width * share, depth: crack.depth * share })) };
  const rocks = [-1, 1].map((sign) => {
    const cut: Joint = { normal: normal.clone().multiplyScalar(-sign), reach: -sign * reach };
    // Between the break and the far side, wherever that is.
    const centre = normal.clone().multiplyScalar(reach + sign * Math.max((farOf(sign) - sign * reach) * 0.4, small * 0.05));
    // Each half leans outwards, so the gap is widest at the top.
    const open = sign * (p.split * long * 0.05 + Math.max(long * 0.008, 0.012));
    const sink = common.sink * (sign > 0 ? 1.06 : 1);
    const place = standing(form, { centre, cut }, sink, (share) => {
      const tilt = new MATHS.Matrix4().makeRotationAxis(axis, sign * share * p.split * (sign > 0 ? 0.2 : 0.09));
      const tilted = new MATHS.Matrix4().makeTranslation(normal.x * open, 0, normal.z * open).multiply(tilt).multiply(leaning(p, middle, share));
      // The middle of a half stays above the ground.
      const low = p.height * 0.3 - centre.clone().applyMatrix4(tilted).y;
      return low > 0 ? tilted.premultiply(new MATHS.Matrix4().makeTranslation(0, low, 0)) : tilted;
    });
    sides.push(warp.on(high.clone().applyMatrix4(place)));
    return landed({ ...shared, centre, cut, half: sign, place, sink, grid: Math.max(6, Math.round(grid * 0.72)) }, () => rng.fork(`half ${sign}`));
  });
  if (!p.wedged) return { rocks, stuck: null };
  const [left, right] = sides as [MATHS.Vector3, MATHS.Vector3];
  const stuck = wedge({ field, at: left.clone().lerp(right, 0.5), across: normal, gap: left.distanceTo(right), smallest: small * 0.1, weathering, grid: Math.max(3, Math.round(14 * style.detail)), tint: common.tint }, own.fork("wedge"));
  return { rocks, stuck };
}

/** Lichen and moss. */
function grow({ p, context, field, size, small, fine, add }: Site, rocks: Rock[], seats: readonly Seat[]): void {
  const { rng, style, theme, surface } = context;
  const { detail, exaggeration } = style;
  const growing = clamp(p.moss + theme.decay * 0.4, 0, 1);
  // Under a stone that stands on the rock and in a narrow split nothing grows.
  const isFree = ({ at, inGap }: Spot) => !inGap && seats.every(({ x, y, z, radius }) => Math.abs(at.y - y) > radius || Math.hypot(at.x - x, at.z - z) > radius);
  const snowed = (spot: Spot) => {
    if (p.snow === 0 || !isFree(spot)) return -1;
    const { local, normal } = spot;
    return p.snow * 1.25 - 0.95 + (normal.y - 0.72) * 1.5 + field.rough(local.x + 60, local.y, local.z, size * 0.35, 3) * 0.3;
  };
  const side = rng.fork("side").range(0, 6.28);
  const favoured = ({ at, normal }: Spot): number => {
    if (p.mossPlace === "on top") return normal.y * 0.7 - 0.4;
    if (p.mossPlace === "at the foot") return step(p.height * 0.5, 0, at.y) * 0.7 - 0.5;
    return p.mossPlace === "everywhere" ? 0 : (normal.x * Math.cos(side) + normal.z * Math.sin(side)) * 0.6 - 0.25;
  };
  const growth = (spot: Spot) => {
    if (!isFree(spot)) return -1;
    // Where the snow begins, the moss ends.
    return p.snow === 0 ? mossed(spot) : Math.min(mossed(spot), -snowed(spot) - 0.04);
  };
  const mossed = (spot: Spot) => {
    const { at, normal, local, crack } = spot;
    const foot = step(p.height * 0.34, 0, at.y);
    const patch = field.rough(local.x - 30, local.y, local.z, size * 0.3, 4);
    return growing * 1.15 - 0.86 + patch * 0.75 + normal.y * 0.3 + foot * 0.42 + crack * 0.35 + favoured(spot);
  };
  if (fine && p.lichen > 0) {
    const crust = surface({ name: "lichen", color: p.lichenColor, texture: lichenCrust });
    const largest = p.lichenSize * Math.min(0.15, small * 0.11) * (1 + exaggeration * 0.7);
    const count = Math.round((p.lichen * 330 * (0.35 + 0.65 * detail)) / (1 + exaggeration)) / rocks.length;
    rocks.forEach((rock, i) => add(lichen(rock, field, { largest, count, detail, lift: 0.0025 + size * 0.0012, isBare: (spot) => isFree(spot) && (p.snow === 0 || snowed(spot) < -0.12) && (growing === 0 || growth(spot) < -0.08) }, rng.fork(`lichen ${i}`)), crust));
  }
  if (p.snow > 0) {
    const white = surface({ name: "snow", color: "#e9edf0", texture: snowCrust });
    const deep = Math.min(small * 0.12, 0.02 + 0.16 * p.snowThick);
    for (const rock of rocks) add(carpet(rock, field, { thick: deep, growth: snowed, isSmooth: true }), white);
  }
  if (growing === 0) return;
  const green = surface({ name: "moss", color: p.mossColor, texture: mossCushion });
  const thick = Math.min(Math.max(Math.min(0.045, small * 0.03), size * 0.005) * (1 + exaggeration * 0.8) * (fine ? 1 : 1.5) * p.mossThick, small * 0.09);
  for (const rock of rocks) add(carpet(rock, field, { thick, growth }), green);
}

/** Broken stones round the foot. */
function settle({ p, context, field, size, small, fine, weathering, add }: Site, rocks: Rock[], stone: MATHS.Material): void {
  if (p.rubble === 0) return;
  const count = fine ? p.rubble : Math.ceil(p.rubble * 0.4);
  const tint = rockTint({ ...p, height: small * 0.3 }, field, small, 0);
  const gap = Math.max(0.0022, size * 0.0009);
  const pieces = rubble({ outline: outlineOf(rocks, 0), field, count, largest: small * 0.26 * p.rubbleSize * (fine ? 1 : 1.35), spread: p.rubbleSpread, weathering, grid: Math.max(3, Math.round(8 * context.style.detail)), gap, sink: sinkOf(p), tint }, context.rng.fork("rubble"));
  for (const piece of pieces) add(piece, stone);
}

/** Stones that somebody or the ice left on top. */
function balance({ p, context, field, small, weathering }: Site, rocks: Rock[]): ReturnType<typeof stack> {
  if (p.stacked === 0) return { stones: [], seats: [] };
  const under = rocks.reduce((a, b) => (b.spots.reduce((most, { at }) => Math.max(most, at.y), 0) > a.spots.reduce((most, { at }) => Math.max(most, at.y), 0) ? b : a));
  const wide = Math.min(p.width / rocks.length, p.depth) * (0.3 + 0.6 * p.stackWidth);
  const tint = rockTint({ ...p, damp: 0 }, field, small, 0);
  return stack(under, { field, count: p.stacked, wide, high: wide * (0.35 + 0.6 * p.stackHeight), weathering: Math.max(weathering, 0.35), roughness: p.roughness, grid: Math.max(5, Math.round(26 * context.style.detail)), tint }, context.rng.fork("stack"));
}

/** The parts that a theme brings. */
function dress({ p, context, small, add }: Site, rocks: Rock[], stone: MATHS.Material): void {
  const { rng, style, theme, surface } = context;
  const { detail } = style;
  // A split boulder has the steel and the sign on one half and the tree on the other.
  const [first, main] = [rocks[0]!, rocks.at(-1)!];
  const metal = theme.machinery > 0 ? surface({ name: "steel", color: "#7d8184", texture: oldSteel }) : null;
  const taken: Taken[] = [];
  if (theme.ornament > 0) {
    const radius = Math.min(p.width / rocks.length, p.height) * (0.16 + theme.ornament * 0.09);
    add(carving(main, { amount: theme.ornament, radius, height: p.height, detail, taken, tint: metal ? [1.25, 1.05, 0.75] : [1.3, 1.27, 1.2] }, rng.fork("carving")), metal ?? stone);
  }
  if (metal) add(anchors(main, { amount: theme.machinery, size: small, height: p.height, detail, taken }, rng.fork("anchors")).geometry(), metal);
  if (theme.decay > 0.3) {
    const wood = surface({ name: "root", color: "#857663", texture: deadWood });
    add(deadTree(first, { amount: theme.decay, size: small, height: p.height, detail }, rng.fork("tree")).geometry(), wood);
  }
}

const byteColor = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Triple;

export default defineGenerator({
  params,
  presets: {
    rounded: { width: 2.5, height: 1.75, depth: 2.2, joints: 14, weathering: 0.92, irregular: 0.32, ledges: 0, undercut: 0.3, peel: 0.4, sink: 0.12, rubble: 6 },
    sharp: { width: 2.7, height: 2.4, depth: 2.2, joints: 8, weathering: 0.06, irregular: 1, taper: 0.62, undercut: 0, ledges: 2, cracks: 0.3, peel: 0, roughness: 0.5, lichen: 0.25, moss: 0.05, rubble: 11, damp: 0.5, rust: 0.7, stone: "#a09a93" },
    slab: { width: 3.6, height: 0.85, depth: 2.4, joints: 9, weathering: 0.3, irregular: 0.55, taper: 0, undercut: 0, lean: 8, ledges: 3, cracks: 0.4, peel: 0.55, roughness: 0.45, lichen: 0.9, moss: 0.3, rubble: 5, stone: "#918e88" },
    split: { width: 2.8, height: 1.9, depth: 2.2, weathering: 0.66, irregular: 0.5, taper: 0.12, ledges: 1, split: 0.6, cracks: 0.5, peel: 0.55, lichen: 0.7, moss: 0.55, rubble: 8, damp: 0.75 },
    standing: { width: 1.25, height: 3.1, depth: 0.95, joints: 10, weathering: 0.4, irregular: 0.7, taper: 0.3, undercut: 0, lean: 5, ledges: 2, cracks: 0.35, peel: 0.3, roughness: 0.55, sink: 0.1, lichen: 0.8, moss: 0.2, rubble: 3, stone: "#96928c" },
  },
  groups: {
    Shape: ["taper", "undercut", "waist", "twist", "bend", "lean", "leanFront", "flatTop"],
    Size: ["width", "height", "depth", "sink"],
    Body: ["joints", "irregular", "ledges", "bumps", "roughness", "scoops", "scoopSize", "scoopDepth", "basin"],
    Layers: ["layers", "layerThick", "layerTilt", "layerColor"],
    Details: ["split", "splitPlace", "splitFacing", "wedged", "cracks", "crackWidth", "crackDepth", "peel"],
    Top: ["stacked", "stackWidth", "stackHeight", "snow", "snowThick"],
    Around: ["rubble", "rubbleSize", "rubbleSpread"],
    Material: ["rock", "stone", "crystals", "veins", "veinColor"],
    Age: ["weathering", "rust", "damp"],
    Plants: ["moss", "mossPlace", "mossThick", "mossColor", "lichen", "lichenSize", "lichenColor"],
  },
  build(p, context) {
    const { rng, style, surface } = context;
    const group = new MATHS.Group();
    const site: Site = {
      p,
      context,
      field: createField(Math.floor(rng.fork("field").range(1, 1e9))),
      size: Math.max(p.width, p.height, p.depth),
      small: Math.min(p.width, p.height, p.depth),
      bulk: Math.min(Math.max(p.width, p.height, p.depth), Math.min(p.width, p.height, p.depth) * 3),
      fine: style.detail > 0.35,
      weathering: clamp(p.weathering + style.exaggeration * 0.12, 0, 1),
      add(geometry, material) {
        if (geometry && geometry.getAttribute("position").count > 0) group.add(new MATHS.Mesh(geometry, material));
      },
    };
    const stone = surface({ name: "granite", color: p.stone, texture: granite({ crystal: p.crystals, rust: p.rust, kind: p.rock, veins: p.veins, vein: byteColor(p.veinColor) }) });
    const { rocks, stuck } = createRocks(site);
    for (const { mesh } of rocks) site.add(mesh.geometry, stone);
    site.add(stuck, stone);
    const { stones, seats } = balance(site, rocks);
    for (const { mesh } of stones) site.add(mesh.geometry, stone);
    grow(site, [...rocks, ...stones], seats);
    settle(site, rocks, stone);
    dress(site, rocks, stone);
    // A thin slab that leans far may stand on one corner over the ground.
    group.position.y = -Math.max(new MATHS.Box3().setFromObject(group).min.y, 0);
    return new MATHS.Group().add(group);
  },
});
