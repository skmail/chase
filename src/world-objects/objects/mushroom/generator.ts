import * as MATHS from "../../maths/index.ts";
import { type BuildContext, choice, color, defineGenerator, num, type Values } from "../../kit/contract.ts";
import type { Ground } from "../../kit/places.ts";
import type { Rng } from "../../kit/rng.ts";
import { Skin } from "../../kit/shape.ts";
import stump from "../tree-stump/generator.ts";
import { addBeads, addMoss, addProbes, addThreads, type Crowned, mouldOf } from "./parts/extras.ts";
import { clamp, mix, mixTint, shade, tintOf } from "./parts/form.ts";
import { bracketsOf, groupOf } from "./parts/group.ts";
import { addBracket, addMushroom, fitCap, type Kind, type Skins } from "./parts/one.ts";
import { addWarts } from "./parts/warts.ts";
import { mossTexture, trimTexture } from "./textures/around.ts";
import { skinTexture, stemTexture, underTexture } from "./textures/flesh.ts";

const params = {
  height: num("Height", 0.16, 0.06, 4, 0.01),
  capWidth: num("Cap width / height", 0.86, 0.12, 1.6, 0.01),
  opening: num("Cap: closed, bell, dome, flat, funnel", 0.55, 0, 1, 0.01),
  capTall: num("Low to tall cap", 0.92, 0.5, 1.8, 0.01),
  peak: num("Middle: sunken to pointed", 0, -1, 1, 0.01),
  flesh: num("Thin to thick flesh", 0.4, 0, 1, 0.01),
  roll: num("Edge: turned up to rolled in", 0.12, -1, 1, 0.01),
  waves: num("Wavy edge", 0.14, 0, 1, 0.01),
  pleats: num("Grooves at the edge", 0.2, 0, 1, 0.01),
  under: choice("Below the cap", "gills", ["gills", "pores"]),
  gills: num("Gills", 112, 24, 160, 4),
  gillDepth: num("Depth of the gills", 0.45, 0.1, 1, 0.01),
  stemThick: num("Stem thickness / height", 0.105, 0.02, 0.5, 0.005),
  taper: num("Stem: wider at the foot", 0.25, -0.5, 1, 0.01),
  bulb: num("Bulb", 0.55, 0, 1, 0.01),
  bend: num("Bent stem", 0.12, 0, 1, 0.01),
  ribs: num("Ribbed stem", 0.12, 0, 1, 0.01),
  bands: num("Bands on the bulb", 0.6, 0, 1, 0.01),
  ring: num("Ring", 0.6, 0, 1, 0.01),
  ringHeight: num("Height of the ring", 0.72, 0.3, 0.9, 0.01),
  warts: num("Warts", 62, 0, 120, 1),
  wartSize: num("Wart size", 0.8, 0.3, 1.4, 0.01),
  wartHeight: num("Flat to high warts", 0.55, 0.1, 1, 0.01),
  zones: num("Rings of colour", 0, 0, 1, 0.01),
  streaks: num("Streaks to the edge", 0.12, 0, 1, 0.01),
  fade: num("Colour of the edge runs up", 0.4, 0, 1, 0.01),
  growth: choice("Grows on", "ground", ["ground", "wood"]),
  group: num("Neighbours", 0, 0, 22, 1),
  spread: num("They stand apart", 0.35, 0, 1, 0.01),
  least: num("Size of the smallest", 0.4, 0.15, 1, 0.01),
  moss: num("Moss", 0, 0, 1, 0.01),
  age: num("Old and dry", 0.08, 0, 1, 0.01),
  tears: num("Torn edge", 0, 0, 1, 0.01),
  bites: num("Eaten edge", 0, 0, 1, 0.01),
  skin: color("Cap", "#a8241a"),
  edge: color("Edge of the cap", "#c8511f"),
  scraps: color("Warts and ring", "#efe6d2"),
  gill: color("Gills", "#f4ead2"),
  stem: color("Stem", "#e9dfc8"),
  green: color("Moss", "#626b3c"),
};
type Settings = Values<typeof params>;

/** A member of the group. Young ones are more closed, and nobody is quite like the next. */
function kindOf(p: Settings, scale: number, { style, theme }: BuildContext, rng: Rng): Kind {
  const fat = style.exaggeration;
  const height = p.height * scale;
  const young = (1 - scale) * 0.3;
  const vary = scale === 1 ? 0 : 1;
  const age = clamp(p.age + (style.wear - 0.35) * 0.15 + rng.range(-0.06, 0.06) * vary);
  const tone = 1 + rng.range(-0.1, 0.1) * vary;
  const flesh = mixTint(shade(tintOf(p.scraps), 0.97), tintOf(p.gill), age * 0.8);
  const [skin, edge, stem, gill, scraps] = [tintOf(p.skin), tintOf(p.edge), tintOf(p.stem), tintOf(p.gill), tintOf(p.scraps)];
  const wide = p.capWidth * (1 + fat * 0.18) * (1 + rng.range(-0.12, 0.12) * vary);
  return {
    height,
    capRadius: Math.max((height * wide) / 2, 0.003),
    cap: {
      opening: clamp(p.opening - young * Math.min(p.opening * 1.6, 1) + rng.range(-0.05, 0.05) * vary),
      capTall: p.capTall * (1 + rng.range(-0.08, 0.08) * vary),
      peak: p.peak,
      roll: clamp(p.roll + rng.range(-0.08, 0.08) * vary, -1, 1),
      waves: clamp(p.waves + age * 0.12 + theme.decay * 0.25),
      pleats: p.pleats,
      flesh: clamp(p.flesh + fat * 0.3),
      tears: clamp(p.tears + theme.decay * 0.35),
      bites: clamp(p.bites + theme.decay * 0.3),
    },
    look: { skin: shade(skin, tone), edge: shade(edge, tone), flesh, gill: mixTint(gill, shade(gill, 0.42), age), fade: p.fade, zones: p.zones, streaks: p.streaks, pleats: p.pleats, age },
    below: { pores: p.under === "pores", gills: p.gills * mix(0.55, 1, scale) * (1 - fat * 0.45), gillDepth: p.gillDepth * (1 + fat * 0.3) },
    stem: { radius: (height * p.stemThick * (1 + fat * 0.35)) / 2, taper: p.taper, bulb: p.bulb, ribs: p.ribs, bands: p.bands, tone: shade(stem, tone), flesh, age },
    bend: p.bend,
    ring: { size: p.ring, at: p.ringHeight, tint: scraps },
    warts: { count: p.warts * mix(0.5, 1, scale) * (1 - fat * 0.35), size: p.wartSize * (1 + fat * 0.25), height: p.wartHeight, tint: scraps },
  };
}

/** Free ground on all four sides of the group. */
function groundsAround(reach: number): Ground[] {
  const [wide, deep] = [Math.max(reach * 2.2, 0.6), Math.max(reach * 1.4, 0.45)];
  return [0, 1, 2, 3].map((k) => {
    const turn = (k * Math.PI) / 2;
    const far = reach + 0.02 + deep / 2;
    return { at: new MATHS.Vector3(Math.sin(turn) * far, 0, Math.cos(turn) * far), width: k % 2 ? wide * 0.8 : wide, depth: deep, turn };
  });
}

/** Triangles for the whole object. */
const budgetOf = (detail: number) => (detail > 0.8 ? 42_000 : detail > 0.5 ? 25_000 : detail > 0.35 ? 9_000 : 2_500);

/** Everybody gets a share by size, but small ones need more than their size says. */
function sharesOf(scales: readonly number[], budget: number): number[] {
  const weights = scales.map((scale) => scale ** 1.2);
  const all = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => (budget * weight) / all);
}

function growOnGround(p: Settings, skins: Skins, context: BuildContext): { crowned: Crowned[]; reach: number; wood: null } {
  const { rng, style } = context;
  const main = kindOf(p, 1, context, rng.fork("kind 0"));
  const { cap, join } = fitCap(main, false, rng.fork("mushroom 0"));
  const members = groupOf(p.group, p.spread, Math.max(p.least, Math.min(0.025 / p.height, 1)), { cap: cap.radius, foot: main.stem.radius * (1 + p.bulb), height: p.height, low: 1 - (cap.top - Math.min(cap.bottom, join)) / p.height }, rng.fork("group"));
  const shares = sharesOf(members.map(({ scale }) => scale), budgetOf(style.detail));
  const xs = members.map(({ x }) => x);
  const zs = members.map(({ z }) => z);
  const [mx, mz] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  let reach = 0;
  const crowned = members.map(({ scale, x, z, footX, footZ }, i) => {
    const kind = i === 0 ? main : kindOf(p, scale, context, rng.fork(`kind ${i}`));
    const foot = new MATHS.Vector3(footX - mx, -p.height * 0.02, footZ - mz);
    const one = addMushroom(skins, kind, foot, new MATHS.Vector3(x - mx, 0, z - mz), shares[i]!, rng.fork(`mushroom ${i}`));
    reach = Math.max(reach, Math.hypot(foot.x, foot.z) + one.stem!.foot);
    return one;
  });
  addThreads(skins.stem, crowned.map(({ stem }) => stem!.path[0]!), p.height);
  return { crowned, reach, wood: null };
}

/** Brackets sit where a ray from outside meets the bark. */
function growOnWood(given: Settings, skins: Skins, context: BuildContext): { crowned: Crowned[]; reach: number; wood: MATHS.Object3D } {
  const { rng, style, use } = context;
  const usual = 0.56;
  // Thinner wood than this is a twig.
  const p = { ...given, height: Math.max(given.height, 0.24) };
  const size = p.height / usual;
  const wood = use(stump, { height: usual, width: 0.42, roots: 5, rootLength: 0.4, flare: 0.35, moss: clamp(0.08 + p.moss * 0.8), broken: p.age > 0.5 ? 0.6 : 0, tilt: 0.25 }, rng.int(1, 3));
  wood.scale.multiplyScalar(size);
  // Its drawing stays in metres when the wood is made larger or smaller.
  wood.traverse((part) => {
    if (!(part instanceof MATHS.Mesh)) return;
    part.geometry = part.geometry.clone();
    const { uv } = part.geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * size, uv.getY(i) * size);
  });
  wood.updateMatrixWorld(true);
  const main = kindOf(p, 1, context, rng.fork("kind 0"));
  main.capRadius = Math.min(main.capRadius, p.height * 0.42);
  const trunk = 0.21 * size;
  const brackets = bracketsOf(p.group, p.spread, Math.max(p.least, Math.min(0.03 / p.height, 1)), { cap: main.capRadius, trunk: trunk + main.capRadius * 0.4, height: p.height }, rng.fork("brackets"));
  const shares = sharesOf(brackets.map(({ scale }) => scale), budgetOf(style.detail));
  const ray = new MATHS.Raycaster();
  const crowned = brackets.map(({ scale, angle, up }, i) => {
    const kind = kindOf(p, scale, context, rng.fork(`kind ${i}`));
    kind.capRadius = Math.min(kind.capRadius, p.height * 0.42 * scale);
    const out = new MATHS.Vector3(Math.cos(angle), 0, Math.sin(angle));
    ray.set(out.clone().multiplyScalar(p.height * 3).setY(up * p.height), out.clone().negate());
    const [hit] = ray.intersectObject(wood, true);
    const from = hit?.point ?? out.clone().multiplyScalar(trunk).setY(up * p.height);
    return addBracket(skins, kind, from, out, shares[i]!, rng.fork(`mushroom ${i}`));
  });
  return { crowned, reach: p.height * 0.75, wood };
}

export default defineGenerator({
  params,
  presets: {
    "red cap": {},
    "forest bolete": {
      height: 0.14, capWidth: 0.98, opening: 0.54, capTall: 0.8, flesh: 0.95, roll: 0.3, waves: 0.12, pleats: 0, under: "pores", gillDepth: 0.55, stemThick: 0.3, taper: 0.45, bulb: 0.42, bend: 0.08, ribs: 0.1, bands: 0, ring: 0, warts: 0,
      streaks: 0.05, fade: 0.5, group: 2, spread: 0.1, least: 0.4, skin: "#6d4426", edge: "#a3764a", scraps: "#e8dcc0", gill: "#d8c98c", stem: "#cdb48c",
    },
    "slim group": {
      height: 0.13, capWidth: 0.27, opening: 0.36, capTall: 0.85, peak: 0.3, flesh: 0.1, roll: -0.12, waves: 0.06, pleats: 0.75, gills: 48, gillDepth: 0.4, stemThick: 0.035, taper: 0.2, bulb: 0, bend: 0.4, ribs: 0, bands: 0, ring: 0, warts: 0,
      streaks: 0.3, fade: 0.75, group: 13, spread: 0.05, least: 0.45, skin: "#8a5a34", edge: "#cbb08a", scraps: "#e6dac2", gill: "#d8c9ac", stem: "#a98560",
    },
    "flat and old": {
      height: 0.13, capWidth: 1.32, opening: 0.86, capTall: 1, peak: 0.12, flesh: 0.3, roll: -0.35, waves: 0.42, pleats: 0.35, gills: 104, gillDepth: 0.62, stemThick: 0.1, taper: 0.1, bulb: 0.12, bend: 0.4, ribs: 0.3, bands: 0, ring: 0.16, ringHeight: 0.7, warts: 0,
      streaks: 0.45, fade: 0.6, age: 0.7, tears: 0.4, bites: 0.22, skin: "#8d6b47", edge: "#b79a70", scraps: "#e2d4b8", gill: "#a5805c", stem: "#c2ab86",
    },
    "closed and young": {
      height: 0.09, capWidth: 0.72, opening: 0.03, capTall: 0.98, flesh: 0.6, roll: 0, waves: 0.03, pleats: 0, stemThick: 0.42, taper: 0.15, bulb: 0.6, bend: 0.03, ribs: 0.05, bands: 0.45, ring: 0, warts: 84, wartSize: 0.95, wartHeight: 0.8,
      streaks: 0, fade: 0.2, moss: 0.35, age: 0,
    },
    "shelf mushrooms": {
      height: 0.52, capWidth: 0.6, opening: 0.7, capTall: 0.95, flesh: 0.35, roll: 0.05, waves: 0.42, pleats: 0.1, under: "pores", gillDepth: 0.25, warts: 0, ring: 0, zones: 0.6, streaks: 0.15, fade: 0.45, growth: "wood", group: 9, spread: 0.3, least: 0.4, moss: 0.2,
      skin: "#7d4a28", edge: "#d6b98c", scraps: "#efe3c8", gill: "#e2d3b0", stem: "#cdb48c",
    },
    "blue fantasy": {
      height: 0.34, capWidth: 0.52, opening: 0.38, capTall: 0.85, peak: 1, flesh: 0.2, roll: -0.55, waves: 0.12, pleats: 0.55, gills: 64, gillDepth: 0.55, stemThick: 0.055, taper: 0.9, bulb: 0.3, bend: 0.85, ribs: 0.2, bands: 0, ring: 0.42, ringHeight: 0.62, warts: 34, wartSize: 0.62, wartHeight: 0.3,
      streaks: 0.25, fade: 0.8, group: 4, spread: 0.4, least: 0.3, skin: "#27457f", edge: "#6fa3bd", scraps: "#d5e2df", gill: "#b9d3d6", stem: "#b9c6cc",
    },
    giant: {
      height: 3.2, capWidth: 1.2, opening: 0.6, capTall: 0.8, peak: 0.15, flesh: 0.55, roll: 0.3, waves: 0.2, pleats: 0.25, gills: 128, gillDepth: 0.55, stemThick: 0.17, taper: 1, bulb: 0.1, bend: 0.22, ribs: 0.8, bands: 0, ring: 0.5, ringHeight: 0.66, warts: 26, wartSize: 0.9, wartHeight: 0.35,
      streaks: 0.15, fade: 0.55, group: 3, spread: 0.3, least: 0.2, skin: "#a5542f", edge: "#d09a5c", scraps: "#ecdfc4", gill: "#e8d6b4", stem: "#d8c6a2",
    },
  },
  groups: {
    Size: ["height", "capWidth", "stemThick"],
    Shape: ["opening", "capTall", "peak", "flesh"],
    Rim: ["roll", "waves", "pleats"],
    Details: ["under", "gills", "gillDepth"],
    Stem: ["taper", "bulb", "bend", "ribs", "bands", "ring", "ringHeight"],
    Top: ["warts", "wartSize", "wartHeight"],
    Pattern: ["zones", "streaks", "fade"],
    Around: ["growth", "group", "spread", "least", "moss"],
    Age: ["age", "tears", "bites"],
  },
  places: { ground: "Ground" },
  build(p, context) {
    const { rng, style, theme, surface, fill } = context;
    const skins = { cap: new Skin(), gills: new Skin(), stem: new Skin() };
    const [moss, trim] = [new Skin(), new Skin()];
    const group = new MATHS.Group();
    const isWood = p.growth === "wood";
    const grown = isWood ? growOnWood(p, skins, context) : growOnGround(p, skins, context);
    if (grown.wood) group.add(grown.wood);
    const { crowned, reach } = grown;
    if (p.moss > 0 && !isWood) addMoss(moss, Math.max(reach, 0.012), Math.max(crowned[0]!.stem?.foot ?? reach, 0.005), p.moss, style.detail, rng.fork("moss"));

    const largest = crowned.slice(0, 3);
    largest.forEach((one, i) => {
      const own = rng.fork(`theme ${i}`);
      if (theme.ornament > 0.15) addBeads(trim, one, theme.ornament, style.detail, own.fork("beads"));
      if (theme.machinery > 0 && i === 0) addProbes(trim, one, theme.machinery, style.detail, own.fork("probes"));
      if (theme.decay > 0) addWarts(skins.gills, one.cap, one.place, { count: 5 + theme.decay * 9, size: 0.42, height: 0.22, tint: mouldOf(tintOf(p.gill)) }, 1600 * style.detail, own.fork("mould"));
    });

    // The drawings grow with the mushroom, or a giant one would show hundreds of small tiles.
    const metres = Number(((isWood ? p.height * p.capWidth : p.height) * 1.5).toPrecision(2));
    const surfaces = [
      [skins.cap, surface({ name: "mushroom skin", color: "#ffffff", texture: skinTexture(metres, p.age) })],
      [skins.gills, surface({ name: "mushroom gills", color: "#ffffff", texture: underTexture(metres, p.under === "pores") })],
      [skins.stem, surface({ name: "mushroom stem", color: "#ffffff", texture: stemTexture(metres, p.age) })],
      [moss, surface({ name: "mushroom moss", color: p.green, texture: mossTexture(metres) })],
      [trim, surface({ name: "mushroom trim", color: theme.machinery > 0.3 ? "#8b8880" : "#a37c4c", texture: trimTexture(metres) })],
    ] as const;
    for (const [skin, material] of surfaces) if (skin.triangles > 0) group.add(new MATHS.Mesh(skin.geometry(), material));
    group.add(fill("ground", groundsAround(reach)));
    return group;
  },
});
