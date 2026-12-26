/** Blocks of 4 by 4 points on the graphics card: BC7 with one line of colours, and BC4 for the height. The same steps as in pack/blocks.ts. */
export const CODER = /* wgsl */ `
var<private> words: array<u32, 4>;
fn put(value: u32, bit: u32, count: u32) {
  let at = bit >> 5u;
  let held = bit & 31u;
  words[at] |= value << held;
  if (held + count > 32u) { words[at + 1u] |= value >> (32u - held); }
}
struct End { sevens: vec4f, lowest: f32 }
fn endAt(wanted: vec4f) -> End {
  let even = clamp(floor(wanted / 2.0 + 0.5), vec4f(0.0), vec4f(127.0));
  let odd = clamp(floor((wanted - 1.0) / 2.0 + 0.5), vec4f(0.0), vec4f(127.0));
  let wrong = vec2f(dot(even * 2.0 - wanted, even * 2.0 - wanted), dot(odd * 2.0 + 1.0 - wanted, odd * 2.0 + 1.0 - wanted));
  if (wrong.x <= wrong.y) { return End(even, 0.0); }
  return End(odd, 1.0);
}
const WEIGHTS = array<f32, 16>(0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64);
fn nearestStep(wanted: f32) -> u32 {
  let guess = u32(clamp(floor(wanted * 15.0 / 64.0), 0.0, 14.0));
  var best = guess;
  for (var k = select(guess - 1u, 0u, guess == 0u); k <= guess + 1u; k++) { if (abs(WEIGHTS[k] - wanted) < abs(WEIGHTS[best] - wanted)) { best = k; } }
  return best;
}
fn colorBlock(points: ptr<function, array<vec4f, 16>>, to: u32) {
  var middle = vec4f(0.0);
  for (var i = 0; i < 16; i++) { middle += (*points)[i] / 16.0; }
  var way = vec4f(1.0, 1.0, 1.0, 0.0);
  for (var turn = 0; turn < 6; turn++) {
    var sum = vec4f(0.0);
    for (var i = 0; i < 16; i++) { let far = (*points)[i] - middle; sum += far * dot(far, way); }
    let long = length(sum);
    if (long < 1e-6) { break; }
    way = sum / long;
  }
  var ends = vec2f(1e9, -1e9);
  for (var i = 0; i < 16; i++) { let far = dot((*points)[i] - middle, way); ends = vec2f(min(ends.x, far), max(ends.y, far)); }
  let a = endAt(middle + ends.x * way);
  let b = endAt(middle + ends.y * way);
  let low = a.sevens * 2.0 + a.lowest;
  let line = b.sevens * 2.0 + b.lowest - low;
  let square = max(dot(line, line), 1.0);
  var steps: array<u32, 16>;
  for (var i = 0; i < 16; i++) { steps[i] = nearestStep(clamp(dot(line, (*points)[i] - low) / square, 0.0, 1.0) * 64.0); }
  // The highest bit of the first step is not stored, so it must be 0.
  let isTurned = steps[0] > 7u;
  var start = a;
  var end = b;
  if (isTurned) { start = b; end = a; }
  words = array<u32, 4>();
  put(64u, 0u, 7u);
  for (var k = 0u; k < 4u; k++) { put(u32(start.sevens[k]), 7u + k * 14u, 7u); put(u32(end.sevens[k]), 14u + k * 14u, 7u); }
  put(u32(start.lowest), 63u, 1u);
  put(u32(end.lowest), 64u, 1u);
  for (var i = 0u; i < 16u; i++) { put(select(steps[i], 15u - steps[i], isTurned), select(64u + i * 4u, 65u, i == 0u), select(4u, 3u, i == 0u)); }
  for (var k = 0u; k < 4u; k++) { made[to + k] = words[k]; }
}
fn heightBlock(points: ptr<function, array<f32, 16>>, to: u32) {
  var low = 255.0;
  var high = 0.0;
  for (var i = 0; i < 16; i++) { low = min(low, (*points)[i]); high = max(high, (*points)[i]); }
  low = floor(low + 0.5);
  high = floor(high + 0.5);
  words = array<u32, 4>();
  put(u32(high) | (u32(low) << 8u), 0u, 16u);
  if (high > low) {
    for (var i = 0u; i < 16u; i++) {
      let far = u32(clamp(floor((high - (*points)[i]) / (high - low) * 7.0 + 0.5), 0.0, 7.0));
      put(select(select(far + 1u, 1u, far == 7u), 0u, far == 0u), 16u + i * 3u, 3u);
    }
  }
  made[to] = words[0];
  made[to + 1u] = words[1];
}
@compute @workgroup_size(8, 8) fn blocks(@builtin(global_invocation_id) id: vec3u) {
  let side = work.size >> work.level;
  let place = vec2u(id.x, id.y + work.first);
  if (any(place * 4u >= vec2u(max(side, 4u)))) { return; }
  var colorsHere: array<vec4f, 16>;
  var heightsHere: array<f32, 16>;
  for (var i = 0u; i < 16u; i++) {
    let on = (place * 4u + vec2u(i & 3u, i >> 2u)) % side;
    if (work.level == 0u) {
      let at = (side - 1u - on.y) * side + on.x;
      colorsHere[i] = vec4f(bytesAt(at), 255.0);
      heightsHere[i] = floor(heights[at] + 0.5);
    } else {
      let one = copied(work.goal + on.y * side + on.x);
      colorsHere[i] = vec4f(floor(toScreen(one.color) * 255.0 + 0.5), 255.0);
      heightsHere[i] = one.height * 255.0;
    }
  }
  let at = place.y * work.stride + place.x;
  colorBlock(&colorsHere, work.colorOut + at * 4u);
  heightBlock(&heightsHere, work.heightOut + at * 2u);
}`;
