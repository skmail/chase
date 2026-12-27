/** Air and daylight, from the look alone. The sky and every object use the same functions, so that far things melt into the sky without a seam. */
export const AIR_WGSL = /* wgsl */ `
/** The light of the air along a ray, without the disc of the sun. */
fn airAt(ray: vec3f) -> vec3f {
  // Haze thins out with height, and it is warm on the side of the sun.
  let clear = 1.0 - exp(-max(ray.y, 0.0) * 3.6);
  let side = pow(saturate(dot(ray, look.sunDirection) * 0.5 + 0.5), 5.0);
  let air = mix(mix(look.horizon, look.sunHaze, side), look.zenith, clear);
  // Below the horizon the haze sinks into shade.
  return mix(air, look.depth, 1.0 - exp(min(ray.y, 0.0) * 7.0));
}

/** Metres that one shadow picture is wide, and metres along the light in it. */
const SHADOW_WIDE = array(20.28, 71.76, 296.4);
const SHADOW_DEEP = array(180.28, 231.76, 456.4);
/** How much deeper level land gets from the lower to the upper edge of a shadow picture. */
fn levelSlope(cascade: u32) -> f32 {
  return -length(look.sunDirection.xz) / max(look.sunDirection.y, 0.02) * SHADOW_WIDE[cascade] / SHADOW_DEEP[cascade];
}
/** Metres that the edge of a shadow gets wider for each metre between a thing and its shadow: a sun behind thin air. */
const SOFT = 0.055;
/** Looks for the things that stand in the light, and looks at the edge of their shadow: a wide edge needs many, a sharp one few. */
struct Looks { search: f32, least: f32, most: f32, turn: f32 }
const EXACT = Looks(8.0, 5.0, 14.0, 0.0);

/** One shadow picture: sharp where a thing touches the ground, and softer the farther away it is. */
fn shadowIn(cascade: u32, spot: vec3f, looks: Looks) -> f32 {
  let uv = vec2f(spot.x * 0.5 + 0.5, 0.5 - spot.y * 0.5);
  if (cascade < 2u) {
    // Nothing around stands in the light, or everything does.
    let bounds = textureLoad(shadowBounds, vec2u(clamp(uv, vec2f(0.0), vec2f(0.9999)) * vec2f(textureDimensions(shadowBounds))), cascade, 0).xy;
    let over = spot.z - uv.y * levelSlope(cascade);
    // The search below does not count what is nearer than this either.
    if (over <= bounds.x + 0.0004) { return textureSampleCompareLevel(shadowMaps, shadowed, uv, cascade, spot.z); }
    if (over > bounds.y) { return 0.0; }
  }
  let point = 1.0 / 2048.0;
  let most = min(1.3 / SHADOW_WIDE[cascade], 26.0 * point);
  // First how far away the things are that stand in the light.
  var gap = 0.0;
  var found = 0.0;
  for (var k = 0.0; k < looks.search; k += 1.0) {
    let turn = k * 2.3999632 + looks.turn;
    let at = uv + vec2f(cos(turn), sin(turn)) * sqrt((k + 0.5) / looks.search) * most;
    let away = spot.z - textureLoad(shadowMaps, vec2u(clamp(at, vec2f(0.0), vec2f(0.9999)) * 2048.0), cascade, 0);
    if (away > 0.0004) { gap += away; found += 1.0; }
  }
  if (found == 0.0) { return textureSampleCompareLevel(shadowMaps, shadowed, uv, cascade, spot.z); }
  let wide = clamp(gap / found * SHADOW_DEEP[cascade] * SOFT / SHADOW_WIDE[cascade], 1.4 * point, most);
  let rim = clamp(ceil(wide / point * 1.6 + 2.0), looks.least, looks.most);
  var sum = 0.0;
  for (var k = 0.0; k < rim; k += 1.0) {
    let turn = k * 2.3999632 + looks.turn;
    sum += textureSampleCompareLevel(shadowMaps, shadowed, uv + vec2f(cos(turn), sin(turn)) * sqrt((k + 0.5) / rim) * wide, cascade, spot.z);
  }
  return sum / rim;
}

/** The sun on a leaf: its own form and the wind hide small steps, so four looks are as soft as nine. Beyond the first two pictures the wide one is enough. */
fn sunOnLeaf(place: vec3f, normal: vec3f) -> f32 {
  for (var c = 0u; c < 3u; c++) {
    let spot = (view.sun[c] * vec4f(place + normal * array(0.012, 0.045, 0.18)[c], 1.0)).xyz;
    if (max(abs(spot.x), abs(spot.y)) > 0.95 || spot.z > 1.0 || spot.z < 0.0) { continue; }
    let uv = vec2f(spot.x * 0.5 + 0.5, 0.5 - spot.y * 0.5);
    var sum = 0.0;
    for (var k = 0; k < 4; k++) {
      let off = vec2f(f32(k & 1), f32(k >> 1u)) * 2.0 - 1.0;
      sum += textureSampleCompareLevel(shadowMaps, shadowed, uv + off * 0.9 / 2048.0, c, spot.z);
    }
    return sum * 0.25;
  }
  return 1.0;
}

/** How much of the sun reaches a place, 0 to 1. place: metres relative to the camera. */
fn sunAt(place: vec3f, normal: vec3f) -> f32 { return sunBy(place, normal, EXACT); }
fn sunBy(place: vec3f, normal: vec3f, looks: Looks) -> f32 {
  var before = 0.0;
  var left = 1.0;
  for (var c = 0u; c < 3u; c++) {
    // A little out of the surface, by the size of a point of this picture: a surface at a flat angle would shade itself.
    let size = array(0.012, 0.045, 0.18)[c];
    let spot = (view.sun[c] * vec4f(place + normal * size, 1.0)).xyz;
    let edge = max(abs(spot.x), abs(spot.y));
    if (edge > 0.98 || spot.z > 1.0 || spot.z < 0.0) { continue; }
    // Near its edge one picture goes over into the next one, without a line.
    let share = left * smoothstep(0.98, 0.86, edge);
    before += share * shadowIn(c, spot, looks);
    left -= share;
    if (left < 0.01) { break; }
  }
  return before + left;
}

/** Light of the half of the sky that a matte surface sees, and of the ground for the rest. open: 1 where nothing hides the sky. */
fn skylight(normal: vec3f, open: f32) -> vec3f {
  let sky = airAt(normalize(normal + vec3f(0.0, 1.001, 0.0))) * look.roof;
  // Hills, walls and grass around a place stand in its sky, so level ground gets some of their light too.
  // Light goes from surface to surface many times, so no shade in daylight is black.
  let many = 1.0 + 0.32 * (1.0 - look.night.x);
  return mix(look.bounce, sky + look.bounce * 0.45, normal.y * 0.5 + 0.5) * mix(open, 1.0, 0.2) * many;
}

/** All light that a matte surface gets. */
fn daylight(normal: vec3f, place: vec3f, open: f32) -> vec3f { return daylightBy(normal, place, open, EXACT); }
fn daylightBy(normal: vec3f, place: vec3f, open: f32, looks: Looks) -> vec3f {
  let facing = max(dot(normal, look.sunDirection), 0.0);
  var sun = 0.0;
  if (facing > 0.0) { sun = facing * sunBy(place, normal, looks); }
  return sun * look.sunLight + skylight(normal, open);
}

/** Wind on still water comes in wide patches that wander: 0.25 where it lies calm, 1 where it is rough. The patches repeat within WRAP metres. */
fn gustAt(at: vec2f) -> f32 {
  let drift = view.eye.w * 0.35;
  return mix(0.25, 1.0, smoothstep(0.36, 0.62, lump(vec3f((at.x + drift) / 32.0, (at.y - drift * 0.6) / 16.0, view.eye.w * 0.02))));
}
/**
 * How much rough water mirrors, for the cosine of the look at its plane. From a flat angle only the sides of the waves that face us are seen, so it never
 * becomes a clean mirror. Those sides also throw the look higher up: see WAVES_LIFT.
 */
fn waterShine(facing: f32, gust: f32) -> f32 { return 0.03 + 0.97 * pow(1.0 - saturate(facing + 0.11 * gust), 5.0); }
const WAVES_LIFT = 0.32;

/** The sun in a surface: a small bright spot on a smooth one, a wide faint one on a rough one. */
fn highlight(normal: vec3f, eye: vec3f, rough: f32, sun: f32) -> vec3f {
  let facing = dot(normal, look.sunDirection);
  if (sun <= 0.0 || facing <= 0.0) { return vec3f(0.0); }
  let half_ = normalize(look.sunDirection + eye);
  let seen = clamp(dot(normal, eye), 0.05, 1.0);
  let a = max(rough * rough, 0.03);
  let peak = dot(normal, half_);
  let d = peak * peak * (a * a - 1.0) + 1.0;
  let k = (rough + 1.0) * (rough + 1.0) / 8.0;
  let hides = 0.25 / ((facing * (1.0 - k) + k) * (seen * (1.0 - k) + k));
  let bent = 0.04 + 0.96 * (1.0 - rough) * (1.0 - rough) * pow(1.0 - saturate(dot(eye, half_)), 5.0);
  // The look gives the sun as a white matte surface throws it back, so pi stands in both and falls out.
  return min(facing * a * a / (d * d) * hides * bent, 2.5) * sun * look.sunLight;
}

/**
 * What a smooth surface throws back, on top of its own colour: the sun as a highlight, and the sky of this world as its surroundings. rough: 0 is a
 * mirror, 1 is dry earth. sun: the part of the sun that reaches the place, without the angle. All of it is the light of cloth, leaf, stone and water, never metal.
 */
fn glossy(normal: vec3f, place: vec3f, open: f32, rough: f32, sun: f32) -> vec3f {
  let eye = -normalize(place);
  let seen = clamp(dot(normal, eye), 0.05, 1.0);
  // The sky around: a rough surface sees all of it at once, a smooth one only the part in its mirror.
  let back = reflect(-eye, normal);
  let mirror = mix(look.bounce, airAt(normalize(vec3f(back.x, max(back.y, 0.0) + 0.02, back.z))) * look.roof, smoothstep(-0.25, 0.12, back.y));
  let around = mix(mirror, skylight(normal, 1.0), rough * rough);
  let c = rough * vec4f(-1.0, -0.0275, -0.572, 0.022) + vec4f(1.0, 0.0425, 1.04, -0.04);
  let edge = min(c.x * c.x, exp2(-9.28 * seen)) * c.x + c.y;
  // At a flat angle only a smooth surface becomes a mirror: a rough one hides its own far sides.
  let smooth_ = 1.0 - rough;
  let share = (0.04 * (-1.04 * edge + c.z) + 1.04 * edge + c.w) * mix(0.3, 1.0, saturate(smooth_ * 2.0));
  let hidden = saturate(pow(seen + open, exp2(-16.0 * rough - 1.0)) - 1.0 + open);
  return around * max(share, 0.0) * hidden + highlight(normal, eye, rough, sun);
}

/** All light that comes back from a surface: its own colour in the light of sun and sky, and its gloss. */
fn surfaced(color: vec3f, place: vec3f, normal: vec3f, open: f32, rough: f32) -> vec3f {
  let facing = max(dot(normal, look.sunDirection), 0.0);
  var sun = 0.0;
  if (facing > 0.0) { sun = sunAt(place, normal); }
  return color * (sun * facing * look.sunLight + skylight(normal, open)) + glossy(normal, place, open, rough, sun);
}

/** The part of the light that comes through the air from a place: the haze is even, and the mist lies on the ground. */
fn clearTo(place: vec3f) -> f32 {
  let far = length(place);
  // The mean of the mist between two heights over the ground.
  let a = max(-look.floor, 0.0) / look.mistHigh;
  let b = max(place.y - look.floor, 0.0) / look.mistHigh;
  let step = b - a;
  let mean = select(exp(-(a + b) * 0.5), (exp(-a) - exp(-b)) / step, abs(step) > 0.01);
  return exp(-far / look.haze * (1.0 + look.mist * mean));
}

/** Light of a place behind so much air. place: metres relative to the camera. */
fn hazed(light: vec3f, place: vec3f) -> vec3f {
  let ray = place / max(length(place), 0.001);
  return mix(airAt(vec3f(ray.x, max(ray.y, 0.0), ray.z)), light, clearTo(place));
}
`;
