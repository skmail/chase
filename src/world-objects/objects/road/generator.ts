import * as MATHS from "../../maths/index.ts";
import { choice, color, defineGenerator, num, toggle, type BuildContext } from "../../kit/contract.ts";
import { Skin, type Tint } from "../../kit/shape.ts";
import { addCover, addDrains, addHole, addPipe, addPosts, addRubble, type Site } from "./parts/fittings.ts";
import { addEnds, Sheet } from "./parts/ground.ts";
import { addTufts } from "./parts/grass.ts";
import { addAge, addMarks, Spots } from "./parts/marks.ts";
import { planRoad } from "./parts/plan.ts";
import { clamp, lanesOf, LAYOUTS, mix } from "./parts/plan-kit.ts";
import { reliefOf } from "./parts/relief.ts";
import { addSide, groundsOf, type SideLook } from "./parts/strips.ts";
import { GROUND_PIXELS, GROUND_SIZES, GROUNDS, nothing, PAINT_PIXELS } from "./textures/ground.ts";
import { earthPixel, ironPixel, kerbPixel, PAVEMENT_PIXELS, PAVEMENTS } from "./textures/side.ts";

/** Below this width a pavement is a shoulder of earth and grass. */
const NARROWEST = 0.8;

const bytes = (hex: string) => {
  const value = parseInt(new MATHS.Color(hex).getHexString(), 16);
  return { r: value >> 16, g: (value >> 8) & 255, b: value & 255 };
};

const share = (x: number, y: number) => Math.min(x / Math.max(y, 0.02), 1.5);
/** The road seen through the paint, as a shade of the paint. */
function ratioOf(road: string, paint: string): Tint {
  const [a, b] = [new MATHS.Color(road), new MATHS.Color(paint)];
  return [share(a.r, b.r), share(a.g, b.g), share(a.b, b.b)];
}

/** Lines beside the middle of each wheel track. A wide road has many tracks, and each one gets fewer lines. */
function nearTracks(fine: boolean, lanes: number): number[] {
  if (fine) return lanes > 2 ? [-0.26, -0.08, 0.08, 0.26] : [-0.26, -0.15, -0.05, 0.05, 0.15, 0.26];
  return lanes > 2 ? [] : [-0.2, 0, 0.2];
}

/** What a theme brings: turned posts along the kerb, or a pipe along the outer edge. */
function dress(site: Site, skins: { kerb: Skin; metal: Skin }, { ornament, machinery }: BuildContext["theme"]): void {
  const { strips } = site.plan;
  const standing: MATHS.Vector3[] = [];
  if (ornament > 0) for (const strip of strips) addPosts(site, skins.kerb, strip, ornament, standing);
  if (machinery > 0) addPipe(site, skins.metal, strips.at(-1)!, machinery);
}

/** A green strip has no gutter, and a narrow one has thin kerbs. */
const islandLook = (look: SideLook, { width }: Site["plan"]["strips"][number]): SideLook => ({ ...look, gutter: 0, kerbWidth: Math.min(look.kerbWidth, width * 0.45) });

/** Middle of the piece on the ground. */
function middleOf({ strips, place }: Site["plan"]): MATHS.Vector3 {
  const box = new MATHS.Box3();
  for (const { stations } of strips) for (const { at, out } of stations) box.expandByPoint(place(at[0], at[1], 0)).expandByPoint(place(out[0], out[1], 0));
  return box.getCenter(new MATHS.Vector3()).setY(0);
}

/** The surfaces of roads, also for the ground beside them. */
export { GROUND_PIXELS, GROUND_SIZES } from "./textures/ground.ts";

export default defineGenerator({
  // The road runs along z. All ends are cut straight, and pieces with the same width, crown, kerbs and sides fit together.
  params: {
    length: num("Length", 10, 4, 24, 0.1),
    lanes: num("Lanes", 2, 1, 6, 1),
    laneWidth: num("Lane width", 3.25, 2.2, 3.8, 0.05),
    thickness: num("Thickness", 0.08, 0.05, 0.4, 0.01),
    crown: num("Crown", 0.05, 0, 0.14, 0.005),
    median: num("Green strip in the middle", 0, 0, 6, 0.1),

    layout: choice("Piece", "straight", LAYOUTS),
    angle: num("Angle of the curve", 60, 10, 180, 1),
    radius: num("Radius of the curve", 12, 4, 40, 0.5),
    corner: num("Radius of the corners", 3, 0.4, 8, 0.1),
    circle: num("Radius of the turning circle", 5.5, 3, 10, 0.1),
    bay: num("Depth of the parking bay", 2.2, 0.5, 5, 0.1),

    leftWidth: num("Pavement on the left", 2.2, 0, 4, 0.05),
    rightWidth: num("Pavement on the right", 2.2, 0, 4, 0.05),
    kerbHeight: num("Kerb height", 0.12, 0.02, 0.22, 0.005),
    kerbWidth: num("Kerb width", 0.15, 0.08, 0.35, 0.01),
    gutter: num("Width of the gutter", 0.3, 0, 0.5, 0.01),
    shoulder: num("Shoulder without pavement", 0.9, 0.3, 2.5, 0.05),
    bank: num("Height of the shoulder", 0.04, 0, 0.6, 0.01),
    grass: num("Grass", 0.5, 0, 1, 0.01),

    middle: choice("Middle line", "dashes", ["none", "dashes", "line", "double line"]),
    edgeLines: toggle("Edge lines", true),
    stopLines: toggle("Stop lines", false),
    zebra: toggle("Zebra crossing", false),
    arrows: toggle("Arrows", false),
    lineWidth: num("Line width", 0.12, 0.06, 0.3, 0.01),
    dash: num("Dash length", 1.25, 0.4, 4, 0.05),

    ground: choice("Road surface", "asphalt", GROUNDS),
    pavement: choice("Pavement surface", "slabs", PAVEMENTS),
    covers: num("Manhole covers", 1, 0, 4, 1),
    drains: num("Drains", 2, 0, 6, 1),

    paintWear: num("Worn paint", 0.3, 0, 1, 0.01),
    patches: num("Patches", 1, 0, 8, 1),
    cracks: num("Cracks", 0.15, 0, 1, 0.01),
    holes: num("Holes", 0, 0, 8, 1),
    ruts: num("Wheel ruts", 0.04, 0, 1, 0.01),
    puddles: num("Puddles", 0, 0, 5, 1),
    weeds: num("Grass in the cracks", 0, 0, 1, 0.01),
    dirt: num("Dirt at the edges", 0.25, 0, 1, 0.01),
    age: num("Age", 0.25, 0, 1, 0.01),

    roadColor: color("Road", "#6b6a68"),
    paintColor: color("Paint", "#dedbd0"),
    pavementColor: color("Pavement", "#a8a49b"),
    kerbColor: color("Kerb", "#b0aca3"),
    earthColor: color("Earth", "#8b7b62"),
    grassColor: color("Grass", "#838a5e"),
    ironColor: color("Covers and drains", "#5c5b59"),
  },
  groups: {
    Size: ["length", "lanes", "laneWidth", "thickness", "crown", "median"],
    Shape: ["layout", "angle", "radius", "corner", "circle", "bay"],
    Around: ["leftWidth", "rightWidth", "kerbHeight", "kerbWidth", "gutter", "shoulder", "bank", "grass"],
    Pattern: ["middle", "edgeLines", "stopLines", "zebra", "arrows", "lineWidth", "dash"],
    Material: ["ground", "pavement"],
    Details: ["covers", "drains"],
    Age: ["paintWear", "patches", "cracks", "holes", "ruts", "puddles", "weeds", "dirt", "age"],
  },
  presets: {
    "city street": {},
    "crossing with zebra stripes": { layout: "crossing", length: 18.4, corner: 2.4, leftWidth: 2.6, rightWidth: 2.6, zebra: true, stopLines: true, edgeLines: false, covers: 1, drains: 4, patches: 1, paintWear: 0.22, crown: 0.07 },
    curve: { layout: "curve", angle: 75, radius: 11, leftWidth: 0, rightWidth: 1.8, shoulder: 1.2, bank: 0.12, edgeLines: true, middle: "line", drains: 3, covers: 1, thickness: 0.1 },
    "wide avenue": { layout: "parking bay", length: 18, lanes: 4, median: 5, grass: 0.85, laneWidth: 3.3, leftWidth: 3.6, rightWidth: 3.2, bay: 2.3, arrows: true, middle: "double line", lineWidth: 0.14, dash: 1.8, gutter: 0.35, kerbWidth: 0.2, covers: 2, drains: 4, pavement: "blocks", crown: 0.1, age: 0.12, cracks: 0, patches: 0, paintWear: 0.12, dirt: 0.1, pavementColor: "#b3a893", roadColor: "#5f5f5e" },
    "cobbled lane": { length: 8, lanes: 1, laneWidth: 3, leftWidth: 1, rightWidth: 1, kerbHeight: 0.07, kerbWidth: 0.22, gutter: 0.36, crown: 0.06, thickness: 0.12, ground: "cobbles", pavement: "blocks", middle: "none", edgeLines: false, covers: 0, drains: 1, patches: 0, cracks: 0, ruts: 0.12, weeds: 0.35, age: 0.5, dirt: 0.45, roadColor: "#86807a", pavementColor: "#9c958a", kerbColor: "#a09a90" },
    "country road": { length: 12, lanes: 2, laneWidth: 2.8, leftWidth: 0, rightWidth: 0, shoulder: 1.9, bank: 0.22, grass: 0.8, edgeLines: true, middle: "dashes", dash: 1.5, thickness: 0.1, covers: 0, drains: 0, patches: 3, cracks: 0.4, dirt: 0.6, age: 0.5, paintWear: 0.5, weeds: 0.3, roadColor: "#767470" },
    "dirt track": { length: 8, lanes: 1, laneWidth: 3, leftWidth: 0, rightWidth: 0, shoulder: 1, bank: 0.34, grass: 0.7, ground: "dirt", middle: "none", edgeLines: false, thickness: 0.24, crown: 0.06, covers: 0, drains: 0, patches: 0, cracks: 0.2, holes: 1, ruts: 0.85, puddles: 1, weeds: 0.8, dirt: 0.3, age: 0.6, roadColor: "#91816a" },
    "old and broken": { layout: "dead end", length: 17, laneWidth: 2.7, circle: 5, leftWidth: 1.4, rightWidth: 1.4, kerbHeight: 0.14, gutter: 0.25, thickness: 0.16, covers: 1, drains: 2, patches: 5, cracks: 1, holes: 5, ruts: 0.3, puddles: 2, weeds: 1, dirt: 0.9, age: 1, paintWear: 0.75, middle: "line", roadColor: "#7a7772", pavementColor: "#979186", kerbColor: "#a19b8f" },
  },
  places: { pavement: "Around" },
  build(p, context) {
    const { rng, style, theme, surface, fill } = context;
    const { detail, exaggeration: fat } = style;
    const fine = detail >= 0.45;
    const age = clamp(p.age + (style.wear - 0.35) * 0.3 + theme.decay * 0.4, 0, 1);
    const cracks = clamp(p.cracks + theme.decay * 0.4, 0, 1);
    const hard = p.ground === "asphalt" || p.ground === "concrete";
    const side = (width: number) => (width < NARROWEST ? { width: p.shoulder, paved: false } : { width, paved: true });
    const sides = [side(p.leftWidth), side(p.rightWidth)] as const;
    const kerbWidth = p.kerbWidth * (1 + fat * 0.4);

    const lanes = Math.round(p.lanes);
    const { half, at: laneAt } = lanesOf(p);
    const tracks = Array.from({ length: lanes }, (_, lane) => [-1, 1].map((wheel) => laneAt(lane + 0.5) + wheel * 0.76)).flat();
    const rut = Math.min(p.ruts * (hard ? 0.05 : 0.13) * (1 + fat * 0.3), p.thickness * 0.75);
    const near = nearTracks(fine, lanes);
    const plan = planRoad({ ...p, kerbWidth, sides, detail }, rut > 0.004 ? tracks.flatMap((u) => near.map((d) => u + d)) : []);
    const { height, shade, wave } = reliefOf(plan, { ...p, tracks, rut, age, hard }, rng.fork("waves"));

    const skins = { ground: new Skin(), paint: new Skin(), kerb: new Skin(), pavement: new Skin(), earth: new Skin(), metal: new Skin() };
    const look: SideLook = { gutter: p.gutter, kerbWidth, kerbHeight: p.kerbHeight * (1 + fat * 0.35), bank: p.bank * (1 + fat * 0.3), age, dirt: p.dirt, fine, wave };
    const sheet = new Sheet(plan, height, shade);
    const site: Site = { sheet, plan, height, look, fat };
    addMarks(sheet, plan, { ...p, lineWidth: p.lineWidth * (1 + fat * 0.6), rim: ratioOf(p.roadColor, p.paintColor), bay: plan.bay, fine });

    const spots = new Spots(plan, p.gutter + 0.1);
    const coverSpots = rng.fork("covers");
    for (let i = 0; i < Math.round(p.covers); i++) {
      const at = spots.find(coverSpots, 0.4, 1);
      if (at) addCover(site, skins.metal, at, 0.34);
    }
    const holeSpots = rng.fork("holes");
    const holes = Math.round((p.holes + theme.decay * 2.4) * (fine ? 1 : 0.5));
    for (let i = 0; i < holes; i++) {
      const size = holeSpots.range(0.16, 0.48) * (fine ? 1 : 1.3);
      const at = spots.find(holeSpots, size * 1.3, 1);
      const depth = Math.min(mix(0.035, 0.11, size), p.thickness * 0.62);
      if (at) addHole(site, skins.ground, at, { size, depth, wet: i < Math.round(p.puddles) }, holeSpots.fork(`${i}`));
    }
    addAge(sheet, spots, { patches: hard ? Math.round(p.patches * (fine ? 1 : 0.3)) : 0, cracks, puddles: Math.round(p.puddles), stains: hard ? Math.round((1 + age * 4) * (fine ? 1 : 0.4)) : 0, hard, fine }, rng.fork("age"));

    const size = GROUND_SIZES[p.ground];
    sheet.build(skins, size.metres);
    const [left, right] = sides.map(({ paved }) => half - (paved && p.gutter > 0.04 ? p.gutter : 0)) as [number, number];
    addEnds(skins.ground, plan, height, [0.001 - left, right - 0.001]);
    for (const strip of plan.strips) addSide(skins, plan, strip, height, look);
    for (const strip of plan.islands) addSide(skins, plan, strip, height, islandLook(look, strip));

    addDrains(site, skins.metal, Math.round(p.drains), rng.fork("drains"));
    dress(site, skins, theme);
    const lumps = (holes * 1.6 + theme.decay * 9) / plan.strips.length;
    plan.strips.forEach((strip, i) => addRubble(site, skins.ground, strip, Math.ceil(lumps * (fine ? 1 : 0.4)), rng.fork(`rubble ${i}`)));

    const group = new MATHS.Group();
    // Thick drawn styles have only the short grass of the drawing.
    for (const tuft of fine && fat < 0.4 ? addTufts(context, site, { ...p, weeds: clamp(p.weeds + theme.decay * 0.4, 0, 1) }) : []) group.add(tuft);
    const worn = { age, cracks: hard || p.ground === "dirt" ? cracks : 0 };
    const plain = { draw: nothing, relief: nothing };
    const walk = PAVEMENT_PIXELS[p.pavement];
    const materials: Record<keyof typeof skins, () => MATHS.Material> = {
      ground: () => surface({ name: `road ${p.ground}`, color: p.roadColor, texture: { ...size, ...plain, pixel: GROUND_PIXELS[p.ground], vars: worn } }),
      paint: () => surface({ name: `paint on ${p.ground}`, color: p.paintColor, texture: { ...size, ...plain, pixel: PAINT_PIXELS[p.ground], vars: { ...worn, ...bytes(p.roadColor), paintWear: clamp(p.paintWear + theme.decay * 0.25, 0, 1) } } }),
      kerb: () => surface({ name: "kerb", color: p.kerbColor, texture: { metres: 1, reliefDepth: 0.005, ...plain, pixel: kerbPixel, vars: { age } } }),
      pavement: () => surface({ name: `pavement ${p.pavement}`, color: p.pavementColor, texture: { metres: 1.8, reliefDepth: walk.reliefDepth, ...plain, pixel: walk.pixel, vars: { age, cracks: cracks * 0.7 } } }),
      earth: () => surface({ name: "earth", color: p.earthColor, texture: { metres: 2.4, reliefDepth: 0.02, ...plain, pixel: earthPixel, vars: { grass: p.grass, ...bytes(p.grassColor) } } }),
      metal: () => surface({ name: "iron", color: p.ironColor, texture: { metres: 0.5, reliefDepth: 0.004, ...plain, pixel: ironPixel, vars: { age } } }),
    };
    for (const [name, skin] of Object.entries(skins) as [keyof typeof skins, Skin][]) if (skin.triangles > 0) group.add(new MATHS.Mesh(skin.geometry(), materials[name]()));
    // Lamps, benches and signs come from whoever builds the street.
    group.add(fill("pavement", groundsOf(plan, plan.strips, height, look)));
    const middle = middleOf(plan);
    for (const child of group.children) child.position.sub(middle);
    return group;
  },
});
