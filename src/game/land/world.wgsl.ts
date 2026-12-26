import { GLOW_MOST } from '../world/glow.ts';
import { COLUMNS, FINE, FINE_STEP, GROWTH } from '../world/land.ts';

/** Metres of the way that the maps hold: they repeat after it, and only the metres around the camera are right. */
export const MAP_ROWS = 768;
export const SLOTS = 16;
/** Balls of the two animals that take the light of the sky from the ground: two for each body, and one for each foot. */
/** Balls of one animal: two of its trunk, and its feet. */
export const BODY = 6;
export const BODIES = BODY * 4;
/** Metres behind each hunter and the gazelle for which the plants know where it ran. */
export const TRAIL = 32;
/** Animals of a running herd that the plants near the camera feel. */
export const TREADERS = 16;

/** The land itself as pictures, and the numbers of this frame. Each shader says in which group it has them. */
export const worldWgsl = (group: number): string => /* wgsl */ `
struct World {
  // The camera: metres along the way in the maps, then x and height in the world, then seconds.
  eye: vec4f,
  // For each piece of land: metres from the camera to its begin along the way, its first row in the maps, its number of things, and 1 when it is there.
  slots: array<vec4f, ${SLOTS}>,
  // Metres relative to the camera, and the radius.
  bodies: array<vec4f, ${BODIES}>,
  // For each of the three animals: metres beside the camera at which it ran, one number for each metre behind it.
  trails: array<vec4f, ${(TRAIL / 4) * 4}>,
  // Animals of a herd: metres relative to the camera, and the radius. The radius is 0 where there is none, and after the first of these no more follow.
  treaders: array<vec4f, ${TREADERS}>,
}
@group(${group}) @binding(0) var<uniform> world: World;
/** For each metre of the way a row, and columns that lie close together near the way: height, slope along x and z, height of the water. */
@group(${group}) @binding(1) var landMap: texture_2d<f32>;
/** For each metre of the way: x of its middle, the shares of the worlds, and how the water runs: metres in a second along x and along the way. */
@group(${group}) @binding(2) var wayMap: texture_2d<f32>;
@group(${group}) @binding(3) var shadeMap: texture_2d<f32>;
@group(${group}) @binding(4) var groundColors: texture_2d_array<f32>;
@group(${group}) @binding(5) var groundSlopes: texture_2d_array<f32>;
@group(${group}) @binding(6) var evenly: sampler;
@group(${group}) @binding(7) var glowMap: texture_2d<f32>;

struct Spot {
  // Metres relative to the camera.
  height: f32,
  slope: vec2f,
  wet: f32,
  // Height of the water relative to the camera: under the ground where there is none.
  water: f32,
  flow: vec2f,
  // Metres beside the middle of the way.
  beside: f32,
  // Forest, grassland, canyon, marsh. The twilight has the rest.
  shares: vec4f,
  twilight: f32,
}

fn columnOf(beside: f32) -> f32 {
  let far = abs(beside);
  let steps = select(${FINE}.0 + log((far - ${FINE * FINE_STEP}.0) * ${GROWTH / FINE_STEP} + 1.0) / ${GROWTH}, far / ${FINE_STEP}, far <= ${FINE * FINE_STEP}.0);
  return clamp(${COLUMNS / 2}.0 + sign(beside) * steps, 0.0, ${COLUMNS}.0);
}
fn besideOf(column: f32) -> f32 {
  let u = column - ${COLUMNS / 2}.0;
  let far = abs(u);
  return sign(u) * select(${FINE * FINE_STEP}.0 + (exp((far - ${FINE}.0) * ${GROWTH}) - 1.0) * ${FINE_STEP / GROWTH}, far * ${FINE_STEP}, far <= ${FINE}.0);
}
fn rowAt(row: i32) -> i32 { return ((row % ${MAP_ROWS}) + ${MAP_ROWS}) % ${MAP_ROWS}; }

/** The land at a place. x and z: metres relative to the camera. */
fn landAt(place: vec2f) -> Spot {
  let along = world.eye.x - place.y;
  let base = floor(along);
  let t = along - base;
  let r = vec2i(rowAt(i32(base)), rowAt(i32(base) + 1));
  let wayA = textureLoad(wayMap, vec2i(0, r.x), 0);
  let wayB = textureLoad(wayMap, vec2i(0, r.y), 0);
  let way = mix(wayA, wayB, t);
  var out: Spot;
  out.beside = place.x + world.eye.y - way.x;
  let column = columnOf(out.beside);
  let c = i32(min(floor(column), ${COLUMNS - 1}.0));
  let u = column - f32(c);
  let found = mix(
    mix(textureLoad(landMap, vec2i(c, r.x), 0), textureLoad(landMap, vec2i(c + 1, r.x), 0), u),
    mix(textureLoad(landMap, vec2i(c, r.y), 0), textureLoad(landMap, vec2i(c + 1, r.y), 0), u), t);
  out.height = found.x - world.eye.z;
  out.slope = found.yz;
  out.water = found.w - world.eye.z;
  out.wet = saturate((out.water + 0.16 - out.height) * 5.0);
  let more = mix(textureLoad(wayMap, vec2i(1, r.x), 0), textureLoad(wayMap, vec2i(1, r.y), 0), t);
  out.shares = vec4f(way.yzw, more.x);
  out.twilight = more.y;
  out.flow = more.zw;
  return out;
}

/** Light of the glowing plants on a surface at a place: it comes from below and from the sides, and it does not reach high. up: metres over the ground. */
fn glowAt(place: vec3f, beside: f32, normal: vec3f, up: f32) -> vec3f {
  let uv = vec2f((beside * 2.0 + 64.0) / 128.0, (world.eye.x - place.z) / ${MAP_ROWS}.0);
  let found = textureSampleLevel(glowMap, evenly, uv, 0.0).rgb;
  let near = exp(-max(up, 0.0) * 1.1) * smoothstep(32.0, 24.0, abs(beside));
  return found * found * ${GLOW_MOST}.0 * near * mix(1.0, 0.55, saturate(normal.y * 0.5 + 0.5) * step(0.05, up));
}
/** Metres beside the way, for a place that has no land row of its own. */
fn besideWay(place: vec3f) -> f32 {
  let along = world.eye.x - place.z;
  let base = floor(along);
  let x = mix(textureLoad(wayMap, vec2i(0, rowAt(i32(base))), 0).x, textureLoad(wayMap, vec2i(0, rowAt(i32(base) + 1)), 0).x, along - base);
  return place.x + world.eye.y - x;
}

/** The light of the sky that things on the ground leave: trunks and stones from the map, and the animals as balls. */
fn openAt(place: vec3f, beside: f32, normal: vec3f) -> f32 {
  let uv = vec2f((beside * 2.0 + 64.0) / 128.0, (world.eye.x - place.z) / ${MAP_ROWS}.0);
  var open = mix(1.0, textureSampleLevel(shadeMap, evenly, uv, 0.0).r, smoothstep(32.0, 26.0, abs(beside)));
  for (var animal = 0u; animal < ${BODIES}u; animal += ${BODY}u) {
    // One question for the whole animal: no ball of it reaches farther than this.
    let trunk = world.bodies[animal].xyz - place;
    if (dot(trunk, trunk) > 36.0) { continue; }
    for (var i = animal; i < animal + ${BODY}u; i++) {
      let to = world.bodies[i].xyz - place;
      let r = world.bodies[i].w;
      let far = dot(to, to);
      if (far > r * r * 30.0) { continue; }
      let d = sqrt(far);
      open *= 1.0 - saturate(dot(normal, to / d) * 0.5 + 0.5) * min(r * r / far, 1.0) * 0.85;
    }
  }
  return open;
}

/** Even numbers from 0 to 1 without order. */
fn hash2(p: vec2i) -> f32 {
  var h = (u32(p.x) * 0x27d4eb2du) ^ (u32(p.y) * 0x165667b1u);
  h = (h ^ (h >> 15u)) * 0x85ebca6bu;
  h = (h ^ (h >> 13u)) * 0xc2b2ae35u;
  return f32((h ^ (h >> 16u)) & 0xffffffu) / 16777215.0;
}
/** Smooth noise from 0 to 1 over the land, with one cell for each \`cell\` metres. The land repeats after ${MAP_ROWS} metres: that must be a whole number of rounds of the noise. */
fn patches(place: vec2f, cell: f32) -> f32 {
  return lump(vec3f((place.x + world.eye.y) / cell, (world.eye.x - place.y) / cell, floor(cell * 7.0)));
}
/** The same for wide patterns that never repeat beside the way: they say where moss lies and where the ground is worn. ${MAP_ROWS} must be a whole number of cells. */
fn regions(place: vec2f, cell: f32) -> f32 {
  let p = vec2f(place.x + world.eye.y, world.eye.x - place.y) / cell;
  let i = vec2i(floor(p));
  let f = p - floor(p);
  let u = f * f * (3.0 - 2.0 * f);
  let rows = i32(${MAP_ROWS}.0 / cell);
  let y = vec2i((i.y % rows + rows) % rows, ((i.y + 1) % rows + rows) % rows);
  return mix(mix(hash2(vec2i(i.x, y.x)), hash2(vec2i(i.x + 1, y.x)), u.x), mix(hash2(vec2i(i.x, y.y)), hash2(vec2i(i.x + 1, y.y)), u.x), u.y);
}
`;
