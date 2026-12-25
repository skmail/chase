import type { Rng } from "../../../kit/rng.ts";
import { aroundOpening, clamp, leanOver, mix, roomAt, sideOfDoor, smooth, type Site, type Spot } from "./place.ts";

export interface Runner {
  points: Spot[];
  /** Thickness at the start and at the end, as a radius. */
  from: number;
  to: number;
  kind: "trunk" | "limb" | "side" | "free" | "hanging";
  /** How far its leaves reach to the sides. */
  cover: number;
}
export interface Habit {
  stems: number;
  density: number;
  /** 0 to 1: a stem like a pencil, or like an arm. */
  age: number;
  wander: number;
  /** Width of the foot. */
  foot: number;
  hang: number;
  shoots: number;
  strings: number;
  cover: number;
  fat: number;
  fine: boolean;
}

/** Where the strings of a bean row are. */
export function stringPlaces(site: Site, count: number): number[] {
  return Array.from({ length: count }, (_, i) => mix(site.left, site.width / 2, (i + 0.5) / count));
}

export function grow(site: Site, habit: Habit, rng: Rng): Runner[] {
  const { stems, density, age, wander, cover, fat } = habit;
  const runners: Runner[] = [];
  const thick = mix(0.007, 0.062, age ** 1.4) * (1 + fat * 0.6) * clamp(site.height / 2.4, 0.45, 1.2);
  const [left, right] = [site.left + cover * 0.8, Math.max(site.right - cover * 0.8, site.left + cover)];
  const top = Math.max(site.top - (site.over > 0 ? 0.04 : cover * 0.7), site.height * 0.6);
  const step = clamp(site.height / (habit.fine ? 15 : 8), 0.05, 0.32);
  const phase = [rng.range(0, 6.3), rng.range(0, 6.3), rng.range(0, 6.3)] as const;
  /** Neighbours bend together, so they seldom cross. */
  const sway = (s: number, h: number) => wander * site.width * 0.1 * (Math.sin((h / site.height) * 4.2 + phase[0] + s * 0.8) + 0.45 * Math.sin((h / site.height) * 10 + phase[1] + s * 2.1));
  const margin = Math.max(cover * 0.45, 0.07);
  const narrow = site.opening !== null && site.opening.half + margin * 2 > site.width / 2;
  const settle = (s: number) => clamp(s, site.left + 0.02, site.right - 0.02);
  const free = (points: Spot[]) => {
    // What comes from behind the edge may start where a corner has no room for it.
    const start = Math.max(points.findIndex(({ s, h }) => h <= site.height || roomAt(site, s, h) >= 0.03), 0);
    const end = points.findIndex(({ s, h }, k) => k >= start && roomAt(site, s, h) < 0.03);
    return points.slice(start, end < 0 ? points.length : end);
  };
  const knots = rng.fork("knots");
  const add = (runner: Runner, first = 0) => {
    // No runner is quite straight, so two of them never lie side by side in one plane.
    const rough = runner.kind === "free" ? 0.003 : 0.008;
    runner.points = runner.points.map((spot, k) => (k === 0 ? spot : { s: clamp(spot.s + knots.range(-rough, rough), site.left, site.right), h: spot.h, out: spot.out + knots.range(0, rough) }));
    runner.points = free(narrow ? runner.points : aroundOpening(site, runner.points, margin * (0.8 + 0.07 * (runners.length % 9)), first));
    if (runner.points.length > 1) runners.push(runner);
    return runner;
  };

  const climbing = 1 - smooth((habit.hang - 0.15) / 0.75);
  const strings = stringPlaces(site, habit.strings);
  const count = strings.length > 0 ? strings.length : Math.max(Math.round((site.right - site.left) / mix(0.75, 0.42, density)), stems, 2);
  const limbs = climbing <= 0.02 ? 0 : Math.max(Math.round(count * climbing), 1);
  const trunks = Math.min(stems, limbs);
  const longest = rng.int(0, Math.max(limbs - 1, 0));
  const feet = Array.from({ length: trunks }, (_, i) => {
    const half = mix(0.06 + thick * trunks * 0.8, site.width * 0.42, habit.foot);
    return ((i + 0.5) / trunks - 0.5) * 2 * half + rng.range(-0.3, 0.3) * (half / trunks);
  });

  for (let i = 0; i < limbs; i++) {
    const r = rng.fork(`limb ${i}`);
    const string = strings[i];
    const trunk = Math.min(Math.floor((i / limbs) * trunks), trunks - 1);
    const lead = Math.floor((trunk * limbs) / trunks) + Math.floor(limbs / trunks / 2) === i || limbs === trunks;
    const start = string ?? feet[trunk]!;
    const goal = string ?? mix(left, right, clamp((i + 0.5 + r.range(-0.3, 0.3)) / limbs, 0, 1));
    const goesUp = i === longest ? 1 : string !== undefined ? r.range(0.8, 0.98) : 1 - r.range(0, 0.34) * (0.4 + Math.abs((2 * i + 1) / limbs - 1));
    // Beside a door every branch comes up with its trunk, and crosses high above the door in small steps.
    const first = string === undefined ? sideOfDoor(site, start) : 0;
    const crosses = first * goal < 0;
    const high = Math.max(top * (crosses ? Math.max(goesUp, 0.93) : goesUp), 0.2);
    const fork = string !== undefined || lead ? 0 : r.range(0.06, 0.24) * site.height;
    const steps = Math.max(Math.ceil((high - fork) / step), 3);
    const from = string !== undefined ? 0.006 : lead ? thick : thick * r.range(0.4, 0.65);
    const at = (h: number, lifts: boolean): Spot => {
      const t = clamp(h / high, 0, 1);
      const straight = string === undefined ? mix(start, goal, t ** 0.62 * smooth(t * 2 + 0.1)) + sway(goal, h) * smooth(t * 3) : start + Math.sin(h * 14 + i) * 0.022;
      return { s: settle(straight), h: h <= 0 ? -0.05 : h, out: string === undefined ? thick * mix(0.85, 0.25, t) + (lifts ? r.range(0, 0.006) : 0) + 0.004 : 0.05 + Math.cos(h * 14 + i) * 0.022 };
    };
    const parts = crosses ? steps * 2 : steps;
    const points = Array.from({ length: parts + 1 }, (_, k) => at(fork + ((high - fork) * k) / parts, true));
    points.push(...bentDown(points.at(-1)!, goal, first, steps, r));
    const limb = add({ points, from, to: 0.0028 * (1 + fat), kind: lead || string !== undefined ? "trunk" : "limb", cover }, first);
    if (string === undefined) addSides(limb, r);
  }

  /** A branch that has crossed above a door bends down on the other side under its own weight. */
  function bentDown(end: Spot, goal: number, first: number, steps: number, r: Rng): Spot[] {
    const { opening } = site;
    if (!opening || first * goal >= -opening.half || end.h - opening.high < margin * 1.4 + leanOver(opening)) return [];
    const [drop, away] = [(end.h - opening.low) * r.range(0.3, 0.68), r.range(0.12, 0.52)];
    return Array.from({ length: steps }, (_, k) => {
      const t = (k + 1) / steps;
      return { s: settle(goal - first * away * t), h: end.h - drop * t ** 1.4, out: 0.02 + thick * 0.25 + r.range(0, 0.006) };
    });
  }

  /** Thin runners leave a limb to the left and the right in turn, upwards, and shorter towards its end. */
  function addSides(limb: Runner, r: Rng): void {
    const every = density > 0.6 ? 2 : 3;
    const gap = (site.right - site.left) / limbs;
    for (let k = 1; k < limb.points.length - 1; k += every) {
      const begin = limb.points[k]!;
      if (begin.h < 0.1) continue;
      const turn = (k / every) % 2 < 1 ? 1 : -1;
      const length = gap * r.range(0.55, 1.25) + 0.1;
      const rise = r.range(0.35, 1.15);
      const bend = r.range(-0.25, 0.5);
      const points = Array.from({ length: 5 }, (_, j) => {
        const t = j / 4;
        const [s, h] = [begin.s + turn * length * t * (1 - bend * t * 0.4), begin.h + length * rise * t * (0.6 + bend * t)];
        return j === 0 ? begin : { s: settle(clamp(s, left - cover * 0.5, right + cover * 0.5)), h: Math.min(h, top), out: 0.006 + r.range(0, 0.008) };
      });
      add({ points, from: mix(limb.from, limb.to, k / limb.points.length) * 0.55, to: 0.0018 * (1 + fat), kind: "side", cover: cover * r.range(0.7, 1) });
    }
  }

  addHanging();
  addFree();
  return runners;

  function addHanging(): void {
    const strands = habit.hang < 0.03 ? 0 : Math.max(Math.round((habit.hang * (site.right - site.left)) / mix(0.3, 0.13, density)), 2);
    const deepest = Math.floor(strands * 0.4);
    if (strands > 0) {
      // They all come from one old stem that creeps along the edge.
      const parts = Math.max(Math.ceil((site.right - site.left) / step), 4);
      const points = Array.from({ length: parts + 1 }, (_, k): Spot => ({ s: mix(site.left + 0.03, site.right - 0.03, k / parts), h: site.height - 0.035 + 0.012 * Math.sin(k * 1.9 + phase[0]), out: 0.014 + 0.004 * Math.sin(k * 2.7) }));
      runners.push({ points, from: mix(0.006, 0.02, age) * (1 + fat * 0.6), to: 0.005, kind: "hanging", cover: 0.03 });
    }
    for (let i = 0; i < strands; i++) {
      const r = rng.fork(`strand ${i}`);
      const s0 = mix(left - cover * 0.4, right + cover * 0.4, (i + r.range(0.1, 0.9)) / strands);
      // Long and short strands stand in groups.
      const group = 0.55 + 0.32 * Math.sin((i / strands) * 9 + phase[2]) + r.range(-0.22, 0.13);
      const low = i === deepest && limbs === 0 ? -0.012 : site.height * (1 - clamp(group * mix(0.5, 1, habit.hang), 0.12, 0.96));
      const steps = Math.max(Math.ceil((site.top - low) / step), 4);
      const lift = r.range(0.02, 0.09) * clamp(site.height / 2, 0.3, 1);
      const [a, b] = [r.range(0, 6), r.range(0.02, 0.05)];
      const points = Array.from({ length: steps + 1 }, (_, k): Spot => {
        const t = k / steps;
        const h = mix(site.top - 0.02, low, t);
        return { s: clamp(s0 + Math.sin(t * 7 + a) * b * (0.4 + wander) * 2, site.left, site.right), h, out: h > site.height ? 0.02 : 0.02 + lift * smooth(t * 3) };
      });
      add({ points, from: mix(0.004, 0.014, age) * (1 + fat * 0.6), to: 0.0018 * (1 + fat), kind: "hanging", cover: cover * r.range(0.55, 0.8) });
    }
  }

  /** Young shoots that found no hold: they leave the wall, and their weight bends them down. */
  function addFree(): void {
    const homes = runners.filter(({ kind }) => kind !== "trunk" || habit.strings > 0);
    if (homes.length === 0) return;
    for (let i = 0; i < Math.round(habit.shoots * 16); i++) {
      const r = rng.fork(`shoot ${i}`);
      const home = r.pick(homes);
      const begin = home.points[Math.max(home.points.length - r.int(1, 2), 0)]!;
      const length = r.range(0.22, 0.5) * clamp(site.height / 2, 0.4, 1.2);
      const [turn, lift, fall] = [r.range(-0.7, 0.7), r.range(0.25, 0.6), r.range(0.4, 1.3)];
      const points = Array.from({ length: 6 }, (_, j): Spot => {
        const t = j / 5;
        const over = begin.h > site.height ? 0 : 1;
        return j === 0 ? begin : { s: begin.s + turn * length * t, h: Math.max(begin.h + over * length * (0.75 * t - fall * t * t), 0.03), out: begin.out + 0.05 * t + lift * length * Math.sin(t * 1.9) };
      });
      add({ points, from: 0.003 * (1 + fat), to: 0.0012 * (1 + fat), kind: "free", cover: 0 });
    }
  }
}
