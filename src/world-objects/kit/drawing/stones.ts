/** Laid stones in a drawing: `stonesOf(x, y, { courses: 7, across: 5, … })` is the wall of masonry.ts, on the graphics card too. */
import type { Masonry, MasonryPoint } from "../masonry.ts";
import { num, Num, type Value } from "./num.ts";

export const SPEC = ["courses", "across", "irregular", "joint", "layout"] as const satisfies readonly (keyof Masonry)[];
/** So many numbers has a wall in what the card gets: where its stones begin, and what else the card must know of it. */
export const HEADER = 4;

/** What is at a point of the wall, see `masonry`. How it is laid may follow from the settings of the surface, but not from the point. */
export function stonesOf(x: Num, y: Num, spec: Readonly<Record<keyof Masonry, Value>>): Record<keyof MasonryPoint, Num> {
  const laid = SPEC.map((name) => num(spec[name]));
  if (laid.some(({ byX, byY, byItem }) => byX || byY || byItem)) throw new Error("A wall cannot be laid in another way at each point");
  const seen = new Num("stones", [x, y, ...laid]);
  const of = (field: keyof MasonryPoint) => new Num("of", [seen], { field });
  return { height: of("height"), stone: of("stone"), id: of("id"), x: of("x"), y: of("y") };
}

/** The same steps as in masonry.ts. */
export const STONES = `
struct Stones { height: f32, stone: f32, id: f32, x: f32, y: f32 }
fn stones(at: vec2f, wall: u32) -> Stones {
  let start = u32(given[wall]);
  let courses = given[wall + 1u];
  let irregular = given[wall + 3u];
  let place = fract(at / 1024.0) * courses;
  let cell = min(vec2u(floor(place / courses * 64.0)), vec2u(63u));
  let list = start + (cell.y * 64u + cell.x) * 2u;
  let first = start + u32(given[list]);
  var height = 0.0;
  var rim = 0.0;
  var seen = 0u;
  for (var i = 0u; i < u32(given[list + 1u]); i++) {
    let one = first + i * 3u;
    let own = start + u32(given[one]);
    let p = place + vec2f(given[one + 1u], given[one + 2u]);
    let edges = own + 8u;
    let ends = edges + u32(given[own + 6u]) * 4u;
    var face = 1e9;
    for (var k = 0u; k < u32(given[own + 7u]); k++) {
      let facet = ends + k * 3u;
      face = min(face, given[facet] + dot(p - vec2f(given[own + 4u], given[own + 5u]), vec2f(given[facet + 1u], given[facet + 2u])));
    }
    if (face + 0.1 < height) { continue; }
    var reaches = true;
    for (var k = edges; k < ends; k += 4u) { if (dot(p, vec2f(given[k], given[k + 1u])) - given[k + 2u] < -0.12) { reaches = false; break; } }
    if (!reaches) { continue; }
    let bump = fbm(at + vec2f(given[own + 2u], given[own + 3u]), vec2i(vec2f(2.0, 3.0) * courses), 7);
    var lost = 0.0;
    for (var k = edges; k < ends; k += 4u) {
      let inside = dot(p, vec2f(given[k], given[k + 1u])) - given[k + 2u] + bump * 0.09 * (0.25 + irregular);
      if (inside <= 0.0) { lost = 1.0; break; }
      if (inside < given[k + 3u]) { let out = 1.0 - inside / given[k + 3u]; lost += out * out; }
    }
    if (lost >= 1.0) { continue; }
    let inside = sqrt(1.0 - lost);
    let high = face * (0.12 + 0.88 * inside) + bump * 0.12 * (0.2 + 0.8 * irregular);
    if (high <= height) { continue; }
    height = high;
    rim = inside;
    seen = own;
  }
  if (seen == 0u || height < 0.04 + 0.2 * irregular) {
    let filling = cells(at, vec2i(i32(given[wall + 2u]) * 9, i32(courses) * 6));
    let open = min(filling.x * 2.0, 1.0);
    let back = 0.04 + 0.2 * open * (0.4 + 0.6 * filling.y) * irregular;
    if (seen == 0u || height < back) { return Stones(back, 0.25 * open, filling.y, at.x, at.y); }
  }
  let turn = given[seen + 1u];
  return Stones(min(height, 1.0), rim, given[seen], at.x + at.y * turn + given[seen + 2u], at.y - at.x * turn + given[seen + 3u]);
}
`;
