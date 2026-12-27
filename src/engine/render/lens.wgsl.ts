import { AIR_WGSL } from './air.wgsl.ts';
import { FRAME_WGSL } from './frame.wgsl.ts';

/** Metres that stand for the sky. */
const ENDLESS = '9000.0';
/** Animals that run with the camera. */
export const MOVERS = 4;

const LENS_WGSL = /* wgsl */ `
/** place: relative to the camera, and its radius. moved: metres since the last picture, and the height of the ground below it. */
struct Mover { place: vec4f, moved: vec4f }
struct Lens {
  // The last picture: from metres relative to its camera to its screen.
  before: mat4x4f,
  // Metres that the camera moved since then, and how many of these moves fit into the time that the film is open.
  moved: vec3f, open: f32,
  // Everything between these two distances is sharp. The height of still water relative to the camera.
  // Then 1 when the picture before this one shows the same scene.
  near: f32, far: f32, water: f32, lasts: f32,
  movers: array<Mover, ${MOVERS}>,
}

/** Along a pixel, for each metre straight ahead. */
fn rayOf(screen: vec2f) -> vec3f { return view.forward.xyz + view.right.xyz * screen.x + view.up.xyz * screen.y; }
fn screenOf(uv: vec2f) -> vec2f { return vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0); }
fn uvOf(clip: vec4f) -> vec2f { return vec2f(clip.x / clip.w * 0.5 + 0.5, 0.5 - clip.y / clip.w * 0.5); }
/** Metres straight ahead. */
fn aheadOf(depth: f32) -> f32 { return min(view.projection[3].z / max(depth, 0.000001), ${ENDLESS}); }
/** The same pattern in each picture, so that it cannot flicker. */
fn grainAt(at: vec2f) -> f32 { return fract(52.9829189 * fract(dot(floor(at), vec2f(0.06711056, 0.00583715)))); }
`;

/** Metres straight ahead, half the size: all that follows looks there, and not into the large picture with four depths for each point. */
export const DISTANCES_WGSL = /* wgsl */ `${FRAME_WGSL}${LENS_WGSL}
@group(1) @binding(0) var depths: texture_depth_multisampled_2d;
@fragment fn distances(in: Cover) -> @location(0) vec4f { return vec4f(aheadOf(textureLoad(depths, vec2u(in.position.xy) * 2u, 0)), 0.0, 0.0, 1.0); }
`;

/**
 * What the air and the narrow places do with the light, half the size. Colour: light beams, how much more or less light than the even haze the air in
 * front of each place gives, through the shadow pictures. Alpha: the light that is left where things come close to each other, under a belly, between
 * leaves, in the locks of a mane.
 */
export const SHADES_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}${LENS_WGSL}
@group(1) @binding(0) var ahead_: texture_2d<f32>;

fn litAt(place: vec3f) -> f32 {
  for (var c = 0u; c < 3u; c++) {
    let spot = (view.sun[c] * vec4f(place, 1.0)).xyz;
    if (max(abs(spot.x), abs(spot.y)) > 0.97 || spot.z > 1.0 || spot.z < 0.0) { continue; }
    return textureSampleCompareLevel(shadowMaps, shadowed, vec2f(spot.x * 0.5 + 0.5, 0.5 - spot.y * 0.5), c, spot.z);
  }
  return 1.0;
}

/**
 * Mist lies in banks that drift with the wind: 0 in a gap between two of them, about 1 in the mean. The place starts again after WRAP metres, so each size of
 * lump has a whole number of them in there: 1, 3 and 7 parts of 32 for each metre. Small banks are made of the last two, large ones of the first two.
 */
fn bankAt(place: vec3f) -> f32 {
  let at = (vec3f(place.x + view.eye.x, (place.y - look.floor) * 1.7, place.z + view.eye.z) - vec3f(view.eye.w * 0.8, 0.0, view.eye.w * 0.45)) / 32.0;
  let middle = lump(at * 3.0);
  let wide = lump(at);
  let fine = lump(at * 7.0 + vec3f(0.0, view.eye.w * 0.05, 0.0));
  let banks = mix(middle * 0.68 + fine * 0.32, wide * 0.68 + middle * 0.32, saturate((look.dust.y - 1.0) / 1.4));
  return smoothstep(0.3, 0.8, banks) * 2.1;
}

const STEPS = 16.0;
/** Air that is mostly in shade is as bright as the even haze says. */
const EVEN = 0.6;

fn beamsAt(ahead: f32, screen: vec2f, start: f32) -> vec3f {
  let ray = rayOf(screen);
  let long = length(ray);
  let far = min(ahead * long, look.dust.x);
  let towards = ray / long;
  var sum = 0.0;
  var banks = 0.0;
  var before = 0.0;
  for (var k = 0.0; k < STEPS; k += 1.0) {
    // Short steps near the camera, where the beams are large in the picture.
    let t = (k + start) / STEPS;
    let at = far * t * t;
    let place = towards * at;
    let low = look.mist * exp(-max(place.y - look.floor, 0.0) / look.mistHigh);
    let bank = bankAt(place);
    let part = exp(-at / (look.dust.x * 0.63)) * (at - before) / look.haze;
    let lit = litAt(place);
    sum += (lit - EVEN) * (1.0 + low * bank) * part;
    banks += (bank - 1.0) * (0.25 + low) * (0.55 + 0.9 * lit) * part;
    before = at;
  }
  // Drops and dust send most light straight on: a beam is strong against the sun.
  let facing = saturate(dot(towards, look.sunDirection) * 0.5 + 0.5);
  let strength = 0.35 + 1.5 * pow(facing, 4.0);
  // A bank has the light of the air behind it, and where the mist is open the land shows through.
  let air = airAt(vec3f(towards.x, max(towards.y, 0.0), towards.z));
  return look.sunLight * sum * strength * 0.42 + air * clamp(banks * 1.5 * look.dust.z, -0.2, 0.5);
}

/** A place of the scene. Each point here has the distance of the first of four points of the scene. */
fn placeAt(at: vec2f) -> vec3f {
  let size = vec2f(textureDimensions(ahead_));
  let found = clamp(floor(at), vec2f(0.0), size - 1.0);
  return rayOf(screenOf((found + 0.25) / size)) * textureLoad(ahead_, vec2u(found), 0).r;
}
/** The shorter one of two steps: it stays on the same surface. */
fn shorter(a: vec3f, b: vec3f) -> vec3f { return select(b, a, dot(a, a) < dot(b, b)); }

const TAPS = 14.0;
/** Metres that a surface looks around itself, and the largest part of the height of the picture that this takes. */
const REACH = 0.7;
const WIDEST = 0.16;

fn creasesAt(at: vec2f, ahead: f32, grain: f32) -> f32 {
  if (ahead > 140.0) { return 1.0; }
  let here = placeAt(at);
  let across = shorter(placeAt(at + vec2f(1.0, 0.0)) - here, here - placeAt(at - vec2f(1.0, 0.0)));
  let down = shorter(placeAt(at + vec2f(0.0, 1.0)) - here, here - placeAt(at - vec2f(0.0, 1.0)));
  var normal = normalize(cross(down, across));
  if (dot(normal, here) > 0.0) { normal = -normal; }
  let tall = min(REACH / (ahead * length(view.up.xyz) * 2.0), WIDEST);
  let reach = tall * ahead * length(view.up.xyz) * 2.0;
  let wide = tall * length(view.up.xyz) / length(view.right.xyz);
  let size = vec2f(textureDimensions(ahead_));
  var hidden = 0.0;
  for (var k = 0.0; k < TAPS; k += 1.0) {
    let turn = (k + grain) * 2.3999632 + grain * 6.2831853;
    let far = (k + 0.5 + grain * 0.5) / TAPS;
    let to = placeAt(at + vec2f(cos(turn) * wide, sin(turn) * tall) * size * far * far) - here;
    let near = dot(to, to);
    hidden += max(dot(to, normal) - 0.006 - 0.0015 * ahead, 0.0) / (sqrt(near) * 0.6 + near + 0.004) * saturate(1.3 - near / (reach * reach));
  }
  return pow(saturate(1.0 - hidden * 2.3 / TAPS), 1.35);
}

/** A thin thing throws no shadow in the large pictures of the sun, so its foot would float. From each point a short way goes towards the sun, over what the screen shows. */
const TOUCH = 0.7;
fn touchedAt(at: vec2f, ahead: f32, grain: f32) -> f32 {
  if (ahead > 45.0 || look.sunDirection.y < 0.02) { return 1.0; }
  let here = placeAt(at) * 0.998;
  let size = vec2f(textureDimensions(ahead_));
  let long = TOUCH * (0.6 + ahead * 0.05);
  for (var k = 0.0; k < 9.0; k += 1.0) {
    let part = (k + 0.4 + grain) / 9.4;
    let place = here + look.sunDirection * long * part * part + vec3f(0.0, 0.008, 0.0);
    let clip = view.projection * vec4f(place, 1.0);
    if (clip.w < 0.1) { break; }
    let uv = uvOf(clip);
    if (any(uv < vec2f(0.0)) || any(uv >= vec2f(1.0))) { break; }
    let over = clip.w - textureLoad(ahead_, vec2u(uv * size), 0).r;
    if (over > 0.012 + 0.003 * ahead && over < 0.45) { return mix(0.42 + 0.3 * part, 1.0, smoothstep(30.0, 45.0, ahead)); }
  }
  return 1.0;
}

@fragment fn shades(in: Cover) -> @location(0) vec4f {
  let ahead = textureLoad(ahead_, vec2u(in.position.xy), 0).r;
  let grain = grainAt(in.position.xy);
  return vec4f(beamsAt(ahead, in.screen, grain), creasesAt(in.position.xy, ahead, grain) * touchedAt(in.position.xy, ahead, grain));
}
`;

/** Takes the grain away: the mean of 16 points is one round of it. Only places that are as far away count, so nothing runs over the edge of a thing. */
export const EVENED_WGSL = /* wgsl */ `${FRAME_WGSL}
@group(1) @binding(0) var ahead_: texture_2d<f32>;
@group(1) @binding(1) var shaded: texture_2d<f32>;
@fragment fn evened(in: Cover) -> @location(0) vec4f {
  let most = vec2i(textureDimensions(ahead_)) - 1;
  let at = vec2i(in.position.xy);
  let ahead = textureLoad(ahead_, at, 0).r;
  var beams = vec4f(0.0);
  var open = vec2f(0.0);
  for (var y = -1; y <= 2; y++) { for (var x = -1; x <= 2; x++) {
    let there = clamp(at + vec2i(x, y), vec2i(0), most);
    let found = textureLoad(shaded, there, 0);
    let apart = abs(textureLoad(ahead_, there, 0).r - ahead);
    beams += vec4f(found.rgb, 1.0) * (0.001 + saturate(1.0 - apart / (0.15 * ahead + 0.1)));
    open += vec2f(found.a, 1.0) * (0.001 + saturate(1.0 - apart / (0.03 * ahead + 0.05)));
  } }
  return vec4f(beams.rgb / beams.a, open.x / open.y);
}
`;

/** The scene with its beams, and still water that mirrors what stands around it. Alpha: metres straight ahead. */
export const AIRED_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}${LENS_WGSL}
@group(1) @binding(0) var<uniform> lens: Lens;
@group(1) @binding(1) var depths: texture_depth_multisampled_2d;
@group(1) @binding(2) var scene: texture_2d<f32>;
@group(1) @binding(3) var evened: texture_2d<f32>;
@group(1) @binding(4) var softly: sampler;
@group(1) @binding(5) var ahead_: texture_2d<f32>;

fn aheadNear(uv: vec2f) -> f32 {
  let size = vec2f(textureDimensions(ahead_));
  return textureLoad(ahead_, vec2u(clamp(uv * size, vec2f(0.0), size - 1.0)), 0).r;
}
/** The exact one, for the edge of what the water mirrors. */
fn aheadAt(uv: vec2f) -> f32 {
  let size = vec2f(textureDimensions(depths));
  return aheadOf(textureLoad(depths, vec2u(clamp(uv * size, vec2f(0.0), size - 1.0)), 0));
}

/** Beams and creases of the four points around a place, only of those that are as far away as it. */
fn shadesAt(uv: vec2f, ahead: f32) -> vec4f {
  let size = vec2f(textureDimensions(ahead_));
  let spot = uv * size - 0.5;
  let low = floor(spot);
  let part = spot - low;
  var beams = vec4f(0.0);
  var open = vec2f(0.0);
  for (var k = 0; k < 4; k++) {
    let off = vec2f(f32(k & 1), f32(k >> 1));
    let there = vec2u(clamp(low + off, vec2f(0.0), size - 1.0));
    let found = textureLoad(evened, there, 0);
    let apart = abs(textureLoad(ahead_, there, 0).r - ahead);
    let near = mix(1.0 - part.x, part.x, off.x) * mix(1.0 - part.y, part.y, off.y) + 0.02;
    beams += vec4f(found.rgb, 1.0) * near * (0.001 + saturate(1.0 - apart / (0.15 * ahead + 0.1)));
    open += vec2f(found.a, 1.0) * near * (0.001 + saturate(1.0 - apart / (0.03 * ahead + 0.05)));
  }
  return vec4f(beams.rgb / beams.a, open.x / open.y);
}

const LOOKS = 36.0;
/** What a ray that leaves the water meets on the screen. Alpha: how sure it is. */
fn mirrored(place: vec3f, along: vec3f, start: f32) -> vec4f {
  var last = 0.0;
  for (var k = 0.0; k < LOOKS; k += 1.0) {
    let t = (k + start + 0.2) / LOOKS;
    // The first steps are short for what stands in the water, and the last ones reach the hills behind a lake.
    let far = 240.0 * t * t * t * t + 1.5 * t;
    let clip = view.projection * vec4f(place + along * far, 1.0);
    if (clip.w < 0.1) { return vec4f(0.0); }
    let uv = uvOf(clip);
    if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return vec4f(0.0); }
    let behind = clip.w - aheadNear(uv);
    if (behind > 0.0 && behind < 0.4 + (far - last) * 2.0) {
      // Halve the last step to find the edge.
      var a = last;
      var b = far;
      var found = uv;
      for (var i = 0; i < 5; i++) {
        let half = (a + b) * 0.5;
        let there = view.projection * vec4f(place + along * half, 1.0);
        found = uvOf(there);
        if (there.w > aheadAt(found)) { b = half; } else { a = half; }
      }
      let side = min(min(found.x, 1.0 - found.x), min(found.y, 1.0 - found.y));
      return vec4f(textureSampleLevel(scene, softly, found, 0.0).rgb, smoothstep(0.0, 0.08, side) * smoothstep(1.0, 0.9, t));
    }
    last = far;
  }
  return vec4f(0.0);
}

fn ripple(at: vec2f, along: vec2f, long: f32, speed: f32) -> vec2f {
  return along * cos(dot(at, along) * 6.2831853 / long + view.eye.w * speed);
}

@fragment fn aired(in: Cover) -> @location(0) vec4f {
  let uv = vec2f(in.screen.x * 0.5 + 0.5, 0.5 - in.screen.y * 0.5);
  let found = textureLoad(scene, vec2u(in.position.xy), 0);
  let ahead = aheadOf(textureLoad(depths, vec2u(in.position.xy), 0));
  let ray = rayOf(in.screen);
  // Far away the haze lies over it. Light that comes back from the surfaces in a crease has their colour.
  let shades = shadesAt(uv, ahead);
  let left = mix(1.0, shades.a, clearTo(ray * min(ahead, 1000.0)));
  // A very strong colour can lie a little below 0, and the power below would make that endless. No light of the scene is as bright as the upper limit.
  let scene_ = clamp(found.rgb, vec3f(0.0), vec3f(100.0));
  let own = scene_ / (max(scene_.r, max(scene_.g, scene_.b)) + 0.0001);
  var light = scene_ * pow(vec3f(left), 0.95 - 0.4 * own);
  // Where water lies, the scene leaves less than 1 in alpha, and the ray meets the plane of the water before the ground.
  let surface = lens.water / min(ray.y, -0.0001);
  let covered = 1.0 - found.a;
  if (covered > 0.01 && ray.y < 0.0 && surface < ahead + 0.02) {
    let place = ray * surface;
    let far = length(place);
    let at = vec2f(place.x + view.eye.x, place.z + view.eye.z);
    let bend = ripple(at, vec2f(0.8, 0.6), 1.28, 1.9) + ripple(at, vec2f(-0.6, 0.8), 0.64, 2.7) * 0.6 + ripple(at, vec2f(0.28, -0.96), 0.32, 3.9) * 0.35;
    let gust = gustAt(at);
    let wide = ripple(at, vec2f(0.6, -0.8), 5.12, 1.1) + ripple(at, vec2f(0.28, 0.96), 2.56, 1.6) * 0.7;
    let normal = normalize(vec3f(bend.x, 0.0, bend.y) * 0.016 * exp(-far / 30.0) + vec3f(wide.x, 0.0, wide.y) * 0.016 * gust * exp(-far / 90.0) + vec3f(0.0, 1.0, 0.0));
    // Each point meets another small wave: over some pictures that draws the mirror out into long soft shapes.
    let grain = grainAt(in.position.xy);
    var along = reflect(place / far, normal);
    along.y = abs(along.y) + WAVES_LIFT * gust * grain * grain;
    let seen = mirrored(place, normalize(along), grain);
    // The water mirrors the sky already: what stands in front of the sky takes its place.
    let shine = waterShine(dot(-place / far, normal), gust);
    let sky = airAt(normalize(vec3f(along.x, abs(along.y) + 0.02, along.z)));
    // Only calm water is a mirror. Where the wind goes over it, each thing on the shore is broken into so many pieces that the sky wins.
    let clean = mix(1.0, 0.28, gust) * mix(1.0, 0.45, smoothstep(25.0, 120.0, far));
    let share = min(shine * 1.4 + 0.04, 1.0) * clean * covered * seen.a * clearTo(place);
    light = max(light + (seen.rgb - sky * 0.8) * share, light * 0.25);
  }
  light = max(light + shades.rgb, light * 0.7);
  return vec4f(light, ahead);
}
`;

/** Where a place of this picture was in the last one, before the division. The animals carry their places with them. */
const MOVED_WGSL = /* wgsl */ `
fn wasAt(screen: vec2f, ahead: f32) -> vec4f {
  let place = rayOf(screen) * ahead;
  var moved = lens.moved;
  for (var k = 0u; k < ${MOVERS}u; k++) {
    let mover = lens.movers[k];
    let inside = smoothstep(mover.place.w, mover.place.w * 0.8, length(place - mover.place.xyz)) * smoothstep(0.02, 0.12, place.y - mover.moved.w);
    moved -= mover.moved.xyz * inside;
  }
  return lens.before * vec4f(place + moved, 1.0);
}
`;

/**
 * Many pictures become one: each looks through another part of a point, and what they saw follows the places on the screen. So an edge gets the looks
 * of about ten pictures. Alpha: metres straight ahead, of this picture.
 */
export const STEADY_WGSL = /* wgsl */ `${FRAME_WGSL}${LENS_WGSL}
@group(1) @binding(0) var<uniform> lens: Lens;
@group(1) @binding(1) var aired: texture_2d<f32>;
@group(1) @binding(2) var before: texture_2d<f32>;
@group(1) @binding(3) var softly: sampler;
${MOVED_WGSL}
/** Bright points count less, else one of them would flicker for many pictures. Then brightness and two colours, in which the cloud of near colours is small. */
fn toCloud(light: vec3f) -> vec3f {
  let c = light / (1.0 + max(light.r, max(light.g, light.b)));
  return vec3f(dot(c, vec3f(0.25, 0.5, 0.25)), dot(c, vec3f(0.5, 0.0, -0.5)), dot(c, vec3f(-0.25, 0.5, -0.25)));
}
fn fromCloud(c: vec3f) -> vec3f {
  let light = max(vec3f(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z), vec3f(0.0));
  return light / max(1.0 - max(light.r, max(light.g, light.b)), 0.004);
}
/** A sharp look between the points: five looks of the card for sixteen points. A soft one would blur the picture a little more each time. */
fn sharpAt(uv: vec2f, size: vec2f) -> vec3f {
  let at = uv * size;
  let middle = floor(at - 0.5) + 0.5;
  let f = at - middle;
  let w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  let w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  let w3 = f * f * (-0.5 + 0.5 * f);
  let w12 = w1 + w2;
  let a = (middle - 1.0) / size;
  let b = (middle + w2 / w12) / size;
  let c = (middle + 2.0) / size;
  var sum = vec4f(0.0);
  sum += vec4f(textureSampleLevel(before, softly, vec2f(b.x, a.y), 0.0).rgb, 1.0) * w12.x * w0.y;
  sum += vec4f(textureSampleLevel(before, softly, vec2f(a.x, b.y), 0.0).rgb, 1.0) * w0.x * w12.y;
  sum += vec4f(textureSampleLevel(before, softly, b, 0.0).rgb, 1.0) * w12.x * w12.y;
  sum += vec4f(textureSampleLevel(before, softly, vec2f(c.x, b.y), 0.0).rgb, 1.0) * w3.x * w12.y;
  sum += vec4f(textureSampleLevel(before, softly, vec2f(b.x, c.y), 0.0).rgb, 1.0) * w12.x * w3.y;
  return max(sum.rgb / sum.a, vec3f(0.0));
}
@fragment fn steady(in: Cover) -> @location(0) vec4f {
  let at = vec2i(in.position.xy);
  let size = vec2i(textureDimensions(aired));
  let here = textureLoad(aired, at, 0);
  if (lens.lasts < 0.5) { return here; }
  let own = toCloud(here.rgb);
  var mean = own;
  var square = own * own;
  // An edge moves with what stands in front.
  var ahead = here.a;
  for (var k = 0; k < 9; k++) {
    if (k == 4) { continue; }
    let near = textureLoad(aired, clamp(at + vec2i(k % 3, k / 3) - 1, vec2i(0), size - 1), 0);
    let c = toCloud(near.rgb);
    mean += c;
    square += c * c;
    ahead = min(ahead, near.a);
  }
  mean /= 9.0;
  let spread = sqrt(max(square / 9.0 - mean * mean, vec3f(0.0)));
  let clip = wasAt(in.screen, ahead);
  let uv = uvOf(clip);
  if (clip.w < 0.05 || any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return here; }
  let old = toCloud(sharpAt(uv, vec2f(size)));
  // What the last pictures saw may not lie outside of the colours around: else it is another thing, and would leave a trail.
  let off = (old - mean) / max(spread * 1.15, vec3f(0.0008));
  let far = max(abs(off.x), max(abs(off.y), abs(off.z)));
  let kept = select(old, mean + (old - mean) / far, far > 1.0);
  // On a fast way over the screen the film is drawn out anyway, and the newest picture is the true one.
  let fast = length((uvOf(vec4f(in.screen, 0.0, 1.0)) - uv) * vec2f(size));
  let share = mix(0.09, 0.2, saturate(fast / 60.0));
  return vec4f(fromCloud(mix(kept, own, share)), here.a);
}
`;

/** One size smaller, softly. */
export const SMALLER_WGSL = /* wgsl */ `${FRAME_WGSL}
@group(1) @binding(0) var larger: texture_2d<f32>;
@group(1) @binding(1) var softly: sampler;
@fragment fn smaller(in: Cover) -> @location(0) vec4f {
  let uv = vec2f(in.screen.x * 0.5 + 0.5, 0.5 - in.screen.y * 0.5);
  let step = 1.0 / vec2f(textureDimensions(larger));
  var sum = vec3f(0.0);
  for (var y = -1.0; y <= 1.0; y += 1.0) { for (var x = -1.0; x <= 1.0; x += 1.0) {
    sum += min(textureSampleLevel(larger, softly, uv + vec2f(x, y) * step * 1.5, 0.0).rgb, vec3f(4.0));
  } }
  return vec4f(sum / 9.0, 1.0);
}
`;

/** All sizes of the halo in one small picture. It is soft, so the last pass needs one look at it. */
export const VEIL_WGSL = /* wgsl */ `${FRAME_WGSL}
@group(1) @binding(0) var halo: texture_2d<f32>;
@group(1) @binding(1) var softly: sampler;
fn haloAt(uv: vec2f) -> vec3f {
  var sum = vec3f(0.0);
  for (var level = 0.0; level < 4.0; level += 1.0) {
    let step = 0.5 * exp2(level) / vec2f(textureDimensions(halo));
    for (var k = 0; k < 4; k++) { sum += textureSampleLevel(halo, softly, uv + vec2f(f32(k & 1) * 2.0 - 1.0, f32(k >> 1) * 2.0 - 1.0) * step, level).rgb; }
  }
  return sum / 16.0;
}
@fragment fn veil(in: Cover) -> @location(0) vec4f { return vec4f(haloAt(vec2f(in.screen.x * 0.5 + 0.5, 0.5 - in.screen.y * 0.5)), 1.0); }
`;

/** Light on film: what moves is drawn out, what is not in focus is soft, then halo, exposure, tone curve, grade, sRGB and dither. */
export const OUTPUT_WGSL = /* wgsl */ `${FRAME_WGSL}${LENS_WGSL}
@group(1) @binding(0) var<uniform> lens: Lens;
@group(1) @binding(1) var aired: texture_2d<f32>;
@group(1) @binding(2) var veiled: texture_2d<f32>;
@group(1) @binding(3) var softly: sampler;

${MOVED_WGSL}
/** How far a place moved on the screen while the film was open. */
fn moveOf(screen: vec2f, ahead: f32) -> vec2f {
  let was = wasAt(screen, ahead);
  if (was.w < 0.05) { return vec2f(0.0); }
  let step = (screen - was.xy / was.w) * vec2f(0.5, -0.5) * lens.open;
  return step * min(1.0, 0.035 / max(length(step), 0.0001));
}

/** The radius of the soft disc of a point, as a part of the height of the picture. */
fn softOf(ahead: f32) -> f32 {
  let before = saturate(1.0 - ahead / lens.near);
  let behind = saturate(1.0 - lens.far / ahead);
  return before * 0.006 + behind * behind * 0.0021 + look.dust.w * smoothstep(45.0, 210.0, ahead) * 0.0019;
}

/** How far before or behind the prey something is, as a part of its own distance. */
fn asideOf(ahead: f32) -> f32 { return abs(1.0 - dot(look.prey.xyz, view.forward.xyz) / max(ahead, 0.1)); }

// Khronos PBR Neutral with an earlier shoulder: bright places keep their colour and come late to white.
fn neutral(given: vec3f) -> vec3f {
  // A very strong colour can lie below 0 in one part.
  let light = max(given, vec3f(0.0));
  let start = 0.62 - 0.04;
  let low = min(light.r, min(light.g, light.b));
  let offset = select(0.04, low - 6.25 * low * low, low < 0.08);
  let color = light - offset;
  let peak = max(color.r, max(color.g, color.b));
  if (peak < start) { return color; }
  let room = 1.0 - start;
  let newPeak = 1.0 - room * room / (peak + room - start);
  let pale = 1.0 - 1.0 / (0.05 * (peak - newPeak) + 1.0);
  return mix(color * newPeak / peak, vec3f(newPeak), pale);
}

fn encode(color: vec3f) -> vec3f {
  return select(1.055 * pow(color, vec3f(1.0 / 2.4)) - 0.055, color * 12.92, color <= vec3f(0.0031308));
}

/** A print of a film, another one for each world. Its depth comes from colour and not from black: open shade that is cool, warm light, and more colour where there is little. */
fn graded(color: vec3f) -> vec3f {
  let raised = color + 0.02 * color * (1.0 - color) * (1.0 - color) / (color + 0.035);
  let curved = mix(raised, raised * raised * (3.0 - 2.0 * raised), look.contrast);
  let bright = dot(curved, vec3f(0.2126, 0.7152, 0.0722));
  let most = max(curved.r, max(curved.g, curved.b));
  let has = (most - min(curved.r, min(curved.g, curved.b))) / (most + 0.02);
  let rich = max(mix(vec3f(bright), curved, look.richness + 0.26 * (1.0 - has)), vec3f(0.0));
  let tint = mix(look.shade, look.shine, smoothstep(0.03, 0.42, bright));
  return rich * tint;
}

/** The mean of many pictures is a little soft: the difference to the points around comes back, but no point goes beyond what stands around it. */
fn crispAt(uv: vec2f, here: vec3f, size: vec2f) -> vec3f {
  let a = textureSampleLevel(aired, softly, uv + vec2f(1.0, 0.0) / size, 0.0).rgb;
  let b = textureSampleLevel(aired, softly, uv - vec2f(1.0, 0.0) / size, 0.0).rgb;
  let c = textureSampleLevel(aired, softly, uv + vec2f(0.0, 1.0) / size, 0.0).rgb;
  let d = textureSampleLevel(aired, softly, uv - vec2f(0.0, 1.0) / size, 0.0).rgb;
  let low = min(min(min(a, b), min(c, d)), here);
  let high = max(max(max(a, b), max(c, d)), here);
  return clamp(here + (here - (a + b + c + d) * 0.25) * 0.9, low * 0.92, high * 1.06);
}

const MOST_TAPS = 14.0;
fn onFilm(uv: vec2f, screen: vec2f, grain: f32) -> vec3f {
  let here = textureSampleLevel(aired, softly, uv, 0.0);
  let size = vec2f(textureDimensions(aired));
  // In a rush the edge of the picture flies away from its middle.
  let edge = smoothstep(0.35, 1.3, length(screen));
  let drawn = moveOf(screen, here.a) + screen * vec2f(0.5, -0.5) * edge * look.night.z * 0.11;
  // The eye of the hunter holds only the prey: what stands before or behind it melts away.
  let soft = softOf(here.a) + smoothstep(0.12, 0.75, asideOf(here.a)) * look.night.y * 0.0085;
  // Less than a point: nothing to do.
  if (length(drawn * size) < 1.0 && soft * size.y < 0.6) { return crispAt(uv, here.rgb, size); }
  // Each point that the light runs over is looked at once: a short way needs fewer looks than a long one.
  let taps = clamp(ceil(length(drawn * size) + soft * soft * size.y * size.y * 3.0), 4.0, select(MOST_TAPS, 40.0, look.night.y > 0.0));
  var sum = vec4f(here.rgb, 1.0);
  for (var k = 0.0; k < taps; k += 1.0) {
    let turn = (k + grain) * 2.3999632;
    let disc = vec2f(cos(turn) * size.y / size.x, sin(turn)) * sqrt((k + 0.5) / taps) * soft;
    let at = uv + drawn * ((k + grain) / taps - 0.5) + disc;
    let found = textureSampleLevel(aired, softly, clamp(at, vec2f(0.0), vec2f(1.0)), 0.0);
    // A sharp thing in front does not run into what moves behind it.
    let share = smoothstep(0.72, 0.92, found.a / here.a) + 0.0001;
    sum += vec4f(found.rgb, 1.0) * share;
  }
  return sum.rgb / sum.a;
}

@fragment fn output(in: Cover) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(aired));
  let clip = view.projection * vec4f(look.prey.xyz, 1.0);
  let prey = clip.xy / max(clip.w, 0.1);
  let uv = vec2f(in.screen.x * 0.5 + 0.5, 0.5 - in.screen.y * 0.5);
  let grain = grainAt(in.position.xy);
  // Light that spreads in the glass: a veil, not a glow.
  let veil = textureSampleLevel(veiled, softly, uv, 0.0).rgb;
  let clear = onFilm(uv, in.screen, grain);
  // Depth: what is darker than its surroundings gets a little darker, and what is brighter a little brighter. So forms come out and the whole picture stays as bright.
  let stands = (dot(clear, vec3f(0.2126, 0.7152, 0.0722)) + 0.02) / (dot(veil, vec3f(0.2126, 0.7152, 0.0722)) + 0.02);
  let light = mix(clear * clamp(pow(stands, 0.2), 0.72, 1.18), veil, 0.05) * look.exposure;
  let corner = 1.0 - 0.17 * smoothstep(0.35, 1.45, length(in.screen));
  var film = graded(saturate(neutral(light * corner)));
  // The eye of a hunter: only the prey is sharp, and it stands in warm light. The rest of the wood steps back and loses a little colour, but it never gets dark.
  if (look.night.y > 0.0) {
    let ahead = textureSampleLevel(aired, softly, uv, 0.0).a;
    let away = length((in.screen - prey) * vec2f(size.x / size.y, 1.0));
    let held = smoothstep(0.3, 0.1, asideOf(ahead)) * smoothstep(0.75, 0.15, away);
    let calm = mix(vec3f(dot(film, vec3f(0.2126, 0.7152, 0.0722))), film, 0.8) * vec3f(0.88, 0.92, 0.95);
    film = mix(film, mix(calm, film * vec3f(1.1, 1.08, 1.02), held), look.night.y);
  }
  let color = encode(saturate(film));
  // It hides the steps of 8 bits.
  return vec4f(color + (grain - 0.5) / 255.0, 1.0);
}
`;
