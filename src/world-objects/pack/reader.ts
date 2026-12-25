/** The shader that reads packed objects from plain buffers and small pictures. The light is the same as for the others, see `lightOn` in ../shader.ts. */
import { COMMON } from "../shader.ts";

/**
 * For the pipeline of a game: `packedAt`, `movedAt`, `slopeOf` and the bindings of group 1 are all that is needed. `packedAt` gives a corner by its number,
 * and `pictureAt` gives the colour, the cover and the slope of a point.
 */
export const READER = /* wgsl */ `
struct Part {
  surface: Surface,
  // The low ends and the sizes of the box: three of the place, then two of the picture.
  low: vec4f,
  more: vec4f,
  size: vec4f,
  // 1 with a pattern and 2 with wide records, 1 with holes, 1 with bones.
  has: vec4f,
}
struct How {
  // How steep a full step of the height is, and 1 when the second picture has the real colours.
  relief: vec4f,
  // How strong the relief is in each smaller copy.
  strengths: array<vec4f, 4>,
}
@group(1) @binding(0) var<uniform> part: Part;
@group(1) @binding(1) var smoothly: sampler;
@group(1) @binding(2) var firstMap: texture_2d<f32>;
@group(1) @binding(3) var secondMap: texture_2d<f32>;
@group(1) @binding(4) var palette: texture_2d<f32>;
@group(1) @binding(5) var once: sampler;
@group(1) @binding(6) var patternMap: texture_2d<f32>;
@group(1) @binding(7) var<uniform> how: How;
@group(1) @binding(8) var<storage, read> corners: array<vec4u>;
@group(1) @binding(9) var<storage, read> tints: array<u32>;
@group(1) @binding(10) var<storage, read> records: array<vec2u>;
@group(1) @binding(11) var<storage, read> holds: array<vec2u>;
@group(1) @binding(12) var coverMap: texture_2d<f32>;
/** The first one says how far a full step of a shift is, and if the others are whole matrices. */
@group(2) @binding(0) var<storage, read> bones: array<vec4u>;

struct Found {
  position: vec3f,
  normal: vec3f,
  uv: vec2f,
  // Half of the tint, so that a tint can also make things lighter.
  color: vec3f,
  // The place in the pattern.
  spot: vec2f,
  hold: vec2u,
}

fn direction(steps: vec2u, most: f32) -> vec3f {
  let p = vec2f(steps) / most * 2 - 1;
  var n = vec3f(p, 1 - abs(p.x) - abs(p.y));
  let t = max(-n.z, 0);
  n.x -= select(-t, t, n.x >= 0);
  n.y -= select(-t, t, n.y >= 0);
  return normalize(n);
}

/** The tints of a part are few, so a corner has only a number. */
fn tintOf(number: u32) -> vec3f {
  let root = vec3f((vec3u(tints[number]) >> vec3u(0, 10, 20)) & vec3u(1023)) / 1023;
  return root * root;
}

/** 16 bytes for each corner. With a pattern, the index counts the corners of all triangles, and the record of the triangle says which one it is. */
fn packedAt(index: u32) -> Found {
  var out: Found;
  var at = index;
  if (part.has.x > 0) {
    let which = index % 3;
    var square: u32;
    if (part.has.x > 1) {
      let first = records[index / 3 * 2];
      let second = records[index / 3 * 2 + 1];
      square = first.x;
      at = select(select(second.y, second.x, which == 1), first.y, which == 0);
    } else {
      let record = records[index / 3];
      square = record.y;
      at = select(select((record.x >> 26) | ((record.y & 127) << 6), (record.x >> 13) & 8191, which == 1), record.x & 8191, which == 0);
    }
    let long = select(1.0, -1.0, (square >> 31) > 0) * f32((square >> 25) & 63);
    let begin = vec2f(vec2u((square >> 7) & 511, (square >> 16) & 511)) + 0.5;
    out.spot = (begin + select(vec2f(0), select(vec2f(0, long), vec2f(long, 0), which == 1), which > 0)) / 512;
  }
  let c = corners[at];
  out.position = part.low.xyz + vec3f(vec3u(c.x & 0xffff, c.x >> 16, c.y & 0xffff)) / 65535 * part.more.yzw;
  out.uv = vec2f(part.low.w, part.more.x) + vec2f(vec2u(c.y >> 16, c.z & 0xffff)) / 65535 * part.size.xy;
  if (part.has.z == 0) {
    out.normal = direction(vec2u((c.z >> 16) & 4095, (c.z >> 28) | ((c.w >> 24) << 4)), 4095);
    out.color = tintOf(c.w & 0xffffff);
    return out;
  }
  out.normal = direction(vec2u(c.w & 1023, (c.w >> 10) & 1023), 1023);
  out.color = tintOf((c.z >> 16) | ((c.w >> 31) << 16));
  out.hold = holds[(c.w >> 20) & 2047];
  return out;
}

/** The three rows of the matrix of a bone, as columns. */
fn boneAt(index: u32) -> mat3x4f {
  if (bones[0].y > 0) {
    let at = 1 + index * 3;
    return mat3x4f(bitcast<vec4f>(bones[at]), bitcast<vec4f>(bones[at + 1]), bitcast<vec4f>(bones[at + 2]));
  }
  let bits = bones[1 + index];
  let q = normalize(vec4f(unpack2x16snorm(bits.x), unpack2x16snorm(bits.y)));
  let shift = vec3f(unpack2x16snorm(bits.z), unpack2x16snorm(bits.w).x) * bitcast<f32>(bones[0].x);
  let d = q.xyz * 2;
  let own = q.xyz * d;
  let mixed = vec3f(q.x * d.y, q.x * d.z, q.y * d.z);
  let turned = q.w * d;
  return mat3x4f(
    vec4f(1 - own.y - own.z, mixed.x - turned.z, mixed.y + turned.y, shift.x),
    vec4f(mixed.x + turned.z, 1 - own.x - own.z, mixed.z - turned.x, shift.y),
    vec4f(mixed.y - turned.y, mixed.z + turned.x, 1 - own.x - own.y, shift.z));
}
fn boneBetween(index: u32, frames: vec4f) -> mat3x4f {
  let a = boneAt(u32(frames.x) + index);
  if (frames.z == 0) { return a; }
  return a * (1 - frames.z) + boneAt(u32(frames.y) + index) * frames.z;
}

/** now and before: the first bone of two frames, the way between them, and how strong it is. */
fn movedAt(still: Found, now: vec4f, before: vec4f) -> Found {
  let weights = unpack4x8unorm(still.hold.y);
  var sum = mat3x4f();
  for (var i = 0u; i < 4u; i++) {
    if (weights[i] == 0) { continue; }
    let bone = (still.hold.x >> (i * 8)) & 255;
    sum += boneBetween(bone, now) * (weights[i] * now.w);
    if (before.w > 0) { sum += boneBetween(bone, before) * (weights[i] * before.w); }
  }
  var out = still;
  out.position = vec4f(still.position, 1) * sum;
  out.normal = normalize(vec4f(still.normal, 0) * sum);
  return out;
}

fn stored(found: vec4f) -> f32 { return select(found.g, found.r, how.relief.y > 0); }

/** The slope from the height. Near, over the points on both sides: this is the same as a filtered slope. Far away the next point is enough. */
fn slopeOf(uv: vec2f, here: f32) -> vec3f {
  let points = f32(textureDimensions(firstMap).x);
  let across = dpdx(uv);
  let down = dpdy(uv);
  // On a surface that is seen at a flat angle the card reads a finer copy several times (up to 8), and the step must fit that copy.
  let wide = vec2f(dot(across, across), dot(down, down)) * points * points;
  let level = 0.5 * log2(max(max(min(wide.x, wide.y), max(wide.x, wide.y) / 64), 1.0));
  let step = exp2(level) / points;
  let right = stored(textureSample(firstMap, smoothly, uv + vec2f(step, 0)));
  let high = stored(textureSample(firstMap, smoothly, uv + vec2f(0, step)));
  var slope = vec2f(here - right, here - high) * 2;
  if (level < 0.7) {
    let left = stored(textureSampleGrad(firstMap, smoothly, uv - vec2f(step, 0), across, down));
    let low = stored(textureSampleGrad(firstMap, smoothly, uv - vec2f(0, step), across, down));
    slope = vec2f(left - right, low - high);
  }
  let copy = u32(level);
  let next = min(copy + 1, 15);
  let strength = mix(how.strengths[copy / 4][copy % 4], how.strengths[next / 4][next % 4], fract(level));
  return normalize(vec3f(slope * how.relief.x * strength * exp2(-level), 1));
}

struct Picture {
  // The alpha says how much hair there is: 0.2 in a hole.
  color: vec4f,
  slope: vec3f,
}
fn pictureAt(uv: vec2f) -> Picture {
  let first = textureSample(firstMap, smoothly, uv);
  let second = textureSample(secondMap, smoothly, uv).rgb;
  let looked = textureSampleLevel(palette, once, vec2f((first.r * 255 + 0.5) / 256, 0.5), 0).rgb * second * (255.0 / 128.0);
  let height = stored(first);
  var cover = 1.0;
  if (part.has.y > 0) { cover = textureSample(coverMap, smoothly, uv).r; }
  return Picture(vec4f(select(looked, second, how.relief.y > 0), 0.2 + 0.8 * cover), slopeOf(uv, height));
}
`;

/** The complete shader. */
export const PACKED_WGSL = /* wgsl */ `${COMMON}
${READER}
struct Copy {
  @location(0) column0: vec4f,
  @location(1) column1: vec4f,
  @location(2) column2: vec4f,
  @location(3) column3: vec4f,
}
fn shown(found: Found, copy: Copy) -> Point {
  var out = placed(mat4x4f(copy.column0, copy.column1, copy.column2, copy.column3), found.position, found.normal, found.uv, found.color);
  out.spot = found.spot;
  return out;
}

@vertex
fn corner(@builtin(vertex_index) index: u32, copy: Copy) -> Point {
  return shown(packedAt(index), copy);
}
@vertex
fn movingCorner(@builtin(vertex_index) index: u32, copy: Copy, @location(4) now: vec4f, @location(5) before: vec4f) -> Point {
  return shown(movedAt(packedAt(index), now, before), copy);
}

@fragment
fn point(in: Point, @builtin(front_facing) isFront: bool) -> @location(0) vec4f {
  if (part.surface.water.w > 0) {
    let first = pictureAt(firstPlace(in.uv, part.surface));
    return waterPoint(in, isFront, part.surface, first.color.rgb, first.slope, pictureAt(secondPlace(in.uv, part.surface)).slope);
  }
  let picture = pictureAt(in.uv);
  let tint = tintAt(in, textureSampleLevel(patternMap, once, in.spot, 0).rgb);
  return shade(in, isFront, part.surface, picture.color, picture.slope, tint);
}
`;
