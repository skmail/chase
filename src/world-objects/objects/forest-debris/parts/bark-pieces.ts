/** Plates of bark that fell off a trunk: furrowed outside, smooth inside, bent as the trunk was, with torn ends. */
import type { Rng } from "../../../kit/rng.ts";
import type { Skin, Tint } from "../../../kit/shape.ts";
import { cloudAt } from "../../../kit/soil.ts";
import { clamp, ease, Form, mix, scaled, type V3, v3 } from "./form.ts";
import { headingOf } from "./litter.ts";
import { type Pile, type Places, shareOf } from "./pile.ts";
import { type Spec, steps } from "./spec.ts";
import { growMoss, type Skins } from "./timber.ts";

interface Plate {
  long: number;
  wide: number;
  thick: number;
  /** Turn from one side to the other, in radians. */
  turn: number;
  /** Both ends and both sides, as parts of the size, at a place from -1 to 1. */
  end: (across: number, which: 0 | 1) => number;
  side: (along: number, which: 0 | 1) => number;
  bow: number;
  twist: number;
  /** Furrows of the outside at a place in metres, 0 to 1. */
  relief: (x: number, z: number) => number;
}

function plateOf(s: Spec, rng: Rng): Plate {
  const long = s.barkLength * rng.range(0.55, 1.3);
  const wide = Math.min(s.barkWidth * rng.range(0.65, 1.25), long * 0.9);
  const [a, b, c] = [rng.range(0, 90), rng.range(0, 90), rng.range(0, 90)];
  // Torn along the fibres: long steps on the ends, small ones on the sides.
  const torn = (at: number, k: number) => cloudAt(at * 2.6 + a + k * 11, b, 0) * 0.62 + cloudAt(at * 7 + c, k * 5, a) * 0.38;
  return {
    long, wide, thick: Math.min(s.barkThick * rng.range(0.75, 1.25), wide * 0.16),
    turn: clamp(s.barkCurl * rng.range(0.7, 1.2) * 5.4, 0.12, 5.6),
    end: (across, which) => s.barkRagged * 0.42 * torn(across, which) + 0.1 * s.barkRagged * across * (which ? 1 : -1),
    side: (along, which) => s.barkRagged * 0.3 * torn(along * 1.6, which + 3),
    bow: rng.range(-0.05, 0.045), twist: rng.range(-0.25, 0.25),
    relief: (x, z) => {
      const [u, v] = [x * 62 + a, z * 15 + b];
      const furrow = Math.abs(cloudAt(u + cloudAt(v * 1.6, a, 0) * 2.4, v, c) - 0.5) * 2;
      return clamp(furrow * 1.5) * s.furrows;
    },
  };
}

/** The two sides of a plate. The outer one looks up. */
function sheets(p: Plate, rows: number, columns: number, tone: number): { outer: Form; inner: Form; rim: number[] } {
  const [outer, inner] = [new Form(), new Form()];
  const radius = p.wide / p.turn;
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= columns; c++) {
      const [across, along] = [(c / columns) * 2 - 1, (r / rows) * 2 - 1];
      const near = p.side(along, across < 0 ? 0 : 1);
      const x = across * (1 - near) * (p.wide / 2);
      const z = along * (1 - p.end(across, along < 0 ? 0 : 1)) * (p.long / 2);
      const angle = x / radius + p.twist * (z / p.long);
      const rim = Math.min((1 - Math.abs(across)) * columns, (1 - Math.abs(along)) * rows);
      // Worn thin at the rim. A rolled plate winds inwards a little, so its two sides never meet.
      const thick = p.thick * mix(0.4, 1, ease(0, 4, rim));
      const wound = radius * (1 - Math.max(Math.abs(x / radius) - 2, 0) * 0.13);
      const high = p.bow * p.long * (1 - (z / (p.long / 2)) ** 2);
      const relief = p.relief(x, z);
      const place = (reach: number) => v3(Math.sin(angle) * reach, Math.cos(angle) * reach - radius + high, z);
      const shade = tone * mix(0.62, 1.12, relief);
      outer.point(place(wound + thick * mix(0.25, 0.62, relief)), x, z, [shade, shade, shade]);
      const pale = tone * mix(0.9, 1.12, cloudAt(x * 40, 7, z * 12));
      inner.point(place(wound - thick * 0.5), x, z, [pale * 0.68, pale * 0.67, pale * 0.69]);
    }
  }
  const wide = columns + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const [a, b] = [r * wide + c, (r + 1) * wide + c];
      outer.quad(a, b, b + 1, a + 1);
      inner.quad(a, a + 1, b + 1, b);
    }
  }
  // Around the rim, counter-clockwise seen from the outside.
  const rim = [
    ...Array.from({ length: rows }, (_, r) => r * wide), ...Array.from({ length: columns }, (_, c) => rows * wide + c),
    ...Array.from({ length: rows }, (_, r) => (rows - r) * wide + columns), ...Array.from({ length: columns }, (_, c) => columns - c),
  ];
  return { outer, inner, rim };
}

/** The broken edge between the two sides, which shows the layers of the bark. */
function closeRim(skin: Skin, outer: Form, inner: Form, rim: readonly number[], tone: number): void {
  const dark: Tint = [tone * 0.72, tone * 0.6, tone * 0.5];
  let along = 0;
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % rim.length]!;
    const [p, q, r, t] = [outer.points[a]!, outer.points[b]!, inner.points[b]!, inner.points[a]!];
    const next = along + p.distanceTo(q);
    const [high, low] = [p.distanceTo(t), q.distanceTo(r)];
    skin.triangle([p, r, q], [[high, along], [0, next], [low, next]], { tints: [dark, scaled(dark, 1.3), dark] });
    skin.triangle([p, t, r], [[high, along], [0, along], [0, next]], { tints: [dark, scaled(dark, 1.3), scaled(dark, 1.3)] });
    along = next;
  });
}

export function addBarkPieces(skins: Skins, s: Spec, places: Places, pile: Pile): void {
  for (let i = 0; i < s.barkPieces; i++) {
    const rng = s.rng.fork(`bark ${i}`);
    const plate = plateOf(s, rng);
    const tone = rng.range(0.84, 1.12);
    const [rows, columns] = [steps(s.detail, 17, 4), steps(s.detail, 13, 4)];
    const { outer, inner, rim } = sheets(plate, rows, columns, tone);
    const isTurned = rng.chance(s.barkTurned);
    const heading = headingOf(s, rng) + rng.range(-0.3, 0.3);
    const spot = places.free(rng, Math.max(plate.long, plate.wide) * 0.42, shareOf(s.barkPieces), 24);
    const lean = rng.range(-0.12, 0.12);
    const place = (p: V3) => {
      if (isTurned) p.set(p.x, -p.y, -p.z);
      const [y, z] = [p.y, p.z];
      p.set(p.x, y * Math.cos(lean) - z * Math.sin(lean), y * Math.sin(lean) + z * Math.cos(lean));
      // Its length runs along the heading.
      p.set(p.z * Math.cos(heading) + p.x * Math.sin(heading) + spot.x, p.y, p.z * Math.sin(heading) - p.x * Math.cos(heading) + spot.z);
    };
    for (const p of [...outer.points, ...inner.points]) place(p);
    const all = [...outer.points, ...inner.points];
    // It lies on its lowest places, which go a little into the ground.
    const { settle } = pile.rest(all, all.map(() => 0.0022), v3(Math.cos(heading), 0, Math.sin(heading)));
    const isLow = pile.height(spot.x, spot.z) < 1e-4;
    for (const p of all) {
      settle(p);
      p.y -= isLow ? 0.0036 : 0.0024;
    }
    for (const form of [outer, inner]) for (let k = 0; k < form.triangles.length; k += 3) pile.addFace(form.points[form.triangles[k]!]!, form.points[form.triangles[k + 1]!]!, form.points[form.triangles[k + 2]!]!, 1);
    inner.addTo(skins.wood);
    closeRim(skins.wood, outer, inner, rim, tone);
    outer.spareEdges();
    const moss = isTurned || s.detail < 0.15 ? undefined : growMoss(skins, outer, { s, most: plate.thick * 1.6, rng: rng.fork("moss") });
    outer.addTo(skins.bark, moss);;
  }
}
