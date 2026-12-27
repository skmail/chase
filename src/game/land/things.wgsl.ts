import { AIR_WGSL } from '../../engine/render/air.wgsl.ts';
import { FRAME_WGSL } from '../../engine/render/frame.wgsl.ts';
import { READER } from '../../world-objects/pack/reader.ts';
import { COMMON } from '../../world-objects/shader.ts';
import { MOST_THINGS } from '../world/chunk-job.ts';
import { CHUNK } from '../world/land.ts';
import { BODIES, BODY, TRAIL, TREADERS, SLOTS, worldWgsl } from './world.wgsl.ts';

/** Pictures in which things are drawn: the camera and three shadows. */
export const VIEWS = 4;
/** Things that all lists of one view can hold. A thing between two levels of detail is in two lists. */
export const LISTED = 160_000;
export const LEVELS = 4;
/** Rings around the camera in each level of detail. The lists of the camera go from the nearest ring to the farthest one, so near grass hides the far one before that is painted. */
export const RINGS = 8;
/** Numbers that one kind with one level needs: a ring each for the camera, and one for each shadow. */
export const COUNTED = RINGS + VIEWS - 1;

const KIND = /* wgsl */ `
/** One kind of object. box: its radius around the upright axis, its height, the metres from which it is gone, and how far wind bends its top. near: metres of its levels, their number, and 1 when it glows by itself. */
struct Kind { box: vec4f, near: vec4f }
/** place: x and height in the world, z in its piece of land, size. turn: around the upright axis, how the ground rises along x and z, kind with its own number from 0 to 1. */
struct Thing { place: vec4f, turn: vec4f }
fn placeOf(thing: Thing, slot: u32) -> vec3f {
  return vec3f(thing.place.x - world.eye.y, thing.place.y - world.eye.z, thing.place.z - world.slots[slot].x);
}
`;

/** Chooses what each view shows, and at which level of detail. First it counts, then it gives each list its place, then it writes the lists. */
export const CHOOSE_WGSL = /* wgsl */ `${FRAME_WGSL}${worldWgsl(1)}${KIND}
struct Part { count: u32, bucket: u32, isIndexed: u32, pad: u32 }
@group(2) @binding(0) var<storage, read> kinds: array<Kind>;
@group(2) @binding(1) var<storage, read> things: array<Thing>;
@group(2) @binding(2) var<storage, read> parts: array<Part>;
@group(2) @binding(3) var<storage, read_write> counts: array<atomic<u32>>;
@group(2) @binding(4) var<storage, read_write> starts: array<atomic<u32>>;
@group(2) @binding(5) var<storage, read_write> lists: array<u32>;
@group(2) @binding(6) var<storage, read_write> orders: array<u32>;

fn isSeen(matrix: mat4x4f, middle: vec3f, radius: f32) -> bool {
  let rows = transpose(matrix);
  for (var i = 0u; i < 4u; i++) {
    let axis = rows[i / 2u] * select(1.0, -1.0, (i & 1u) == 1u);
    let plane = rows[3] + axis;
    if (dot(plane.xyz, middle) + plane.w < -radius * length(plane.xyz)) { return false; }
  }
  return true;
}

/** Can the shadow of a thing fall into the picture? It runs away from the sun until it is far below all land. The edge of a shadow is up to 1.3 metres wide. */
fn isShadeSeen(middle: vec3f, radius: f32) -> bool {
  let ends = middle - look.sunDirection * max(middle.y + radius - look.floor + 40.0, 0.0) / max(look.sunDirection.y, 0.02);
  let rows = transpose(view.projection);
  for (var i = 0u; i < 4u; i++) {
    let plane = rows[3] + rows[i / 2u] * select(1.0, -1.0, (i & 1u) == 1u);
    if (max(dot(plane.xyz, middle), dot(plane.xyz, ends)) + plane.w < -(radius + 1.5) * length(plane.xyz)) { return false; }
  }
  return true;
}

/** In the full run a thing flies by in a streak: its second level comes at half the distance, and the coarse ones, that show a thicker form, only a little earlier. */
fn hurried() -> vec2f { return 1.0 + look.night.w * vec2f(0.45, 0.0); }

/** The two levels of a thing in a view, and how far the second one has come: x is 9 when it is not there. */
fn levelsOf(view_: u32, kind: Kind, place: vec3f, thing: Thing) -> vec3f {
  let size = thing.place.w;
  let far = length(place);
  let high = kind.box.y * size;
  let radius = max(kind.box.x * size, high * 0.5) * 1.05;
  if (far > kind.box.z * mix(size, 1.0, 0.5) + radius) { return vec3f(9.0); }
  let middle = place + vec3f(0.0, high * 0.5, 0.0);
  if (view_ == 0u) {
    if (!isSeen(view.projection, middle, radius)) { return vec3f(9.0); }
  } else {
    // Grass, small plants and fallen leaves throw no shadow: the map of light has the shade at their feet. Small stones throw none into the wide picture.
    if (kind.box.y < 0.12 || (kind.box.y < 1.6 && (kind.box.w > 0.0 || view_ == 3u))) { return vec3f(9.0); }
    if (!isSeen(view.sun[view_ - 1u], middle, radius) || !isShadeSeen(middle, radius)) { return vec3f(9.0); }
  }
  // Each thing changes at a distance of its own, so no ring of changes runs over the land. The change is long: the chase is fast.
  let near = far / mix(size, 1.0, 0.5) / (0.9 + 0.2 * fract(thing.turn.w * 7.31)) * hurried();
  let last = kind.near.z - 1.0;
  let one = min(smoothstep(kind.near.x * 0.76, kind.near.x * 1.08, near.x), last);
  let two = min(smoothstep(kind.near.y * 0.76, kind.near.y * 1.08, near.y), max(last - 1.0, 0.0));
  let three = min(smoothstep(kind.near.y * 1.8, kind.near.y * 2.45, near.y), max(last - 2.0, 0.0));
  if (view_ > 0u) {
    // A shadow shows less than the thing itself: of small plants only their mass, and in the second picture only their coarsest form.
    let coarser = select(select(0.0, 1.0, view_ == 3u), f32(view_), kind.box.y < 1.5);
    // The coarsest form of a tree lets no light through its crown: beams of a low sun or moon would go out at once when a tree takes it.
    let most = select(last, max(last - 1.0, 0.0), kind.box.y > 4.0);
    return vec3f(min(round(one) + round(two) + round(three) + coarser, most), 0.0, 0.0);
  }
  let level = one + two + three;
  let base = min(floor(level), last);
  return vec3f(base, min(base + 1.0, last), level - base);
}

struct Found { thing: u32, kind: u32, levels: vec3f, far: f32 }
fn find(id: vec3u) -> Found {
  // The land near the camera comes first, so that near plants hide the far ones before those are painted.
  let slot = (id.y + u32(world.eye.x / ${CHUNK}.0) + ${SLOTS - 1}u) % ${SLOTS}u;
  if (f32(id.x) >= world.slots[slot].z || world.slots[slot].w == 0.0) { return Found(0u, 0u, vec3f(9.0), 0.0); }
  let number = slot * ${MOST_THINGS}u + id.x;
  let thing = things[number];
  let kind = u32(thing.turn.w);
  if (kinds[kind].box.z == 0.0) { return Found(0u, 0u, vec3f(9.0), 0.0); }
  let place = placeOf(thing, slot);
  return Found(number, kind, levelsOf(id.z, kinds[kind], place, thing), length(place));
}
/** The number of a list part: kind and level, then the ring, or the shadow after all rings. */
fn bucketOf(view_: u32, found: Found, level: f32) -> u32 {
  // The rings of a level begin where the level begins, and each is a seventh wider than the one before it.
  let kind = kinds[found.kind].near;
  let begins = array<f32, 4>(kind.x * 0.33, kind.x * 0.76, kind.y * 0.76, kind.y * 1.8)[u32(level)];
  let ring = u32(clamp(log2(max(found.far * hurried().x / begins, 1.0)) * 5.0, 0.0, ${RINGS - 1}.0));
  return (found.kind * ${LEVELS}u + u32(level)) * ${COUNTED}u + select(ring, ${RINGS - 1}u + view_, view_ > 0u);
}

@compute @workgroup_size(64) fn count(@builtin(global_invocation_id) id: vec3u) {
  let found = find(id);
  if (found.levels.x > 8.0) { return; }
  atomicAdd(&counts[bucketOf(id.z, found, found.levels.x)], 1u);
  if (found.levels.z > 0.0) { atomicAdd(&counts[bucketOf(id.z, found, found.levels.y)], 1u); }
}

/** One thread for each view. */
@compute @workgroup_size(${VIEWS}) fn order(@builtin(local_invocation_id) id: vec3u) {
  let v = id.x;
  let buckets = arrayLength(&kinds) * ${LEVELS}u;
  let first = select(0u, ${RINGS - 1}u + v, v > 0u);
  let rings = select(1u, ${RINGS}u, v == 0u);
  var sum = v * ${LISTED}u;
  for (var b = 0u; b < buckets; b++) { for (var r = 0u; r < rings; r++) {
    let one = b * ${COUNTED}u + first + r;
    atomicStore(&starts[one], sum);
    sum += atomicLoad(&counts[one]);
  } }
  for (var i = 0u; i < arrayLength(&parts); i++) {
    let part = parts[i];
    let o = (v * arrayLength(&parts) + i) * 5u;
    let begin = atomicLoad(&starts[part.bucket * ${COUNTED}u + first]);
    let last = part.bucket * ${COUNTED}u + first + rings - 1u;
    orders[o] = part.count;
    orders[o + 1u] = atomicLoad(&starts[last]) + atomicLoad(&counts[last]) - begin;
    orders[o + 2u] = 0u;
    orders[o + 3u] = select(begin, 0u, part.isIndexed == 1u);
    orders[o + 4u] = begin;
  }
}

@compute @workgroup_size(64) fn place(@builtin(global_invocation_id) id: vec3u) {
  let found = find(id);
  if (found.levels.x > 8.0) { return; }
  let share = u32(found.levels.z * 127.0);
  let end = (id.z + 1u) * ${LISTED}u;
  let at = atomicAdd(&starts[bucketOf(id.z, found, found.levels.x)], 1u);
  if (at < end) { lists[at] = found.thing | (share << 17u); }
  if (found.levels.z > 0.0) {
    let next = atomicAdd(&starts[bucketOf(id.z, found, found.levels.y)], 1u);
    if (next < end) { lists[next] = found.thing | (share << 17u) | (1u << 24u); }
  }
}
`;

/** Draws the chosen things. Group 1 is the part of the object, group 2 the lists, group 3 the land. */
export const THINGS_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}${COMMON}${READER}${worldWgsl(3)}${KIND}
@group(2) @binding(0) var<storage, read> kinds: array<Kind>;
@group(2) @binding(1) var<storage, read> things: array<Thing>;
@group(2) @binding(2) var<storage, read> lists: array<u32>;

struct Shown {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @location(3) color: vec3f, @location(4) spot: vec2f,
  // How far this level of detail has come or gone, below 0 when it goes. Then the light of the sky, and the thing's own number.
  @location(5) @interpolate(flat) fade: f32, @location(6) open: f32, @location(7) @interpolate(flat) own: f32,
  // The light of the glowing plants around it, and how much it glows by itself.
  @location(8) glow: vec4f,
}

/** The wind runs over the land in long waves, with small ones in them. */
fn windAt(place: vec2f, own: f32) -> vec2f {
  let at = place + vec2f(world.eye.y, -world.eye.x);
  let time = world.eye.w;
  let wave = sin(dot(at, vec2f(0.21, 0.13)) - time * 1.7) * 0.6 + sin(dot(at, vec2f(-0.47, 0.71)) - time * 2.9 + own * 3.0) * 0.4;
  let small = sin(time * (5.0 + own * 3.0) + own * 40.0);
  return vec2f(0.75, 0.66) * (0.55 + 0.45 * wave) + vec2f(-0.66, 0.75) * small * 0.16;
}

/** Metres beside the camera at which an animal ran, so many metres behind where it is now. */
fn ranAt(animal: u32, behind: f32) -> f32 {
  let at = clamp(behind, 0.0, ${TRAIL - 1.001});
  let k = u32(at);
  let a = world.trails[animal * ${TRAIL / 4}u + k / 4u][k % 4u];
  let b = world.trails[animal * ${TRAIL / 4}u + (k + 1u) / 4u][(k + 1u) % 4u];
  return mix(a, b, at - f32(k));
}

/** A body of some width that runs through plants: they open before it, swing after it, and stay pressed down in its track for some seconds. */
fn pressed(aside: f32, behind: f32, wide: f32) -> vec3f {
  if (abs(aside) > 1.6 || behind < -1.8 || behind > ${TRAIL}.0) { return vec3f(0.0); }
  let side = select(-1.0, 1.0, aside > 0.0);
  let after = max(behind, 0.0) / 12.0;
  let comes = smoothstep(-1.8, -0.5, behind);
  let swing = comes * exp(-after * 3.2) * cos(after * 13.0) * exp(-aside * aside * 1.6);
  // The track itself is narrow, and rises slowly.
  let track = comes * exp(-after * 0.45) * smoothstep(${TRAIL}.0, ${TRAIL - 8}.0, behind) * exp(-aside * aside * 5.0);
  return (vec3f(side * 0.62, -0.34 * abs(swing), -0.5) * swing + vec3f(side * 0.35, -0.75, -0.6) * track * (1.0 - 0.6 * abs(swing))) * wide * 3.0;
}

/** What the animals do to a small plant. The first two balls of each of the three are its trunk. */
fn brushed(place: vec3f, up: f32) -> vec3f {
  var push = vec3f(0.0);
  for (var animal = 0u; animal < ${BODIES / BODY}u; animal++) {
    let i = animal * ${BODY}u;
    let behind = place.z - (world.bodies[i].z + world.bodies[i + 1u].z) * 0.5;
    if (behind < -1.8 || behind > ${TRAIL}.0) { continue; }
    push += pressed(place.x - ranAt(animal, behind), behind, world.bodies[i].w);
  }
  for (var i = 0u; i < ${TREADERS}u; i++) {
    let one = world.treaders[i];
    if (one.w == 0.0) { break; }
    push += pressed(place.x - one.x, place.z - one.z, one.w);
  }
  // Where many ran, a plant lies flat and goes no deeper.
  return push / max(1.0, length(push) / 0.95) * up * smoothstep(34.0, 26.0, length(place));
}

fn stand(index: u32, listed: u32, isLeaf: bool) -> Shown {
  let number = listed & 0x1ffffu;
  let share = f32((listed >> 17u) & 127u) / 127.0;
  let isNext = (listed >> 24u) == 1u;
  let found = packedAt(index);
  let thing = things[number];
  let kind = kinds[u32(thing.turn.w)];
  let own = fract(thing.turn.w);
  let place = placeOf(thing, number / ${MOST_THINGS}u);
  var size = thing.place.w;
  // A small plant grows out of the ground far away, and does not come from nothing.
  if (kind.box.z < 300.0) { size *= smoothstep(1.0, 0.8, length(place) / (kind.box.z * mix(size, 1.0, 0.5))); }
  let s = sin(thing.turn.x);
  let c = cos(thing.turn.x);
  let model = found.position * size;
  var spot = vec3f(c * model.x + s * model.z, model.y, c * model.z - s * model.x);
  let up = saturate(found.position.y / kind.box.y);
  spot.y += dot(spot.xz, thing.turn.yz);
  let bend = windAt(place.xz, own) * look.wind * kind.box.w * up * up * size * kind.box.y;
  spot += vec3f(bend.x, -dot(bend, bend) * 0.5 / max(kind.box.y * size, 0.1), bend.y);
  // Wood and stone have no flex, and nothing moves them.
  if (kind.box.w > 0.0 && kind.box.y < 2.6 && length(place) < 34.0) { spot += brushed(place, up) * min(kind.box.y * size, 0.9); }
  if (isLeaf) {
    // Each spray trembles by itself.
    let own_ = dot(found.position, vec3f(7.1, 5.3, 9.7));
    spot += vec3f(sin(world.eye.w * 3.1 + own_), sin(world.eye.w * 2.3 + own_ * 1.7), cos(world.eye.w * 2.7 + own_)) * look.wind * 0.012 * kind.box.y * up * kind.box.w * 4.0;
  }
  let normal = vec3f(c * found.normal.x + s * found.normal.z, found.normal.y, c * found.normal.z - s * found.normal.x);
  var out: Shown;
  out.world = spot + place;
  out.clip = view.projection * vec4f(out.world, 1.0);
  out.normal = vec3f(normal.x - thing.turn.y * normal.y, normal.y, normal.z - thing.turn.z * normal.y);
  out.uv = found.uv;
  out.color = found.color * 2.0;
  out.spot = found.spot;
  out.fade = select(-share, 1.0 - share, isNext);
  out.own = own;
  out.glow = vec4f(glowAt(out.world, besideWay(out.world), vec3f(0.0), spot.y), kind.near.w * smoothstep(0.25, 0.7, up));
  // Deep in a crown or a clump little sky is left.
  let across = length(found.position.xz) / kind.box.x;
  if (kind.box.y > 4.0) { out.open = select(0.8, mix(0.3, 1.0, smoothstep(0.35, 1.0, max(across * 1.15, up))), isLeaf); }
  else { out.open = mix(select(0.55, 0.3, isLeaf), 1.0, smoothstep(0.0, select(0.4, 0.8, isLeaf), up)); }
  return out;
}

@vertex fn solidCorner(@builtin(vertex_index) index: u32, @builtin(instance_index) number: u32) -> Shown {
  var out = stand(index, lists[number], false);
  // What changes its level is painted apart: a fragment that can be left out costs the card its early look at the depth.
  if (out.fade != 0.0) { out.clip = vec4f(0.0, 0.0, -1.0, 1.0); }
  return out;
}
@vertex fn meltingCorner(@builtin(vertex_index) index: u32, @builtin(instance_index) number: u32) -> Shown {
  // Most things do not change now: for them nothing else is worked out.
  let share = (lists[number] >> 17u) & 127u;
  if (share == 0u || share == 127u) { var none: Shown; none.clip = vec4f(0.0, 0.0, -1.0, 1.0); return none; }
  return stand(index, lists[number], false);
}
/** A corner of a leaf carries what changes slowly over it: the light of the sky, and the air before it with the part of the light that comes through. */
struct Leafy {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) color: vec3f,
  @location(4) sky: vec3f,
  @location(5) air: vec4f,
  /** fade, own, glow, open: see Shown. */
  @location(6) traits: vec4f,
}
@vertex fn leafCorner(@builtin(vertex_index) index: u32, @builtin(instance_index) number: u32) -> Leafy {
  let stood = stand(index, lists[number], true);
  let ray = normalize(stood.world);
  let air = vec4f(airAt(vec3f(ray.x, max(ray.y, 0.0), ray.z)), clearTo(stood.world));
  return Leafy(stood.clip, stood.world, stood.normal, stood.uv, stood.color, stood.glow.rgb + skylight(normalize(stood.normal), stood.open), air, vec4f(stood.fade, stood.own, stood.glow.w, stood.open));
}
@vertex fn leafCast(@builtin(vertex_index) index: u32, @builtin(instance_index) number: u32) -> Shown { return stand(index, lists[number], true); }

fn pointOf(in: Shown) -> Point { return Point(in.clip, in.world, in.normal, in.uv, in.color, in.spot); }

/** The gloss of a leaf. There are many layers of them, so the light of the sky comes from the corners. */
fn waxed(normal: vec3f, in: Leafy, sun: f32) -> vec3f {
  let eye = -normalize(in.world);
  let facing = dot(normal, eye);
  let edge = 1.0 - abs(facing);
  let share = 0.022 + 0.16 * edge * edge * edge * edge;
  return (in.sky * share + highlight(normal * sign(facing), eye, 0.48, sun)) * saturate(in.traits.w * 1.4 - 0.4) * 0.6;
}

/** A thing that glows is brightest in its own strong colours. */
fn lampOf(color: vec3f, glow: f32) -> vec3f { return color * color * glow * 9.0 * max(1.0 - dot(look.sunLight, vec3f(0.12)), 0.0); }

fn solidLight(in: Shown) -> vec4f {
  let seen = pictureAt(in.uv);
  let normal = relief(normalize(in.normal), in.world, in.uv, seen.slope);
  let tint = tintAt(pointOf(in), textureSampleLevel(patternMap, once, in.spot, 0.0).rgb);
  let color = graded(seen.color.rgb * tint, part.surface) * (0.86 + 0.28 * in.own);
  // Dark wood and stone are a little denser than pale ones, but nothing here is polished. Where the form turns inside one point, the point shows all of these
  // sides at once and is rougher: else single points of a rock would glint and go out again as it flies past.
  let turns = min(dot(dpdx(normal), dpdx(normal)) + dot(dpdy(normal), dpdy(normal)), 0.36);
  let rough = min(sqrt(pow(mix(0.72, 0.88, smoothstep(0.02, 0.3, brightness(color))), 2.0) + turns), 1.0);
  return vec4f(hazed(surfaced(color, in.world, normal, in.open, rough) + color * in.glow.rgb + lampOf(color, in.glow.w), in.world), 1.0);
}

/** The same pattern in each frame, so that a level that comes covers exactly the points that the other one leaves. */
fn grainAt(clip: vec4f) -> f32 { return fract(52.9829189 * fract(dot(floor(clip.xy), vec2f(0.06711056, 0.00583715)))); }

struct Melting { @location(0) color: vec4f, @builtin(sample_mask) mask: u32 }
/** A solid thing between two levels: each of the four samples of a point belongs to one of them. */
@fragment fn melting(in: Shown) -> Melting {
  let grains = fract(vec4f(grainAt(in.clip)) + vec4f(0.0, 0.5, 0.25, 0.75));
  let isHere = select((grains >= vec4f(-in.fade)), (grains < vec4f(1.0 - in.fade)), (in.fade > 0.0));
  return Melting(solidLight(in), dot(select(vec4u(0u), vec4u(1u, 2u, 4u, 8u), isHere), vec4u(1u)));
}

@fragment fn solid(in: Shown) -> @location(0) vec4f { return solidLight(in); }

/** How much of a pixel a leaf covers. A card that is seen from its side would be a streak. */
fn coverOf(alpha: f32, uv: vec2f, place: vec3f) -> f32 {
  let level = levelOf(uv * vec2f(textureDimensions(coverMap)));
  let share = saturate((alpha - 0.2) / 0.8);
  let sharp = max(1.0 / max(fwidth(share), 0.001), 1.0);
  let cover = saturate(((share - 0.5) * mix(sharp, 1.0, smoothstep(0.0, 1.5, level)) + 0.5) * (level * 0.03 + 1.0));
  let facing = abs(dot(normalize(cross(dpdx(place), dpdy(place))), normalize(place)));
  return cover * smoothstep(0.04, 0.2, facing);
}

/** Real leaves are dark, and more olive than green. Each plant has a tone of its own, and a few of them are dry. Straw and glowing caps stay as they are. */
fn natural(color: vec3f, own: f32) -> vec3f {
  let green = saturate((color.g - max(color.r * 0.96, color.b * 1.02)) / (color.g + 0.001) * 7.0);
  let bright = dot(color, vec3f(0.2126, 0.7152, 0.0722));
  let olive = mix(vec3f(bright), color, 0.8) * mix(vec3f(0.74, 0.86, 0.46), vec3f(1.02, 0.9, 0.44), smoothstep(0.55, 1.0, own)) * (0.5 + 0.5 * fract(own * 7.3));
  return mix(color * (0.82 + 0.36 * own), olive, green);
}

/** The relief of a leaf is seen only on the first level of detail. Behind that a leaf is as small as a point of the screen. */
override hasRelief: bool = true;
struct Blade { color: vec3f, normal: vec3f }
fn bladeAt(in: Leafy) -> Blade {
  let first = textureSample(firstMap, smoothly, in.uv);
  let second = textureSample(secondMap, smoothly, in.uv).rgb;
  let looked = textureSampleLevel(palette, once, vec2f((first.r * 255.0 + 0.5) / 256.0, 0.5), 0.0).rgb * second * (255.0 / 128.0);
  let color = select(looked, second, how.relief.y > 0.0);
  let normal = normalize(in.normal);
  if (!hasRelief) { return Blade(color, normal); }
  return Blade(color, relief(normal, in.world, in.uv, slopeOf(in.uv, stored(first))));
}

@fragment fn leaf(in: Leafy) -> @location(0) vec4f {
  // Most of a card is empty. So its cover comes first, and only where a leaf is all pictures of it are read.
  let cover = coverOf(0.2 + 0.8 * textureSample(coverMap, smoothly, in.uv).r, in.uv, in.world);
  let grain = grainAt(in.clip);
  let isGone = select((grain < -in.traits.x), (grain >= 1.0 - in.traits.x), (in.traits.x > 0.0));
  // What comes right before the camera goes away softly: it would hide the whole picture.
  let isNear = grain > smoothstep(0.45, 1.3, length(in.world));
  if (cover < 0.04 || isGone || isNear) { discard; }
  let blade = bladeAt(in);
  let normal = blade.normal;
  let color = natural(graded(blade.color * in.color, part.surface), in.traits.y);
  let sun = sunOnLeaf(in.world, normal);
  let toSun = dot(normal, look.sunDirection);
  // A leaf is a lamp when the sun is behind it: yellow-green, and strongest when we look towards the sun.
  let towards = pow(saturate(dot(normalize(in.world), look.sunDirection)), 4.0);
  let through = look.leafLight * (0.3 + 1.5 * towards) * saturate(0.6 - toSun * 0.4);
  // Only the green of a living leaf filters the light. Dry straw lets it through as it is.
  let living = smoothstep(0.92, 1.05, color.g / (color.r + 0.001));
  let warm = color * mix(vec3f(1.0, 0.94, 0.8), vec3f(0.92, 1.22, 0.4), living) + vec3f(0.006, 0.008, 0.001) * living;
  let light = color * (saturate(toSun * 0.75 + 0.25) * sun * look.sunLight + in.sky) + lampOf(color, in.traits.z) + warm * through * sun * look.sunLight * mix(0.5, 1.0, in.traits.w)
    // The skin of a leaf is wax. A card has two sides, and the one that we see has the gloss.
    + waxed(normal, in, sun);
  return vec4f(mix(in.air.rgb, light, in.air.a), cover);
}

@fragment fn leafShadow(in: Shown) {
  let alpha = textureSample(coverMap, smoothly, in.uv).r;
  if (alpha < 0.4) { discard; }
}
`;
