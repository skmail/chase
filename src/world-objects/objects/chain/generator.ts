import * as MATHS from "../../maths/index.ts";
import { choice, color, defineGenerator, num, toggle } from "../../kit/contract.ts";
import { Skin } from "../../kit/shape.ts";
import { addChainLine, addRopeLine, type Plan, type Skins } from "./parts/line.ts";
import { hempPixel } from "./textures/hemp.ts";
import { ironPixel } from "./textures/iron.ts";

const nothing = () => {};
/** Sliders move a texture in steps, so they do not draw a hundred pictures. */
const inSteps = (value: number) => Math.round(value * 20) / 20;

export default defineGenerator({
  params: {
    kind: choice("Kind", "chain", ["chain", "rope"]),
    form: choice("Lies or hangs", "between two points", ["between two points", "straight down", "on the ground", "coil", "around a post"]),
    length: num("Length", 2.3, 0.6, 9, 0.05),
    link: num("Link length", 0.075, 0.03, 0.25, 0.005),
    rope: num("Rope thickness", 0.024, 0.01, 0.08, 0.001),
    wire: num("Link thickness", 0.095, 0.065, 0.118, 0.001),
    linkWide: num("Link width", 2.9, 2.45, 4.2, 0.05),
    weld: num("Weld on the links", 0.5, 0, 1, 0.05),
    stud: toggle("Stud in the links", false),
    lay: num("Turn of the strands", 6.6, 5, 10, 0.1),
    slack: num("Slack", 0.2, 0, 0.75, 0.01),
    tilt: num("One end higher", 0, 0, 0.8, 0.01),
    lies: num("Part on the ground", 0, 0, 0.75, 0.01),
    heap: num("Heap", 0.3, 0, 1, 0.01),
    coilWide: num("Coil radius", 0.24, 0.08, 0.7, 0.01),
    coilHigh: num("Coil height", 0.5, 0, 1, 0.01),
    turns: num("Turns around the post", 3, 0.5, 7, 0.25),
    post: num("Post radius", 0.12, 0.04, 0.3, 0.01),
    start: choice("Start", "wall plate", ["nothing", "ring", "wall plate"]),
    end: choice("End", "nothing", ["nothing", "hook", "shackle", "ring"]),
    fitting: num("Fitting size", 1, 0.7, 1.8, 0.05),
    knots: num("Knots in the rope", 0, 0, 6, 1),
    whipping: toggle("Bound rope ends", true),
    rust: num("Rust", 0.3, 0, 1, 0.01),
    wear: num("Wear and dirt", 0.35, 0, 1, 0.01),
    fray: num("Frayed ends", 0.2, 0, 1, 0.01),
    metalColor: color("Metal", "#55524e"),
    ropeColor: color("Rope", "#a39274"),
  },
  groups: {
    Size: ["kind", "length", "link", "rope"],
    Shape: ["form", "slack", "tilt", "lies", "heap", "coilWide", "coilHigh"],
    Around: ["turns", "post"],
    Pattern: ["wire", "linkWide", "weld", "stud", "lay"],
    Equipment: ["start", "end", "fitting", "knots", "whipping"],
    Age: ["rust", "wear", "fray"],
  },
  presets: {
    "hanging chain": {},
    "chain on the ground": { form: "on the ground", length: 4.4, link: 0.06, wire: 0.1, heap: 0.9, start: "nothing", rust: 0.75, wear: 0.4 },
    "chain with hook": { form: "straight down", length: 1.1, link: 0.07, wire: 0.105, linkWide: 2.75, end: "hook", fitting: 1.4, rust: 0.15, wear: 0.7, metalColor: "#66645f" },
    "heavy anchor chain": { form: "on the ground", length: 4.6, link: 0.25, wire: 0.088, linkWide: 3.3, stud: true, heap: 0.12, start: "nothing", end: "shackle", fitting: 1.3, rust: 0.5, wear: 0.5, weld: 0.2 },
    "rope coil": { kind: "rope", form: "coil", length: 8.6, rope: 0.026, coilWide: 0.2, coilHigh: 0.75, start: "nothing", fray: 0.15 },
    "hanging rope with knot": { kind: "rope", form: "straight down", length: 1.9, rope: 0.034, knots: 1, fray: 0.5, whipping: false, wear: 0.3, fitting: 1.1 },
  },
  places: { end: "Load" },
  mounted: true,
  build(p, { rng, style, theme, surface, fill }) {
    const { detail, exaggeration: fat } = style;
    const plan: Plan = { ...p, detail, budget: (p.kind === "chain" ? 13_000 : 12_500) * detail ** (p.kind === "chain" ? 1.75 : 1.65) };
    const skins: Skins = { metal: new Skin(), dark: new Skin(), rope: new Skin(), twine: new Skin() };
    const job = { skins, plan, extras: theme, rng };
    const radius = (p.rope / 2) * (1 + fat * 0.7);
    const spot = p.kind === "chain"
      ? (() => {
          const long = p.link * (1 + fat * 0.45);
          const wire = long * Math.min(p.wire * (1 + fat * 0.25), 0.122);
          return addChainLine({ kind: "chain", long, wire, reach: Math.min(p.linkWide * wire, long / 2 - wire * 1.6), stud: p.stud, weld: p.weld, wear: p.wear }, job);
        })()
      : addRopeLine({ kind: "rope", radius, lay: p.lay, knots: p.knots, whipping: p.whipping, fray: Math.max(p.fray, theme.decay * 0.6) }, job);

    const rust = inSteps(Math.max(p.rust, theme.decay * 0.7));
    const tile = Math.min(Math.max(Math.round((p.kind === "chain" ? p.link * 4 : p.rope * 5) * 20) / 20, 0.15), 0.6);
    const fibre = (yarns: number) => ({ draw: nothing, relief: nothing, pixel: hempPixel, vars: { yarns, dirt: inSteps(p.wear) }, tuning: { wear: 0.4 } });
    const iron = { draw: nothing, relief: nothing, pixel: ironPixel, reliefDepth: 0.0008, tuning: { wear: 0.3, gaps: 0.5 } };
    const materials: Record<keyof Skins, () => MATHS.Material> = {
      metal: () => surface({ name: "iron", color: p.metalColor, texture: { ...iron, metres: tile, vars: { rust } } }),
      dark: () => surface({ name: "cast iron", color: `#${new MATHS.Color(p.metalColor).multiplyScalar(0.62).getHexString()}`, texture: { ...iron, metres: 0.6, vars: { rust: inSteps(rust * 0.8) } } }),
      rope: () => surface({ name: "hemp", layered: true, color: p.ropeColor, texture: { ...fibre(44), metres: Math.max(Math.round(radius * 9 * 50) / 50, 0.04), reliefDepth: Math.round(radius * 900) / 10_000 } }),
      twine: () => surface({ name: "twine", layered: true, color: `#${new MATHS.Color(p.ropeColor).lerp(new MATHS.Color("#5d4a35"), 0.3).getHexString()}`, texture: { ...fibre(30), metres: 0.06, reliefDepth: 0.0004 } }),
    };
    const object = new MATHS.Group();
    for (const name of Object.keys(skins) as (keyof Skins)[]) if (skins[name].triangles > 0) object.add(new MATHS.Mesh(skins[name].geometry(), materials[name]()));

    // It is empty. A lamp or a load hangs under the end, and on the ground it stands beside it.
    const box = new MATHS.Box3().setFromObject(object);
    const size = box.getSize(new MATHS.Vector3());
    const middle = box.getCenter(new MATHS.Vector3());
    const room = 0.6;
    const load = fill("end", [{ at: spot.hangs ? spot.at.clone() : new MATHS.Vector3(box.max.x + room / 2, 0, spot.at.z), width: room, depth: room }]);
    if (spot.hangs && load.children.length > 0) {
      const own = new MATHS.Box3().setFromObject(load);
      if (!own.isEmpty()) load.position.add(new MATHS.Vector3(spot.at.x - (own.min.x + own.max.x) / 2, spot.at.y - own.max.y, spot.at.z - (own.min.z + own.max.z) / 2));
      box.union(new MATHS.Box3().setFromObject(load));
    }
    object.add(load);
    object.position.set(-middle.x, spot.hangs ? Math.max(size.x, size.y, size.z) * 0.012 - box.min.y : 0, -middle.z);
    return new MATHS.Group().add(object);
  },
});
