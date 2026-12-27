import { AIR_WGSL } from '../../engine/render/air.wgsl.ts';
import { FRAME_WGSL } from '../../engine/render/frame.wgsl.ts';
import { worldWgsl } from '../land/world.wgsl.ts';

/** Numbers of one step on the card, and the pieces that it throws up: first the rings on water, then soft dust, then solid bits. */
export const BURST_FLOATS = 8;
export const PIECES = 96;
/** What drifts in the air around the camera. */
export const MOTES = 2600;

export const FLECKS_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}${worldWgsl(1)}
/** place: of the foot, relative to the camera, and the seconds since it came down. way: where it runs, its strength, and a number of its own. */
struct Burst { place: vec4f, way: vec4f }
@group(2) @binding(0) var<storage, read> bursts: array<Burst>;

struct Fleck {
  @builtin(position) clip: vec4f,
  @location(0) across: vec2f,
  @location(1) light: vec4f,
  // Less than 0 is a torn cloud of dust and says which one, 0 is soft like spray, 1 is solid, 2 a ring on water, 3 glows.
  @location(2) @interpolate(flat) form: f32,
}

fn dice(a: f32, b: f32) -> vec4f {
  var q = fract(vec4f(a * 0.1031, b * 0.1030, a * 0.0973 + b * 0.071, b * 0.1099 + a * 0.013));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
const CORNERS = array(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
fn nothing() -> Fleck { return Fleck(vec4f(0.0, 0.0, -1.0, 1.0), vec2f(0.0), vec4f(0.0), 0.0); }

/** A small sheet that looks at the camera. It is never thinner than a point: it gets paler instead, so it cannot shimmer. */
fn sheet(place: vec3f, corner: vec2f, size: f32, light: vec4f, form: f32) -> Fleck {
  let ahead = dot(place, view.forward.xyz);
  if (ahead < 0.35) { return nothing(); }
  // The height of a point of a picture that is about 1440 high.
  let least = ahead * length(view.up.xyz) / 900.0;
  let wide = max(size, least);
  let right = normalize(view.right.xyz);
  let up = normalize(view.up.xyz);
  let at = place + (right * corner.x + up * corner.y) * wide;
  var out: Fleck;
  out.clip = view.projection * vec4f(at, 1.0);
  out.across = corner;
  out.light = vec4f(hazed(light.rgb, place), light.a * (size / wide) * (size / wide) * smoothstep(0.5, 3.2, ahead));
  out.form = form;
  return out;
}

/** What a foot throws up. */
@vertex fn thrown(@builtin(vertex_index) corner_: u32, @builtin(instance_index) index: u32) -> Fleck {
  let burst = bursts[index / ${PIECES}u];
  let number = f32(index % ${PIECES}u);
  let corner = CORNERS[corner_];
  let age = burst.place.w;
  let strength = burst.way.z;
  let spot = landAt(burst.place.xz);
  let water = spot.water;
  let isWet = spot.height < water;
  let luck = dice(burst.way.w * 97.0 + number, number * 1.7 + 3.0);
  let more = dice(number * 2.3 + 11.0, burst.way.w * 61.0 + number);
  let turn = luck.x * 6.2831853;
  let ahead = vec3f(burst.way.x, 0.0, burst.way.y);
  let open = 0.75;
  let sky = skylight(vec3f(0.0, 1.0, 0.0), open);
  // Looks over the whole size of a cloud: at one point the edge of a shadow would switch all of its light at once.
  var lit = 0.0;
  for (var k = 0u; k < 6u; k++) { lit += sunOnLeaf(burst.place.xyz + array(vec3f(0.0, 0.3, 0.0), vec3f(0.9, 0.5, 0.2), vec3f(-0.8, 0.7, 0.5), vec3f(0.3, 0.9, -0.9), vec3f(-0.4, 0.4, -1.3), vec3f(0.1, 1.2, 1.1))[k], vec3f(0.0, 1.0, 0.0)) / 6.0; }
  let sun = look.sunLight * lit;

  if (number < 2.0) {
    if (!isWet || age > 1.4) { return nothing(); }
    let wide = 0.12 + (age + number * 0.16) * 1.05;
    let at = vec3f(burst.place.x, water + 0.012, burst.place.z) + vec3f(corner.x, 0.0, corner.y) * wide;
    var ring: Fleck;
    ring.clip = view.projection * vec4f(at, 1.0);
    ring.across = corner;
    ring.light = vec4f(hazed(sky * 0.9 + sun * 0.12, at), 0.2 * smoothstep(1.4, 0.1, age) * strength);
    ring.form = 2.0;
    return ring;
  }
  // Dust hangs in dry worlds, a little of it in the wood, and none over the marsh.
  let dusty = spot.shares.x * 0.22 + spot.shares.y * 0.75 + spot.shares.z * 1.0 + spot.twilight * 0.12;
  if (number < 20.0) {
    let long = 0.7 + luck.z * 0.75;
    if (isWet) {
      // Fine spray: it stands in the air for a moment where the foot went in.
      if (age > 0.75) { return nothing(); }
      let u = age / 0.75;
      let climb = vec3f(cos(turn) * 0.9, 1.3 + 2.2 * luck.w, sin(turn) * 0.9) + ahead * (1.2 + more.x * 2.2);
      let mist = vec3f(burst.place.x, water, burst.place.z) + climb * (1.0 - exp(-age * 3.2)) / 3.2 * strength - vec3f(0.0, 2.2 * age * age, 0.0);
      return sheet(mist, corner, mix(0.05, 0.3 + 0.2 * more.y, sqrt(u)) * strength, vec4f(sky * 1.05 + sun * 0.3, 0.3 * smoothstep(0.0, 0.06, u) * (1.0 - u) * (1.0 - u)), 0.0);
    }
    if (age > long) { return nothing(); }
    let t = age / long;
    // The air stops it soon: it swells and stays behind.
    let drift = (1.0 - exp(-age * 4.5)) / 4.5;
    let speed = vec3f(cos(turn), 0.75 + luck.w * 1.1, sin(turn)) * (0.5 + luck.y * 1.1) - ahead * (0.7 + more.x * 1.4);
    let at = burst.place.xyz + vec3f(0.0, 0.05, 0.0) + speed * drift * strength * 2.1 + vec3f(0.3, 0.1, 0.0) * look.wind * age;
    let earth = spot.shares.x * vec3f(0.16, 0.12, 0.08) + spot.shares.y * vec3f(0.5, 0.41, 0.3) + spot.shares.z * vec3f(0.4, 0.25, 0.17) + spot.twilight * vec3f(0.1, 0.1, 0.12);
    // In the shade it is only a little brighter than the ground, and it shines when it flies up into the sun.
    let light = earth * (sky * vec3f(1.08, 1.02, 0.92) + sun * 0.7);
    let size = mix(0.08, 0.5 + dusty * 0.35 + more.y * 0.3, sqrt(t)) * (0.6 + 0.5 * strength);
    return sheet(at, corner, size, vec4f(light, min(dusty * 0.62 * strength, 0.8) * smoothstep(0.0, 0.06, t) * (1.0 - t) * (1.0 - t) * smoothstep(1.2, 4.0, length(at))), -1.0 - luck.w * 40.0 - age * 0.7);
  }

  let away = vec3f(cos(turn), 0.0, sin(turn));
  var speed: vec3f;
  var color: vec3f;
  var size: f32;
  var drag = 0.35;
  var form = 1.0;
  if (isWet) {
    // A crown of drops, higher ahead of the foot.
    speed = away * (0.6 + 1.5 * luck.y) + vec3f(0.0, 1.8 + 3.6 * luck.z * luck.w, 0.0) + ahead * (0.8 + more.x * 3.4);
    color = sky * 1.0 + sun * 0.32;
    size = 0.006 + 0.02 * more.y * more.y * more.y;
  } else {
    // Clods and stones, dead leaves in the wood, chaff in the grass.
    let isLight = more.z < spot.shares.x * 0.45 + spot.shares.y * 0.6;
    speed = away * (0.35 + 0.9 * luck.y) + vec3f(0.0, 0.8 + 2.3 * luck.z * luck.z, 0.0) - ahead * (0.9 + more.x * 2.4);
    size = 0.006 + 0.016 * more.y * more.y;
    color = (spot.shares.x * vec3f(0.07, 0.05, 0.03) + spot.shares.y * vec3f(0.3, 0.2, 0.1) + spot.shares.z * vec3f(0.36, 0.16, 0.09) + spot.shares.w * vec3f(0.05, 0.045, 0.035) + spot.twilight * vec3f(0.04, 0.05, 0.07));
    if (isLight) {
      drag = 3.4;
      size *= 1.6;
      color = mix(vec3f(0.3, 0.17, 0.05), vec3f(0.66, 0.54, 0.36), spot.shares.y);
      speed *= 1.35;
    }
    color *= sky + sun * 0.5;
    if (spot.twilight > 0.5 && more.w < 0.3) { color = vec3f(0.35, 0.85, 1.1) * 1.3; size = 0.012; drag = 2.2; form = 3.0; }
  }
  speed *= 0.65 + 0.45 * strength;
  let gone = (1.0 - exp(-age * drag)) / drag;
  // With drag, a falling thing comes to an even speed.
  let fall = 9.81 / drag * (age - gone);
  let from_ = select(burst.place.xyz, vec3f(burst.place.x, water, burst.place.z), isWet);
  let at = from_ + vec3f(0.0, 0.03, 0.0) + speed * gone - vec3f(0.0, fall, 0.0);
  let floor_ = select(spot.height, water, isWet);
  if (at.y < floor_ - 0.02 || age > 1.5 || number / ${PIECES}.0 > 0.45 + strength * 0.55) { return nothing(); }
  return sheet(at, corner, size, vec4f(color, 0.95 * smoothstep(1.5, 1.1, age)), form);
}

/** Metres of the box around the camera in which the air has its motes. It must divide 1024, see WRAP. */
const BOX = 32.0;
/** Pollen and dust that shine where the sun comes through, midges over the marsh, and fireflies in the twilight. */
@vertex fn drifting(@builtin(vertex_index) corner_: u32, @builtin(instance_index) index: u32) -> Fleck {
  let number = f32(index);
  let luck = dice(number, number * 0.37 + 5.0);
  let more = dice(number * 1.9 + 3.0, number * 0.71);
  let time = view.eye.w;
  // Whole turns in 1024 seconds, so that nothing jumps when the clock starts again.
  let turn = 6.2831853 / 1024.0 * time;
  let sway = vec3f(sin(turn * floor(30.0 + luck.x * 60.0) + luck.y * 6.28), 0.5 * sin(turn * floor(40.0 + luck.z * 70.0) + luck.w * 6.28), cos(turn * floor(30.0 + luck.w * 60.0) + luck.x * 6.28)) * 0.45;
  let home = luck.xyz * vec3f(BOX, 7.0, BOX) + sway + vec3f(time * 0.25, 0.0, 0.0);
  let off = home.xz - view.eye.xz;
  let flat = off - floor(off / BOX + 0.5) * BOX;
  let spot = landAt(flat);
  let at = vec3f(flat.x, spot.height + 0.15 + luck.y * luck.y * 6.5 + sway.y, flat.y);
  let edge = smoothstep(BOX * 0.5, BOX * 0.36, length(flat));
  let corner = CORNERS[corner_];
  if (spot.twilight > more.x) {
    if (more.y > 0.2) { return nothing(); }
    // It lights up slowly and goes out slowly.
    let pulse = pow(0.5 + 0.5 * sin(turn * floor(60.0 + more.z * 60.0) + more.w * 6.28), 3.0);
    return sheet(at, corner, 0.045, vec4f(mix(vec3f(0.5, 0.95, 0.35), vec3f(0.95, 0.75, 0.3), more.w) * 2.2 * pulse, edge * pulse), 3.0);
  }
  let many = spot.shares.x * 0.95 + spot.shares.y * 0.8 + spot.shares.z * 0.45 + spot.shares.w * 0.5 + 0.2 * spot.twilight;
  if (more.y > many) { return nothing(); }
  let lit = sunAt(at, look.sunDirection);
  let towards = pow(saturate(dot(normalize(at), look.sunDirection) * 0.5 + 0.5), 3.0);
  let color = mix(vec3f(0.95, 0.9, 0.7), vec3f(1.0, 0.75, 0.5), spot.shares.z);
  return sheet(at, corner, 0.006 + 0.007 * more.z, vec4f(color * (skylight(vec3f(0.0, 1.0, 0.0), 0.4) + look.sunLight * lit * (0.12 + 0.75 * towards)), edge * (0.25 + 0.6 * lit)), 1.0);
}

@fragment fn fleck(in: Fleck) -> @location(0) vec4f {
  let far = length(in.across);
  var share = smoothstep(1.0, 0.0, far);
  if (in.form < 0.0) {
    // A cloud is torn by the air: thick lumps, holes, and never a round edge.
    let torn = lump(vec3f(in.across * 1.5 + 7.0, in.form)) * 0.65 + lump(vec3f(in.across * 3.4 - 5.0, in.form * 1.7)) * 0.35;
    share = smoothstep(0.02, 0.6, share * 0.95 - (1.0 - torn) * 0.55 + 0.12) * smoothstep(1.0, 0.7, far);
  }
  if (in.form == 1.0) { share = smoothstep(1.0, 0.55, far); }
  if (in.form == 2.0) { share = smoothstep(0.7, 0.86, far) * smoothstep(1.0, 0.9, far); }
  if (in.form == 3.0) { share = smoothstep(0.32, 0.2, far) + 0.16 * share * share; }
  return vec4f(in.light.rgb, saturate(in.light.a * share));
}
`;
