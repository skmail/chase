import { BENDS, DEEP, HORIZON, RAY, RAYS, SHALLOW, SHEEN, ZENITH } from "./kit/flow.ts";
import { FLECKS, MOST_RINGS, RING, SPLASH } from "./kit/rings.ts";

const three = (numbers: readonly number[]) => `vec3f(${numbers.join(", ")})`;
const wave = ([u, v, speed]: readonly [number, number, number]) => `dot(uv, vec2f(${u}, ${v})) * 6.2831853 + now * ${speed}`;

/** What every way to draw an object has in common: camera, light, and what happens to a point after its pictures are read. Change the light in `lightOn`, and leave the rest as it is. */
export const COMMON = /* wgsl */ `
struct Frame {
  viewProjection: mat4x4f,
  eye: vec4f,
  sunDirection: vec4f,
  sunColor: vec4f,
  skyColor: vec4f,
  groundColor: vec4f,
  // x: 1 when the target does not turn linear colour into sRGB by itself, y: seconds of the flow of water, z: how many rings
  output: vec4f,
  // Where something touched the water: x, z, the second, and its strength. See rings.ts.
  rings: array<vec4f, ${MOST_RINGS}>,
}
struct Surface {
  tint: vec4f,
  // saturation, lightness, how clear the glass is, 1 for hair on cards
  look: vec4f,
  // Only for water: how its two reliefs move, its colour with the size of the second one (0: no water), and its foam.
  flow: vec4f,
  water: vec4f,
  foam: vec4f,
}
@group(0) @binding(0) var<uniform> frame: Frame;

struct Point {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) color: vec3f,
  @location(4) spot: vec2f,
}

/** color is half of the tint, so that a tint can also make things lighter. */
fn placed(place: mat4x4f, position: vec3f, normal: vec3f, uv: vec2f, color: vec3f) -> Point {
  let world = place * vec4f(position, 1);
  var out: Point;
  out.clip = frame.viewProjection * world;
  out.world = world.xyz;
  // Right for copies that are turned and scaled equally in all directions.
  out.normal = (place * vec4f(normal, 0)).xyz;
  out.uv = uv;
  out.color = color * 2;
  return out;
}

/** Bends the normal by the picture. The directions of the picture come from how it lies on the surface. */
fn relief(normal: vec3f, world: vec3f, uv: vec2f, picture: vec3f) -> vec3f {
  let across = dpdx(world);
  let down = dpdy(world);
  let uvAcross = dpdx(uv);
  let uvDown = dpdy(uv);
  let a = cross(down, normal);
  let b = cross(normal, across);
  let tangent = a * uvAcross.x + b * uvDown.x;
  let bitangent = a * uvAcross.y + b * uvDown.y;
  let size = max(dot(tangent, tangent), dot(bitangent, bitangent));
  if (size == 0) { return normal; }
  // Rows of pixels go down, so both directions come out turned around.
  let scale = -1 / sqrt(size);
  return normalize(tangent * picture.x * scale + bitangent * picture.y * scale + normal * picture.z);
}

/** true when the target has several samples: then the edge of a hair is as soft as its alpha. Without them it is a clean cut. */
override softEdges: bool = false;
override hasPattern: bool = false;

/** The tint, when found is the pattern. From far away the corners take over, because neighbours in the picture are not neighbours on the object. */
fn tintAt(in: Point, found: vec3f) -> vec3f {
  let across = fwidth(in.spot);
  let points = max(across.x, across.y) * 512;
  return select(in.color, mix(found * found * 2, in.color, smoothstep(2, 6, points)), hasPattern);
}

/**
 * How much hair is at a point: 0.5 is the edge. The picture has alpha 0.2 in a hole, because its colour must stay there for the edges.
 * Small copies of the picture mix hairs with holes, and fur would get thin far away. So it counts for more there.
 */
fn strandCover(alpha: f32, uv: vec2f) -> f32 {
  // A hair is about 3 thousandths of the picture wide.
  return saturate((alpha - 0.2) / 0.8 * (1 + levelOf(uv * 341.3) * 0.25));
}

/** Points of the picture that lie in one point of the screen, as a level: 0 is one, 1 is two by two. */
fn levelOf(place: vec2f) -> f32 {
  let across = dpdx(place);
  let down = dpdy(place);
  return 0.5 * log2(max(max(dot(across, across), dot(down, down)), 1.0));
}

/**
 * How much of a point of the screen leaves cover. Near, the edge of a leaf is sharp. Far away the small copy of the picture already
 * tells the covered share, so a crown covers the same area at each distance. A card that is seen from its side would be a streak.
 */
fn leafCover(alpha: f32, in: Point) -> f32 {
  let level = levelOf(in.uv * 1024);
  let share = saturate((alpha - 0.2) / 0.8);
  let sharp = max(1 / max(fwidth(share), 0.001), 1);
  let cover = saturate(((share - 0.5) * mix(sharp, 1, smoothstep(0, 1.5, level)) + 0.5) * (level * 0.03 + 1));
  let facing = abs(dot(normalize(cross(dpdx(in.world), dpdy(in.world))), normalize(frame.eye.xyz - in.world)));
  return cover * smoothstep(0.06, 0.22, facing);
}

/** A sun, a sky and the light from the ground. Everything is matte. */
fn lightOn(normal: vec3f) -> vec3f {
  let sun = max(dot(normal, frame.sunDirection.xyz), 0) * frame.sunColor.rgb;
  let sky = mix(frame.groundColor.rgb, frame.skyColor.rgb, normal.y * 0.5 + 0.5);
  return sun + sky;
}

/** The colour with the tints of style and theme. */
fn graded(color: vec3f, made: Surface) -> vec3f {
  let tinted = mix(color, made.tint.rgb, made.tint.a);
  return mix(vec3f(brightness(tinted)), tinted, made.look.x) * made.look.y;
}
fn brightness(color: vec3f) -> f32 {
  return dot(color, vec3f(0.2126, 0.7152, 0.0722));
}
fn encoded(light: vec3f) -> vec3f {
  let color = clamp(light, vec3f(0), vec3f(1));
  return select(color, select(1.055 * pow(color, vec3f(1 / 2.4)) - 0.055, color * 12.92, color <= vec3f(0.0031308)), frame.output.x > 0);
}

/** Where the two copies of the relief of water are now. */
fn firstPlace(uv: vec2f, made: Surface) -> vec2f { return uv - fract(made.flow.xy * frame.output.y); }
fn secondPlace(uv: vec2f, made: Surface) -> vec2f { return uv * made.water.w - fract(made.flow.zw * frame.output.y); }

/** Light that the waves gather into bright lines on a shallow bed, 0 to 1. See RAYS in flow.ts. */
fn raysAt(uv: vec2f) -> f32 {
  let now = frame.output.y;
  let bend = (sin(${wave(BENDS[0])}) + sin(${wave(BENDS[1])})) * ${RAY.bend};
  let sum = sin(${wave(RAYS[0])} + bend) + sin(${wave(RAYS[1])} - bend) + sin(${wave(RAYS[2])} + bend);
  return pow(saturate(1 - abs(sum) / 3), ${RAY.thin});
}

/** How the rings bend the surface, along x and z of the world, and how much foam they leave. */
fn ringsAt(world: vec3f) -> vec3f {
  var slope = vec2f(0);
  var foam = 0.0;
  for (var i = 0u; i < u32(frame.output.z); i++) {
    let ring = frame.rings[i];
    let away = world.xz - ring.xy;
    let far = max(length(away), 0.001);
    let age = frame.output.y - ring.z;
    let crest = (far - age * ${RING.speed}) / ((1 + age * 0.7) * ${RING.wide});
    let calm = saturate(1 - age / ${RING.life});
    slope += away / far * sin(crest * 3) * exp(crest * crest * -0.4) * calm * calm * ring.w * ${RING.steep};
    let spread = far / (${SPLASH.wide} + age * ${SPLASH.speed});
    foam += smoothstep(${SPLASH.from}, 2.0, ring.w) * exp(-spread * spread) * saturate(1 - age / ${SPLASH.life});
  }
  let flecks = 0.5 + 0.17 * (${FLECKS.map(([u, v, strong]) => `sin(dot(world.xz, vec2f(${u}, ${v}))) * ${strong}`).join(" + ")});
  let rest = 1 - min(foam, 1);
  return vec3f(slope, smoothstep(rest, rest + 0.3, flecks) * smoothstep(0.0, 0.25, foam));
}

/**
 * Water: seen and one belong to the first place, two to the second. The corners say how much light comes back from the bottom (red and
 * green) and how much foam there is (blue). See Flow in flow.ts.
 */
fn waterPoint(in: Point, isFront: bool, made: Surface, seen: vec3f, one: vec3f, two: vec3f) -> vec4f {
  let slope = normalize(vec3f(one.xy + two.xy, one.z * two.z));
  let rings = ringsAt(in.world);
  let normal = normalize(relief(normalize(in.normal) * select(-1.0, 1.0, isFront), in.world, in.uv, slope) - vec3f(rings.x, 0, rings.y));
  let base = made.water.rgb;
  let fleck = saturate((brightness(seen) - brightness(base)) / (1 - brightness(base)));
  let foam = max(smoothstep(1 - in.color.b, 1.5 - in.color.b, fleck), rings.z);
  let hidden = saturate(1 - in.color.r);
  let view = saturate(abs(dot(normal, normalize(frame.eye.xyz - in.world))));
  let sheen = pow(1 - view, 3.0) * ${SHEEN} * smoothstep(0.0, 0.25, hidden);
  let sky = mix(${three(HORIZON)}, ${three(ZENITH)}, view);
  let body = base * mix(${three(DEEP)}, ${three(SHALLOW)}, in.color.g);
  let rays = raysAt(in.uv) * ${RAY.strength} * smoothstep(0.02, 0.18, hidden) * in.color.r;
  let deep = mix(mix(body, base * 0.4 + 0.6, rays), sky, sheen);
  let color = graded(mix(deep, made.foam.rgb * (0.8 + 0.2 * fleck), foam), made) * lightOn(normal);
  return vec4f(encoded(color), max(1 - (1 - hidden) * (1 - sheen) * (1 - rays), foam * 0.92));
}

/** The finished point: seen is the colour picture, with the holes of hair in its alpha, and picture is the slope. */
fn shade(in: Point, isFront: bool, made: Surface, seen: vec4f, picture: vec3f, tint: vec3f) -> vec4f {
  let isHair = made.look.w > 0;
  let isLeaf = made.look.w > 1;
  // Fur is one soft form, so both sides of a card take the light from the same direction.
  let facing = select(-1.0, 1.0, isFront || isHair);
  let cover = strandCover(seen.a, in.uv);
  let edge = max(fwidth(cover), 0.0001);
  let leaf = leafCover(seen.a, in);
  let normal = relief(normalize(in.normal) * facing, in.world, in.uv, picture);

  let color = graded(seen.rgb * tint, made) * lightOn(normal);

  // After all pictures are read, because a point that is gone cannot help its neighbours any more.
  if (isLeaf && leaf < select(0.5, 0.04, softEdges)) { discard; }
  if (isHair && !isLeaf && cover <= 0.5) { discard; }
  let clear = made.look.z;
  let view = abs(dot(normal, normalize(frame.eye.xyz - in.world)));
  let hair = select(1.0, select(saturate((cover - 0.5) / edge), leaf, isLeaf), softEdges);
  let opacity = select(mix(1 - clear, 1 - clear * 0.35, pow(1 - view, 4.0)), 1.0, clear == 0);
  return vec4f(encoded(color), select(opacity, hair, isHair));
}
`;

/** The complete shader. */
export const WGSL = /* wgsl */ `${COMMON}
@group(1) @binding(0) var<uniform> surface: Surface;
@group(1) @binding(1) var pictures: sampler;
@group(1) @binding(2) var colorMap: texture_2d<f32>;
@group(1) @binding(3) var normalMap: texture_2d<f32>;
/** The pattern of the object, such as stripes: the square root of half the tint. Nobody reads it when there is none. */
@group(1) @binding(4) var patternMap: texture_2d<f32>;
/** For each frame of each movement, one matrix for each bone. Its three rows are the columns here. */
@group(2) @binding(0) var<storage, read> bones: array<mat3x4f>;

struct Corner {
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) color: vec4f,
  @location(4) column0: vec4f,
  @location(5) column1: vec4f,
  @location(6) column2: vec4f,
  @location(7) column3: vec4f,
}
@vertex
fn corner(in: Corner) -> Point {
  return placedAs(in, in.position, in.normal);
}

/** The same two for a part with a pattern. */
@vertex
fn patternedCorner(in: Corner, @location(12) spot: vec2f) -> Point {
  var out = placedAs(in, in.position, in.normal);
  out.spot = spot;
  return out;
}
@vertex
fn patternedMovingCorner(in: Corner, @location(8) held: vec4u, @location(9) weights: vec4f, @location(10) now: vec4f, @location(11) before: vec4f, @location(12) spot: vec2f) -> Point {
  var out = moved(in, held, weights, now, before);
  out.spot = spot;
  return out;
}

fn bone(index: u32, frames: vec4f) -> mat3x4f {
  let a = bones[u32(frames.x) + index];
  let b = bones[u32(frames.y) + index];
  return a * (1 - frames.z) + b * frames.z;
}

/** The same for an object with bones. now and before: the first bone of two frames, the way between them, and how strong it is. */
@vertex
fn movingCorner(in: Corner, @location(8) held: vec4u, @location(9) weights: vec4f, @location(10) now: vec4f, @location(11) before: vec4f) -> Point {
  return moved(in, held, weights, now, before);
}
fn moved(in: Corner, held: vec4u, weights: vec4f, now: vec4f, before: vec4f) -> Point {
  var sum = mat3x4f();
  for (var i = 0u; i < 4u; i++) {
    if (weights[i] == 0) { continue; }
    sum += bone(held[i], now) * (weights[i] * now.w);
    if (before.w > 0) { sum += bone(held[i], before) * (weights[i] * before.w); }
  }
  return placedAs(in, vec4f(in.position, 1) * sum, normalize(vec4f(in.normal, 0) * sum));
}

fn placedAs(in: Corner, position: vec3f, normal: vec3f) -> Point {
  return placed(mat4x4f(in.column0, in.column1, in.column2, in.column3), position, normal, in.uv, in.color.rgb);
}

@fragment
fn point(in: Point, @builtin(front_facing) isFront: bool) -> @location(0) vec4f {
  if (surface.water.w > 0) {
    let first = firstPlace(in.uv, surface);
    let one = textureSample(normalMap, pictures, first).xyz * 2 - 1;
    let two = textureSample(normalMap, pictures, secondPlace(in.uv, surface)).xyz * 2 - 1;
    return waterPoint(in, isFront, surface, textureSample(colorMap, pictures, first).rgb, one, two);
  }
  let picture = textureSample(normalMap, pictures, in.uv).xyz * 2 - 1;
  let seen = textureSample(colorMap, pictures, in.uv);
  let tint = tintAt(in, textureSampleLevel(patternMap, pictures, in.spot, 0).rgb);
  return shade(in, isFront, surface, seen, picture, tint);
}
`;
