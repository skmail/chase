/** What stands at the tip of a stem: a feathery plume, a brown cob, spikelets, or an umbrella of threads. */
import * as MATHS from "../../../maths/index.ts";
import type { Rng } from "../../../kit/rng.ts";
import type { Tint } from "../../../kit/shape.ts";
import { headPlace } from "../textures/leaf.ts";
import { KINDS } from "./kinds.ts";
import type { Bodies, Make } from "./plant.ts";
import { addStrap, clamp, dimmed, direction, flat, grow, mix } from "./strap.ts";

interface Tip {
  stem: readonly MATHS.Vector3[];
  leanAt: (t: number) => MATHS.Vector3;
  high: number;
  thick: number;
  light: number;
  turn: number;
  wind: MATHS.Vector3;
  fine: number;
}
/** Round ends on a straight cob. */
const bump = (t: number) => Math.sqrt(1 - (1 - Math.min(t, 1 - t, 0.13) / 0.13) ** 2);
const widthOfFan = (t: number) => 0.05 + 0.95 * t;

/** A cob round the stem, and the thin rest of the male flowers over it. Old cobs burst and lose wool. */
function addCob({ stems, cobs }: Bodies, { look, detail, fat }: Make, { stem, leanAt, high, thick, light, fine }: Tip, rng: Rng): void {
  const long = high * KINDS.cattail.headLong * rng.range(0.85, 1.15);
  const half = Math.max(long * 0.076, thick * 1.7) * (1 + fat);
  const tip = stem.at(-1)!;
  const from = leanAt(1);
  // The cob sits on the stem's tip, and goes on in its direction.
  const along = direction(from);
  const path = (detail > 0.5 ? [0, 0.012, 0.05, 0.13, 0.32, 0.5, 0.68, 0.87, 0.95, 0.988, 1] : [0, 0.06, 0.3, 0.7, 0.94, 1]).map((t) => tip.clone().addScaledVector(along, t * long - half * 0.6));
  const burst = clamp((look.age - 0.62) / 0.38) * rng.range(0.2, 1);
  const [one, two] = [rng.range(0, 6.28), rng.range(0.25, 0.7)];
  const wool = (t: number, angle: number) => burst * Math.exp(-(((t - two) / 0.24) ** 2)) * (0.5 + 0.5 * Math.cos(angle - one));
  cobs.tube(path, (t) => half * (0.3 + 0.7 * bump(t)), {
    sides: detail > 0.5 ? Math.round(8 + 6 * fine) : 6, crease: 100, shape: (t, angle) => 1 + 0.03 * Math.sin(angle * 3 + t * 9) + wool(t, angle) * (0.55 + 0.2 * Math.sin(angle * 7 + t * 31)),
    tint: (point, t) => {
      const pale = burst > 0 ? burst * Math.exp(-(((t - two) / 0.24) ** 2)) * (0.5 + 0.5 * Math.sin(point.x * 160 + point.z * 210 + point.y * 90)) : 0;
      return [light * (1 + pale * 1), light * (1 + pale * 1.5), light * (1 + pale * 2)];
    },
  });
  const top = path.at(-1)!;
  const spike = grow(top.clone(), long * rng.range(0.55, 0.85), 4, (t) => from.clone().multiplyScalar(1 + t * 0.4), -1);
  stems.tube([path.at(-3)!, ...spike], (t) => mix(thick * 0.55, thick * 0.3, t) * (t > 0.35 ? 1.5 - 0.9 * t : 1), { sides: detail > 0.5 ? 5 : 3, crease: 130, ends: [false, true], tint: () => [1.35, 0.98, 0.72] });
}

/** Threads that rise from one point, arch over and hang down: cards side by side make a round mop. */
function addUmbrella({ leaves, heads }: Bodies, make: Make, { stem, light, wind, turn, leanAt, fine }: Tip, rng: Rng): void {
  const { look, detail, fat, isPicture } = make;
  const tip = stem.at(-1)!;
  const long = look.height * KINDS.papyrus.headLong * rng.range(0.9, 1.12);
  const lean = leanAt(1).multiplyScalar(0.6);
  const fan = isPicture ? 0.3 : 0.16;
  for (const [ring, share] of [[0, 0.34], [1, 0.66]] as const) {
    const count = Math.max(Math.round((isPicture ? 19 : 26) * mix(0.55, 1, detail) * share * mix(1, 1.3, fine)), 3);
    for (let i = 0; i < count; i++) {
      const own = rng.fork(`fan ${ring} ${i}`);
      const out = flat(turn + ring * 0.7 + ((i + own.range(-0.2, 0.2)) / count) * Math.PI * 2);
      const [open, fall] = ring === 0 ? [own.range(0.15, 0.4), own.range(0.7, 1.1)] : [own.range(0.6, 0.95), own.range(1, 1.5)];
      const tint: Tint = [light * own.range(0.95, 1.1), light * own.range(0.98, 1.08), light * 0.95];
      addStrap(isPicture ? heads : leaves, {
        path: grow(tip, long * own.range(0.88, 1.08), detail > 0.5 ? 5 : 3, (t) => lean.clone().addScaledVector(out, open + fall * t ** 1.4).addScaledVector(wind, 1.1 * t), 0.01),
        across: new MATHS.Vector3(-out.z, 0, out.x), out, tint: (t) => dimmed(tint, mix(0.75, 1.08, t)), sky: 1,
        half: isPicture ? (t) => long * fan * widthOfFan(t) : (t) => long * fan * (1 + fat) * 0.22 * (1 - 0.6 * t),
        place: isPicture ? headPlace(make.headMetres, i, widthOfFan) : (t, side) => [t * long, side * long * fan * 0.2],
      });
    }
  }
}

export function addHead(bodies: Bodies, make: Make, tip: Tip, rng: Rng): void {
  const { look, detail, fat, isPicture } = make;
  const kind = KINDS[look.kind];
  if (kind.head === "cob") return addCob(bodies, make, tip, rng);
  if (kind.head === "umbrella") return addUmbrella(bodies, make, tip, rng);
  const { stem, leanAt, high, light, wind, fine, thick } = tip;
  const long = high * kind.headLong * rng.range(0.85, 1.15);
  // It hangs over to one side, with the wind.
  const side = flat(rng.range(0, 6.28));
  const nod = kind.head === "cluster" ? 0.5 : 0.75;
  const start = stem.at(-1)!.clone();
  // The lower part of the picture lies along the stem.
  if (kind.head === "spikes") start.lerp(stem.at(-2)!, 0.6);
  const path = grow(start, long, detail > 0.5 ? 4 : 3, (t) => leanAt(1).multiplyScalar(0.9).addScaledVector(side, (kind.head === "cluster" ? 0.45 : 0.08) + nod * t * t).addScaledVector(wind, 0.5 * t), 0.012);
  if (!isPicture) {
    bodies.cobs.tube(path, (t) => long * kind.headWide * 0.3 * (1 + fat) * Math.max(Math.sin(Math.PI * Math.min(0.06 + t * 0.94, 0.97)), 0.08), { sides: 6, crease: 80, tint: () => [light, light, light] });
    return;
  }
  bodies.stems.tube(path.slice(0, 3), (t) => thick * kind.taper * mix(0.9, 0.3, t), { sides: 3, crease: 130, ends: [false, true], tint: () => [1.2, 1, 0.75] });
  const sheets = fine > 0 ? 3 : 2;
  for (let i = 0; i < sheets; i++) {
    const out = flat(tip.turn + (i * Math.PI) / sheets);
    const width = (t: number) => (kind.head === "plume" ? mix(0.5, 1, clamp(t * 3)) * mix(1, 0.6, clamp((t - 0.6) / 0.4)) : 1);
    addStrap(bodies.heads, {
      path, across: new MATHS.Vector3(-out.z, 0, out.x), out, sky: 0.9, tint: () => [light, light, light],
      half: (t) => long * Math.max(kind.headWide, 0.25) * 0.5 * width(t), place: headPlace(make.headMetres, i + Math.floor(tip.turn * 3), width),
    });
  }
}
