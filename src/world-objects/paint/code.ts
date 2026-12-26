/** The shaders that finish a texture on the graphics card of the game: grain, strokes, gaps, normals, smaller copies and blocks. The same steps as in kit/texture.ts. */
import { CODER } from "./coder.ts";

/** Fields across a tile, see kit/grain.ts. */
const FIELDS = 8;
/** The sums of rows begin after the means and the softness. */
const ROWS = FIELDS * FIELDS + 8;
export const sumsFor = (size: number): number => ROWS + size * FIELDS;

const SHARED = /* wgsl */ `
struct Work {
  size: u32, first: u32, level: u32, isLast: u32,
  source: u32, goal: u32, colorOut: u32, heightOut: u32,
  stride: u32, softens: u32, steep: f32, gaps: f32,
  reach: vec4i,
}
@group(0) @binding(0) var<uniform> work: Work;
@group(0) @binding(1) var<storage, read_write> colors: array<u32>;
/** From the top row to the bottom row, from 0 to 255. */
@group(0) @binding(2) var<storage, read_write> heights: array<f32>;
/** The drawing of the relief: its height, and how much it covers. */
@group(0) @binding(3) var<storage, read_write> relief: array<u32>;
@group(0) @binding(4) var<storage, read_write> sums: array<vec4f>;
/** The smaller copies: linear colour with the height, and the mean normal. From the bottom row to the top row, as a texture has them. */
@group(0) @binding(5) var<storage, read_write> chain: array<vec4u>;
@group(0) @binding(6) var<storage, read_write> made: array<u32>;
@group(0) @binding(7) var<storage, read_write> how: array<f32>;
@group(0) @binding(8) var strokes: texture_2d<f32>;

fn bytesAt(at: u32) -> vec3f { return floor(unpack4x8unorm(colors[at]).rgb * 255.0 + 0.5); }
fn packed(color: vec3f) -> u32 { return pack4x8unorm(vec4f(color / 255.0, 1.0)); }
fn wrapped(place: vec2i) -> u32 {
  let size = i32(work.size);
  let on = (place + size * 2) % size;
  return u32(on.y * size + on.x);
}`;

const GRAIN = /* wgsl */ `
@compute @workgroup_size(${FIELDS}, 1) fn sumRows(@builtin(global_invocation_id) id: vec3u) {
  let y = work.first + id.y;
  let wide = work.size / ${FIELDS}u;
  var sum = vec4f(0.0);
  for (var x = 0u; x < wide; x++) {
    let at = y * work.size + id.x * wide + x;
    sum += vec4f(bytesAt(at), heights[at]);
  }
  sums[${ROWS}u + y * ${FIELDS}u + id.x] = sum / f32(wide);
}
@compute @workgroup_size(${FIELDS}, ${FIELDS}) fn sumFields(@builtin(global_invocation_id) id: vec3u) {
  let wide = work.size / ${FIELDS}u;
  var sum = vec4f(0.0);
  for (var y = 0u; y < wide; y++) { sum += sums[${ROWS}u + (id.y * wide + y) * ${FIELDS}u + id.x]; }
  sums[id.y * ${FIELDS}u + id.x] = sum / f32(wide);
}
fn nearOf(point: vec2u) -> vec4f {
  let at = (vec2f(point) + 0.5) / f32(work.size) * ${FIELDS}.0 - 0.5;
  let low = floor(at);
  let share = at - low;
  let a = (vec2u(vec2i(low) + ${FIELDS}) % ${FIELDS}u);
  let b = (a + 1u) % ${FIELDS}u;
  return mix(mix(sums[a.y * ${FIELDS}u + a.x], sums[a.y * ${FIELDS}u + b.x], share.x), mix(sums[b.y * ${FIELDS}u + a.x], sums[b.y * ${FIELDS}u + b.x], share.x), share.y);
}
fn toneOf(color: vec3f, near: vec4f) -> f32 { return dot(color - near.rgb, vec3f(1.0 / 3.0)); }
@compute @workgroup_size(64) fn toneRows(@builtin(global_invocation_id) id: vec3u) {
  if (id.x * 4u >= work.size) { return; }
  var sum = 0.0;
  for (var x = 0u; x < work.size; x += 4u) { sum += abs(toneOf(bytesAt(id.x * 4u * work.size + x), nearOf(vec2u(x, id.x * 4u)))); }
  sums[${ROWS}u + id.x] = vec4f(sum / f32(work.size / 4u));
}
@compute @workgroup_size(1) fn toneAll() {
  var sum = 0.0;
  for (var y = 0u; y < work.size / 4u; y++) { sum += sums[${ROWS}u + y].x; }
  sums[${FIELDS * FIELDS}] = vec4f(clamp(4.0 / max(sum / f32(work.size / 4u), 0.0001), 0.4, 1.0));
}
fn isForm(value: f32, low: f32, sure: f32) -> f32 { return clamp((abs(value) - low) / (sure - low), 0.0, 1.0); }

/** Makes the grain soft, and lays the strokes and their relief over it. */
@compute @workgroup_size(8, 8) fn lay(@builtin(global_invocation_id) id: vec3u) {
  let point = vec2u(id.x, id.y + work.first);
  let at = point.y * work.size + point.x;
  var color = bytesAt(at);
  var height = heights[at];
  if (work.softens == 1u) {
    let near = nearOf(point);
    let soft = sums[${FIELDS * FIELDS}].x;
    let kept = soft + (1.0 - soft) * max(isForm(height - near.w, 22.0, 60.0), isForm(toneOf(color, near), 45.0, 95.0));
    color = floor(near.rgb + (color - near.rgb) * kept + 0.5);
    height = near.w + (height - near.w) * kept;
  }
  let over = textureLoad(strokes, point, 0);
  colors[at] = packed(mix(color, over.rgb * 255.0, over.a));
  let drawn = unpack2x16unorm(relief[at]);
  heights[at] = mix(height, drawn.x * 255.0, drawn.y);
}

@compute @workgroup_size(8, 8) fn darken(@builtin(global_invocation_id) id: vec3u) {
  let point = vec2i(vec2u(id.x, id.y + work.first));
  let at = u32(point.y) * work.size + id.x;
  let own = heights[at];
  var depth = 0.0;
  for (var k = 0; k < 4; k += 2) {
    let r = work.reach[k];
    let d = work.reach[k + 1];
    let around = array<vec2i, 8>(vec2i(r, 0), vec2i(-r, 0), vec2i(0, r), vec2i(0, -r), vec2i(d, d), vec2i(-d, d), vec2i(d, -d), vec2i(-d, -d));
    for (var i = 0; i < 8; i++) { depth += max(heights[wrapped(point + around[i])] - own, 0.0); }
  }
  colors[at] = packed(bytesAt(at) * (1.0 - min(depth / 16.0 / 255.0 * 3.0 * work.gaps, 0.75)));
}
fn heightAt(point: vec2i) -> f32 { return heights[wrapped(point)]; }

/** Colour and normals as plain points. */
@compute @workgroup_size(8, 8) fn flat(@builtin(global_invocation_id) id: vec3u) {
  let point = vec2i(vec2u(id.x, id.y + work.first));
  let to = (work.size - 1u - u32(point.y)) * work.size + id.x;
  let slope = vec2f(heightAt(point - vec2i(1, 0)) - heightAt(point + vec2i(1, 0)), heightAt(point + vec2i(0, 1)) - heightAt(point - vec2i(0, 1))) * work.steep / 255.0;
  made[to] = colors[u32(point.y) * work.size + id.x];
  made[work.size * work.size + to] = pack4x8unorm(vec4f(normalize(vec3f(slope, 1.0)) * 0.5 + 0.5, 1.0));
}`;

const COPIES = /* wgsl */ `
struct Point { color: vec3f, height: f32, normal: vec3f }
fn toLight(color: vec3f) -> vec3f { return select(pow((color + 0.055) / 1.055, vec3f(2.4)), color / 12.92, color <= vec3f(0.04045)); }
fn toScreen(light: vec3f) -> vec3f { return select(1.055 * pow(max(light, vec3f(0.0)), vec3f(1.0 / 2.4)) - 0.055, light * 12.92, light <= vec3f(0.0031308)); }
fn stepAt(point: vec2i) -> f32 { return floor(heightAt(point) + 0.5) / 255.0; }
fn largest(place: vec2u) -> Point {
  let point = vec2i(i32(place.x), i32(work.size - 1u - place.y));
  let slope = vec2f(stepAt(point - vec2i(1, 0)) - stepAt(point + vec2i(1, 0)), stepAt(point + vec2i(0, 1)) - stepAt(point - vec2i(0, 1))) * work.steep;
  return Point(toLight(bytesAt(u32(point.y) * work.size + place.x) / 255.0), stepAt(point), normalize(vec3f(slope, 1.0)));
}
fn copied(at: u32) -> Point {
  let held = chain[at];
  let last = unpack2x16float(held.y);
  return Point(vec3f(unpack2x16float(held.x), last.x), last.y, vec3f(unpack2x16float(held.z), unpack2x16float(held.w).x));
}
@compute @workgroup_size(8, 8) fn halve(@builtin(global_invocation_id) id: vec3u) {
  let side = work.size >> work.level;
  let place = vec2u(id.x, id.y + work.first);
  if (place.x >= side || place.y >= side) { return; }
  var all = Point(vec3f(0.0), 0.0, vec3f(0.0));
  for (var k = 0u; k < 4u; k++) {
    let on = place * 2u + vec2u(k & 1u, k >> 1u);
    var one: Point;
    if (work.level == 1u) { one = largest(on); } else { one = copied(work.source + on.y * side * 2u + on.x); }
    all = Point(all.color + one.color * 0.25, all.height + one.height * 0.25, all.normal + one.normal * 0.25);
  }
  chain[work.goal + place.y * side + place.x] = vec4u(pack2x16float(all.color.rg), pack2x16float(vec2f(all.color.b, all.height)), pack2x16float(all.normal.xy), pack2x16float(vec2f(all.normal.z, 0.0)));
}
/** How strong the relief of a copy must be, see \`strengthsOf\` in pack/pictures.ts. */
@compute @workgroup_size(64) fn slopeRows(@builtin(global_invocation_id) id: vec3u) {
  let side = work.size >> work.level;
  let y = id.x;
  if (y >= side) { return; }
  let by = 2.0 * work.steep / f32(1u << work.level);
  var sum = vec2f(0.0);
  for (var x = 0u; x < side; x++) {
    let own = copied(work.goal + y * side + x);
    let slope = (vec2f(own.height) - vec2f(copied(work.goal + y * side + (x + 1u) % side).height, copied(work.goal + ((y + 1u) % side) * side + x).height)) * by;
    sum += vec2f(dot(slope, own.normal.xy) / own.normal.z, dot(slope, slope));
  }
  sums[${ROWS}u + y] = vec4f(sum, 0.0, 0.0);
}
@compute @workgroup_size(1) fn slopeAll() {
  var sum = vec2f(0.0);
  for (var y = 0u; y < (work.size >> work.level); y++) { sum += sums[${ROWS}u + y].xy; }
  let strength = select(1.0, clamp(sum.x / sum.y, 0.0, 1.0), sum.y > 1e-9);
  how[4u + work.level] = strength;
  if (work.isLast == 1u) { for (var k = 5u + work.level; k < 20u; k++) { how[k] = strength; } }
}`;

export const CODE = [SHARED, GRAIN, COPIES, CODER].join("\n");
export const STEPS = ["sumRows", "sumFields", "toneRows", "toneAll", "lay", "darken", "flat", "halve", "slopeRows", "slopeAll", "blocks"] as const;
export type Step = (typeof STEPS)[number];
