import * as MATHS from "../../maths/index.ts";
import { choice, color, defineGenerator, num } from "../../kit/contract.ts";
import riverStones from "../river-stones/generator.ts";
import { bodiesOf, meshesOf, plantCopy, type Paint } from "./parts/copy.ts";
import { addGauge } from "./parts/gauge.ts";
import { KIND_NAMES, KINDS } from "./parts/kinds.ts";
import { spotsOf, tallOf } from "./parts/patch.ts";
import { addReed, addShoot } from "./parts/plant.ts";
import { clamp, flat, mix } from "./parts/strap.ts";

/** Different plants that the copies are made of. */
const FORMS = 6;
/** Plants at the edge that one sees by themselves, so none is a copy. */
const SINGLE = 6;
const MOST = 420;
/** Broken and fallen plants with a form of their own. Beyond that, copies are broken, and nothing more falls. */
const [MOST_BROKEN, MOST_FALLEN] = [30, 15];

/** Heads and broken stems are dealt out evenly, so a small patch gets its part of them too. */
const isDealt = (i: number, first: number, share: number) => Math.floor((i + 1) * share + first) > Math.floor(i * share + first);

export default defineGenerator({
  params: {
    kind: choice("Kind", "reed", KIND_NAMES),
    height: num("Height", 2.3, 0.3, 5, 0.05),
    width: num("Width of the patch", 1.35, 0.1, 6, 0.05),
    row: num("Row along a bank", 0, 0, 1, 0.01),
    density: num("How dense", 1.25, 0.1, 2, 0.01),
    heads: num("Stems with a head", 0.5, 0, 1, 0.01),
    leafLong: num("Length of the leaves", 1, 0.4, 1.6, 0.01),
    leafWide: num("Width of the leaves", 1, 0.5, 2, 0.01),
    bend: num("Leaves bend over", 0.5, 0, 1, 0.01),
    wind: num("Wind", 0.08, 0, 1, 0.01),
    windFrom: num("Wind direction", 180, 0, 355, 5),
    age: num("Green to dry", 0.08, 0, 1, 0.01),
    tips: num("Dry tips", 0.3, 0, 1, 0.01),
    broken: num("Broken stems", 0.04, 0, 1, 0.01),
    fallen: num("Fallen stems", 0.02, 0, 1, 0.01),
    shoots: num("Young shoots", 5, 0, 30, 1),
    leaf: color("Leaf", "#6d8a40"),
    stem: color("Stem", "#93a058"),
    head: color("Head", "#c4ab90"),
    straw: color("Straw", "#b8a680"),
  },
  presets: {
    bed: {},
    cattails: { kind: "cattail", height: 2, width: 1.3, density: 0.95, heads: 0.42, bend: 0.4, tips: 0.25, broken: 0.05, shoots: 4, leaf: "#66874a", stem: "#8a9c5a", head: "#6b412a" },
    single: { height: 1.9, width: 0.55, density: 0.45, heads: 0.75, bend: 0.62, leafLong: 1.15, shoots: 3, broken: 0, fallen: 0 },
    sedge: { kind: "sedge", height: 0.75, width: 0.4, density: 1, heads: 0.16, bend: 0.62, shoots: 0, broken: 0.02, fallen: 0, tips: 0.4, leaf: "#718c3c", head: "#6e4c2e" },
    papyrus: { kind: "papyrus", height: 2.5, width: 1.2, density: 0.95, heads: 1, shoots: 3, broken: 0.05, fallen: 0, wind: 0.05, leaf: "#769a48", stem: "#6f8f45", head: "#a08050" },
    winter: { height: 2.1, width: 1.3, density: 0.75, heads: 0.7, leafLong: 0.8, bend: 0.85, age: 1, tips: 0.8, broken: 0.28, fallen: 0.1, shoots: 0, head: "#cdbfa8" },
    bank: { kind: "bulrush", height: 1.5, width: 3, row: 0.95, density: 0.95, heads: 0.6, broken: 0.05, fallen: 0.01, shoots: 9, stem: "#5f7f42", head: "#8f7354" },
    storm: { height: 2.4, width: 1.3, density: 0.95, heads: 0.6, wind: 0.78, windFrom: 170, broken: 0.09, fallen: 0.05, shoots: 2, leaf: "#64813f" },
    giant: { kind: "giant", height: 4.2, width: 1.3, density: 1.4, heads: 0.45, bend: 0.55, shoots: 6, broken: 0, fallen: 0, leaf: "#5f8848", stem: "#8f9f58", head: "#cdb999" },
  },
  groups: {
    Size: ["kind", "height", "width", "row", "density"],
    Leaves: ["leafLong", "leafWide", "bend", "wind", "windFrom", "leaf"],
    Stem: ["heads", "stem", "head"],
    Age: ["age", "tips", "broken", "fallen", "shoots", "straw"],
  },
  build(p, context) {
    const { rng, style, theme, surface, use } = context;
    const kind = KINDS[p.kind];
    const angle = (p.windFrom * Math.PI) / 180;
    const paint: Paint = { ...p, windX: -Math.cos(angle) * p.wind, windZ: -Math.sin(angle) * p.wind };
    const { bodies, make } = bodiesOf(paint, context);
    const ground = { width: p.width, depth: p.width * mix(1, 0.17, p.row), row: p.row };
    const area = (Math.PI / 4) * ground.width * ground.depth;
    const sparse = mix(0.4, 1, clamp((style.detail - 0.2) / 0.8));
    const count = Math.round(clamp(area * kind.dense * p.density * sparse, 3, MOST));
    const spots = spotsOf(count, ground, rng.fork("spots"), rng.range(0, 6));
    const group = new MATHS.Group();
    const [brokenShare, fallenShare] = [clamp(p.broken + theme.decay * 0.12), clamp(p.fallen + theme.decay * 0.06)];
    const deal = rng.fork("deal");
    const [headOf, breakOf, fallOf] = [deal.range(0, 1), deal.range(0, 1), deal.range(0, 1)];

    let [snapped, down] = [0, 0];
    spots.forEach(({ at, out, way }, i) => {
      const own = rng.fork(`plant ${i}`);
      const isEdge = i >= count - SINGLE;
      const hasHead = isDealt(i, headOf, p.heads);
      const lies = isDealt(i, fallOf, fallenShare) && down < MOST_FALLEN;
      const isBroken = !lies && isDealt(i, breakOf, brokenShare);
      const tall = tallOf(out, kind.low, own);
      const lean = kind.splay * out * own.range(0.6, 1.3);
      const snap = isBroken ? own.range(0.5, 0.72) : 0;
      if (isEdge || lies || (isBroken && snapped < MOST_BROKEN)) {
        if (lies) down++;
        if (isBroken) snapped++;
        // Stems fall into the patch, where the others stand less close, or with the wind.
        const inwards = flat(way + Math.PI + own.range(-0.9, 0.9)).add(new MATHS.Vector3(paint.windX, 0, paint.windZ).multiplyScalar(2.5));
        const to = lies ? Math.atan2(inwards.z, inwards.x) : way + own.range(-0.5, 0.5);
        addReed(bodies, make, { root: at, tall: lies ? tall * 0.8 : tall, lean: flat(to, lean + (lies ? 0.12 : 0.03)), hasHead: hasHead || lies || isBroken, leafy: isBroken || lies ? 0.6 : 1, snap, lies: lies ? down : 0, fine: isEdge ? 1 : 0.3 }, own);
        return;
      }
      // With wind all of them bend one way, so a copy turns only a little.
      const calm = (1 - p.wind) ** 6;
      const turn = kind.splay > 0.3 ? -way * calm + own.range(-0.4, 0.4) : own.range(-Math.PI, Math.PI) * calm + own.range(-0.25, 0.25);
      const form = i % FORMS;
      const step = kind.splay > 0.3 ? 3 : 1;
      const copy = use(plantCopy, { ...paint, hasHead: hasHead ? 1 : 0, leafy: 0.8, snap: isBroken ? 0.6 : 0, splay: Math.round((Math.ceil(out * step) / step) * kind.splay * 100) / 100, tall: 1 }, 1 + form);
      copy.position.copy(at);
      copy.rotation.y = turn;
      copy.scale.setScalar(tall);
      group.add(copy);
    });
    const edge = spotsOf(Math.max(Math.round(p.shoots * mix(0.6, 1, style.detail)), 0), { ...ground, width: ground.width + 0.25, depth: ground.depth + 0.25 }, rng.fork("shoots"), 1);
    for (const [i, { at, way }] of edge.entries()) {
      const own = rng.fork(`shoot ${i}`);
      const rim = new MATHS.Vector3(Math.cos(way) * (ground.width / 2 + 0.05), 0, Math.sin(way) * (ground.depth / 2 + 0.05));
      addShoot(bodies, make, at.lerp(rim, 0.75), p.height * own.range(0.07, 0.24), own);
    }
    group.add(meshesOf(bodies, make, paint, surface));

    // The gauge is enough where a theme has machines too.
    if (theme.ornament > 0 && theme.machinery === 0) {
      const [wide, deep] = [ground.width + 0.35, ground.depth + 0.35];
      group.add(use(riverStones, { count: 13, largest: Math.min(wide * 0.14, 0.24), sizes: 0.3, width: wide, depth: deep, heap: 0, hollow: 0.93, flat: 0.3, veins: 0.2 }, 3, 0.4));
    }
    if (theme.machinery > 0) group.add(addGauge(new MATHS.Vector3(ground.width / 2 + 0.12, 0, ground.depth / 2 + 0.08), Math.min(p.height * 0.62, 1.5), style, surface));

    // What the wind lays to one side still stands close to the middle.
    const box = new MATHS.Box3().setFromObject(group);
    const [size, middle] = [box.getSize(new MATHS.Vector3()), box.getCenter(new MATHS.Vector3())];
    const off = Math.hypot(middle.x, middle.z);
    const allowed = Math.max(size.x, size.y, size.z) * 0.12;
    if (off > allowed) group.position.set(-middle.x * (1 - allowed / off), 0, -middle.z * (1 - allowed / off));
    return new MATHS.Group().add(group);
  },
});
