import { AIR_WGSL } from '../../engine/render/air.wgsl.ts';
import { FRAME_WGSL } from '../../engine/render/frame.wgsl.ts';
import { MAP_ROWS, worldWgsl } from './world.wgsl.ts';

/** The order of the pictures of the ground, see `GROUND_KINDS`. */
export const GROUND_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}${worldWgsl(1)}
struct Ground { @builtin(position) clip: vec4f, @location(0) place: vec3f, @location(1) normal: vec3f }

fn fieldAt(corner: vec2u, slot: u32) -> Ground {
  let piece = world.slots[slot];
  let row = rowAt(i32(piece.y) + i32(corner.y));
  let found = textureLoad(landMap, vec2i(i32(corner.x), row), 0);
  let x = textureLoad(wayMap, vec2i(0, row), 0).x + besideOf(f32(corner.x)) - world.eye.y;
  var out: Ground;
  out.place = vec3f(x, found.x - world.eye.z, -(piece.x + f32(corner.y)));
  out.clip = view.projection * vec4f(out.place, 1.0);
  out.normal = vec3f(-found.y, 1.0, -found.z);
  return out;
}

@vertex fn field(@location(0) corner: vec2u, @builtin(instance_index) slot: u32) -> Ground { return fieldAt(corner, slot); }

/** The same grid, flat: at the height of the water. */
@vertex fn pool(@location(0) corner: vec2u, @builtin(instance_index) slot: u32) -> Ground {
  var out = fieldAt(corner, slot);
  let row = rowAt(i32(world.slots[slot].y) + i32(corner.y));
  out.place.y = textureLoad(landMap, vec2i(i32(corner.x), row), 0).w - world.eye.z;
  out.clip = view.projection * vec4f(out.place, 1.0);
  out.normal = vec3f(0.0, 1.0, 0.0);
  return out;
}

fn wave(at: vec2f, along: vec2f, long: f32, speed: f32) -> vec2f {
  return along * cos(dot(at, along) * 6.2831853 / long + world.eye.w * speed);
}

/** The pattern of running water: it is drawn along with the water for a moment, and two of these moments take turns, so that it never tears. */
fn drawn(place: vec2f, flow: vec2f, cell: f32) -> vec3f {
  let t = world.eye.w / 1.6;
  var sum = vec3f(0.0);
  for (var k = 0; k < 2; k++) {
    let phase = fract(t + f32(k) * 0.5);
    // Forward is -z.
    let at = place - vec2f(flow.x, -flow.y) * (phase - 0.5) * 1.6 + vec2f(f32(k) * 7.3, 0.0);
    let here = patches(at, cell);
    let step = cell * 0.22;
    let bent = vec2f(patches(at + vec2f(step, 0.0), cell) - here, patches(at + vec2f(0.0, step), cell) - here);
    sum += vec3f(here, bent) * (1.0 - abs(phase * 2.0 - 1.0));
  }
  return sum;
}

/** The foam around stones: from the fourth byte of the map of light. */
fn foamAt(place: vec3f, beside: f32) -> f32 {
  let uv = vec2f((beside * 2.0 + 64.0) / 128.0, (world.eye.x - place.z) / ${MAP_ROWS}.0);
  let found = textureSampleLevel(glowMap, evenly, uv, 0.0).a;
  return found * found * smoothstep(32.0, 26.0, abs(beside));
}

/** The path of the moon on the water: each small wave shows a piece of it, wide and torn near to us, and one calm band far away. */
fn moonPath(place: vec3f, mirrored: vec3f, far: f32) -> vec3f {
  if (look.night.x < 0.01) { return vec3f(0.0); }
  let to = look.sunDirection;
  let side = dot(normalize(mirrored.xz), normalize(vec2f(-to.z, to.x)));
  let ahead = dot(mirrored.xz, to.xz);
  if (ahead < 0.0) { return vec3f(0.0); }
  let band = exp(-side * side / 0.0065) * exp(-pow((mirrored.y - to.y) / 0.42, 2.0));
  let slow = vec2f(world.eye.w * 0.35, world.eye.w * 0.22);
  // The pieces lie flat: long across the view and short along it.
  let torn = patches(vec2f(place.x * 0.5, place.z * 1.6) + slow, 0.75) * 0.6 + patches(vec2f(place.x * 0.7, place.z * 2.2) - slow * 1.4, 0.375) * 0.4;
  let pieces = mix(smoothstep(0.5, 0.68, torn), 0.36, smoothstep(14.0, 70.0, far));
  return look.sun * band * pieces * 1.5 * look.night.x;
}

/** The sun on the small sides of the waves: loose sparks near by, and a soft warm sheen far away. They scatter, and never stand in lines. */
fn sunPath(at: vec2f, ray: vec3f, normal: vec3f, far: f32) -> f32 {
  let half_ = normalize(look.sunDirection - ray);
  let sheen = pow(saturate(dot(half_, normalize(normal + vec3f(0.0, 0.35, 0.0)))), 60.0);
  let drift = view.eye.w * vec2f(0.5, -0.3);
  // Two sizes of waves must both be right for a spark, so it is small, and seldom.
  let sparks = smoothstep(0.52, 0.72, patches(at * vec2f(3.0, 5.0) + drift, 0.375)) * smoothstep(0.55, 0.8, patches(at * vec2f(7.0, 11.0) - drift * 2.0, 0.375));
  return sheen * mix(0.12 + sparks * 1.5, 0.3, smoothstep(9.0, 34.0, far));
}

/** Water: it shows the sky, the bed through its shallow edge, and its own dark depth. A river runs, and breaks white at stones and over its fords. */
@fragment fn water(in: Ground) -> @location(0) vec4f {
  let spot = landAt(in.place.xz);
  let deep = in.place.y - spot.height;
  if (deep <= 0.0) { discard; }
  let marsh = spot.shares.w;
  let speed = length(spot.flow);
  let runs = saturate(speed);
  let far = length(in.place);
  let at = vec2f(in.place.x + view.eye.x, in.place.z + view.eye.z);
  let calm = exp(-far / 30.0);
  let bend = wave(at, vec2f(0.8, 0.6), 1.28, 1.9) + wave(at, vec2f(-0.6, 0.8), 0.64, 2.7) * 0.6 + wave(at, vec2f(0.28, -0.96), 0.32, 3.9) * 0.35;
  let gust = gustAt(at) * (1.0 - runs);
  let wide = wave(at, vec2f(0.6, -0.8), 5.12, 1.1) + wave(at, vec2f(0.28, 0.96), 2.56, 1.6) * 0.7;
  var tilt = bend * 0.022 * calm + wide * 0.016 * gust * exp(-far / 90.0);
  var broken = 0.0;
  if (runs > 0.0) {
    let large = drawn(in.place.xz, spot.flow, 1.5);
    let small = drawn(in.place.xz, spot.flow * 1.15, 0.375);
    let fine = drawn(in.place.xz, spot.flow * 0.9, 0.1875);
    tilt = (large.yz * 0.55 + small.yz * 0.4 * exp(-far / 22.0)) * runs;
    // Foam comes in scattered flakes: many near a stone, a few where the water is shallow and quick.
    let shallow = smoothstep(0.32, 0.08, deep) * smoothstep(0.01, 0.06, deep) * 0.2;
    let many = foamAt(in.place, spot.beside) * 0.75 + shallow;
    let flakes = small.x * 0.5 + fine.x * 0.28 + large.x * 0.22;
    let soft = 0.07 + 0.1 * smoothstep(8.0, 40.0, far);
    broken = smoothstep(1.0 - soft, 1.0 + soft, flakes + many) * runs;
  }
  let normal = normalize(vec3f(tilt.x, 1.0, tilt.y));
  let ray = in.place / far;
  let mirrored = reflect(ray, normal);
  let sky = airAt(normalize(vec3f(mirrored.x, abs(mirrored.y) + 0.02 + WAVES_LIFT * gust, mirrored.z)));
  let shine = waterShine(dot(-ray, normal), gust);
  let open = openAt(in.place, spot.beside, vec3f(0.0, 1.0, 0.0));
  let lit = look.sunLight * sunAt(in.place, normal);
  let around = skylight(vec3f(0.0, 1.0, 0.0), open);
  // Three tones: the bed at the edge, green in the shallows, and blue-green in the deep.
  let clear = mix(vec3f(0.055, 0.125, 0.095), vec3f(0.012, 0.058, 0.07), smoothstep(0.1, 1.1, deep));
  let murk = mix(clear, vec3f(0.06, 0.09, 0.084) * 0.33, marsh) * (lit * 0.3 + around) * 3.0;
  var light = mix(murk, sky * mix(0.45, 1.0, open), shine);
  light += moonPath(in.place, mirrored, far) * open + sunPath(at, ray, normal, far) * gust * lit * open;
  let white = vec3f(0.4, 0.43, 0.43) * (lit * 0.3 + around);
  light = mix(light, white, broken * 0.8);
  // At its edge the water is thin: the bed shows through it.
  let murky = mix(4.2, 14.0, marsh);
  let cover = saturate(max(shine + 1.0 - exp(-deep * murky), broken * 0.85)) * smoothstep(0.0, 0.035, deep);
  return vec4f(hazed(light, in.place), cover);
}

/** Metres at which the relief of the ground is too fine to be seen. */
const SLOPES_END = 170.0;
struct Soil { color: vec3f, high: f32, slope: vec2f, open: f32 }

/** How the place in the pictures changes from one point of the screen to the next. It is known before any branch, so each kind is read only where it lies. */
struct Footing { uv: vec2f, x: vec2f, y: vec2f, /** Pictures of the slopes are read only near enough to be seen. */ isNear: bool }

/** The lowest and the highest points of each picture, but for one of a thousand: measured by scratch/heights.mjs. They say where one of two pictures cannot win, so it is not read there. */
const LOWEST = array<f32, 8>(0.12, 0.14, 0.39, 0.22, 0.15, 0.17, 0.16, 0.13);
const HIGHEST = array<f32, 8>(0.95, 0.76, 0.56, 0.68, 0.76, 0.67, 0.61, 0.86);

/** One look at a kind of ground. */
fn lookAt(kind: i32, at: Footing) -> Soil {
  let seen = textureSampleGrad(groundColors, evenly, at.uv, kind, at.x, at.y);
  var out = Soil(seen.rgb, seen.a, vec2f(0.0), 1.0);
  if (at.isNear) {
    let slope = textureSampleGrad(groundSlopes, evenly, at.uv, kind, at.x, at.y);
    out.slope = slope.xy * 2.0 - 1.0;
    out.open = slope.z;
  }
  return out;
}
/** The same picture turned and larger. */
fn turnedAt(kind: i32, at: Footing) -> Soil {
  let turn = mat2x2f(0.3, 0.225, -0.225, 0.3);
  var out = lookAt(kind, Footing(turn * at.uv, turn * at.x, turn * at.y, at.isNear));
  out.slope = vec2f(out.slope.x * 0.8 + out.slope.y * 0.6, out.slope.y * 0.8 - out.slope.x * 0.6);
  return out;
}
fn between(a: Soil, b: Soil, t: f32) -> Soil { return Soil(mix(a.color, b.color, t), mix(a.high, b.high, t), mix(a.slope, b.slope, t), mix(a.open, b.open, t)); }

/** One kind of ground, from two sizes of the same picture that never repeat together. */
fn soilAt(kind: i32, at: Footing, wide: f32) -> Soil {
  let most = (HIGHEST[kind] - LOWEST[kind]) * 0.35;
  if (wide < 0.35 - most) { return lookAt(kind, at); }
  if (wide > 0.65 + most) { return turnedAt(kind, at); }
  let a = lookAt(kind, at);
  let b = turnedAt(kind, at);
  return between(a, b, smoothstep(0.35, 0.65, wide + (b.high - a.high) * 0.35));
}

/** The higher of two kinds wins at each point, so moss lies between stones and does not fade over them. */
fn over(a: Soil, b: Soil, share: f32) -> Soil { return between(a, b, smoothstep(-0.12, 0.12, (b.high - a.high) * 0.6 + (share - 0.5) * 1.5)); }
/** The share up to which over() gives only the first kind, and the one from which it gives only the second. */
fn onlyFirst(a: i32, b: i32) -> f32 { return 0.42 - 0.4 * (HIGHEST[b] - LOWEST[a]); }
fn onlySecond(a: i32, b: i32) -> f32 { return 0.58 + 0.4 * (HIGHEST[a] - LOWEST[b]); }

/** A kind of ground in a place: its picture, which of the two sizes, and its tone there. */
struct Kind { number: i32, wide: f32, tone: vec3f }
fn kindAt(kind: Kind, at: Footing) -> Soil {
  var out = soilAt(kind.number, at, kind.wide);
  out.color *= kind.tone;
  return out;
}
fn kindOver(a: Kind, b: Kind, share: f32, at: Footing) -> Soil {
  if (share <= onlyFirst(a.number, b.number)) { return kindAt(a, at); }
  if (share >= onlySecond(a.number, b.number)) { return kindAt(b, at); }
  return over(kindAt(a, at), kindAt(b, at), share);
}

fn mixed(sum: Soil, one: Soil, share: f32) -> Soil {
  return Soil(sum.color + one.color * share, sum.high + one.high * share, sum.slope + one.slope * share, sum.open + one.open * share);
}

@fragment fn ground(in: Ground) -> @location(0) vec4f {
  let spot = landAt(in.place.xz);
  let far = length(in.place);
  let uv = vec2f(in.place.x + view.eye.x, in.place.z + view.eye.z) / 2.0;
  let wide = regions(in.place.xz, 3.0);
  let broad = regions(in.place.xz, 16.0);
  let small = patches(in.place.xz, 0.75);
  // Where animals run often the ground is worn, but it is no path: it comes and goes.
  let worn = smoothstep(3.4, 0.4, abs(spot.beside) + (wide - 0.5) * 4.5) * smoothstep(0.75, 0.35, broad);
  var soil = Soil(vec3f(0.0), 0.0, vec2f(0.0), 0.0);
  let at = Footing(uv, dpdx(uv), dpdy(uv), far < SLOPES_END);
  // On steep rock the picture stands upright. Its size goes into WRAP a whole number of times.
  let steep = vec2f(in.place.x + view.eye.x + in.place.z + view.eye.z, (in.place.y + view.eye.y) * 1.6) / 5.12;
  let wall = Footing(steep, dpdx(steep), dpdy(steep), false);
  let dark = Kind(0, wide, vec3f(0.62, 0.55, 0.46));
  let plain = vec3f(1.0);
  let moss = Kind(1, small, plain);
  if (spot.shares.x > 0.0) { // Needles and old leaves in the wood, trodden earth with small stones where the animals run, and moss only in islands.
    let mossy = saturate(broad * 0.8 + wide * 0.75 - worn * 0.7 - 0.52);
    let deep = Kind(1, small, vec3f(0.5, 0.56, 0.42));
    var wood: Soil;
    // Moss against stones is the widest case of all.
    if (mossy >= onlySecond(0, 1)) { wood = kindAt(deep, at); }
    else {
      let run = worn * 0.8;
      let needles = Kind(6, small, plain);
      let least = onlyFirst(7, 6);
      let most = onlySecond(0, 7);
      if (run < most) { wood = kindOver(dark, needles, saturate(broad * 1.5 - 0.45), at); }
      if (run > least) {
        let earth = kindOver(Kind(3, wide, vec3f(0.6, 0.52, 0.44)), Kind(7, wide, vec3f(0.36, 0.3, 0.24)), saturate((small - 0.4) * 1.5) * 0.75, at);
        let trodden = saturate((wide - 0.45) * 1.7) * 0.7;
        var track = earth;
        if (trodden > least) { track = over(earth, kindAt(needles, at), trodden); }
        if (run < most) { wood = over(wood, track, run); } else { wood = track; }
      }
      if (mossy > onlyFirst(7, 1)) { wood = over(wood, kindAt(deep, at), mossy); }
    }
    soil = mixed(soil, wood, spot.shares.x);
  }
  if (spot.shares.y > 0.0) { soil = mixed(soil, kindOver(Kind(2, wide, plain), Kind(3, wide, plain), worn * 0.55 + (broad - 0.5) * 0.4, at), spot.shares.y); }
  if (spot.shares.z > 0.0) {
    var sand = soilAt(4, at, wide);
    // The wind draws loose sand over the cracked clay: drifts with small ripples across its way, and coarse dark grains between them.
    let drift = smoothstep(0.34, 0.62, broad * 0.6 + wide * 0.4 + (0.5 - sand.high) * 0.25) * (1.0 - worn * 0.7);
    let on = vec2f(in.place.x + view.eye.x, in.place.z + view.eye.z);
    // Ripples within WRAP metres along x and z: whole numbers, 0.24 metres from one to the next.
    let across = vec2f(3689.0, 2145.0) / 1024.0;
    let along = normalize(across);
    let wave = (dot(on, across) + ((wide - 0.5) * 1.1 + (small - 0.5) * 0.22) / 0.24) * 6.2831853;
    // A ripple is long on its windward side and short behind it. Far away it is smaller than a point.
    let seen = drift * smoothstep(22.0, 5.0, far);
    sand.slope = mix(sand.slope, along * (cos(wave) * 0.2 + cos(wave * 2.0) * 0.07), seen);
    let grains = mix(vec3f(0.74, 0.7, 0.68), vec3f(1.1, 1.07, 1.02), 0.5 + 0.5 * sin(wave) * smoothstep(22.0, 5.0, far));
    sand.color = mix(sand.color * mix(vec3f(0.8, 0.77, 0.76), vec3f(1.0), smoothstep(0.3, 0.6, broad)), vec3f(0.5, 0.3, 0.19) * grains, drift * 0.75);
    soil = mixed(soil, sand, spot.shares.z);
  }
  if (spot.shares.w > 0.0) { soil = mixed(soil, kindOver(Kind(5, wide, plain), moss, saturate(broad * 0.9 - spot.wet * 0.8), at), spot.shares.w); }
  if (spot.twilight > 0.0) { soil = mixed(soil, kindOver(dark, moss, broad * 0.7 + 0.15, at), spot.twilight); }

  let up = normalize(in.normal);
  // Far away the single blades are too small to see: the land itself has the colour of its grass, in tufts and in broad waves.
  let straw = vec3f(0.44, 0.34, 0.225) * (0.36 + 0.55 * patches(in.place.xz, 1.5) + 0.35 * broad);
  soil.color = mix(soil.color, straw, spot.shares.y * mix(0.72, 1.0, smoothstep(8.0, 48.0, far)));
  // Stones and wet gravel lie at the edge of all water that is not in the marsh.
  let bank = smoothstep(-0.55, -0.02, spot.water - spot.height + (wide - 0.5) * 0.45) * (1.0 - spot.shares.w);
  if (bank > 0.0) {
    var shore = soilAt(7, at, wide);
    shore.color *= mix(vec3f(0.5, 0.45, 0.38), vec3f(0.85, 0.5, 0.36), spot.shares.z) * mix(1.0, 0.5, spot.twilight);
    soil = over(soil, shore, bank);
  }
  // Steep land is bare rock in layers.
  let layer = patches(vec2f(in.place.x * 0.06, in.place.y + view.eye.y) , 0.75);
  let rock = mix(vec3f(0.36, 0.15, 0.085), vec3f(0.56, 0.27, 0.15), layer);
  soil.color = mix(soil.color, rock, spot.shares.z * smoothstep(0.9, 0.7, up.y));
  let bare = (1.0 - spot.shares.z) * (1.0 - spot.shares.w) * smoothstep(0.74, 0.6, up.y + (wide - 0.5) * 0.14);
  if (bare > 0.0) {
    let ledge = patches(vec2f(in.place.x * 0.05 + in.place.z * 0.03, in.place.y + view.eye.y), 1.5) * 0.6 + layer * 0.4;
    let split = (0.35 + 0.9 * soilAt(4, wall, wide).high) * (0.7 + 0.5 * broad);
    // Between the stones of the edge one looks at it from far away: it has their brown and lies in their shade, or it shines like torn paper.
    let pale = mix(vec3f(0.15, 0.075, 0.04), vec3f(0.31, 0.17, 0.095), smoothstep(0.25, 0.7, ledge)) * split;
    let grey = mix(vec3f(0.05, 0.053, 0.044), vec3f(0.125, 0.128, 0.112), ledge) * split;
    soil.color = mix(soil.color, mix(grey, pale, spot.shares.y), bare);
  }
  // The pictures lie flat on the land: their x is x, and their y is z.
  let near = exp(-far / 60.0) * smoothstep(SLOPES_END, SLOPES_END * 0.6, far);
  // Beside water the ground is dark and wet, and in the marsh water stands in its hollows and shows the sky.
  let over_ = spot.height - spot.water;
  let damp = max(smoothstep(0.42, 0.03, over_ + (small - 0.5) * 0.25) * (1.0 - 0.45 * spot.shares.z), spot.shares.w * 0.6);
  let pool = spot.shares.w * smoothstep(0.47, 0.53, wide * 0.5 + (1.0 - soil.high) * 0.3 + broad * 0.22) * smoothstep(0.9, 0.985, up.y);
  let normal = normalize(up + vec3f(-soil.slope.x, 0.0, -soil.slope.y) * -1.5 * near * (1.0 - 0.96 * pool));
  let open = openAt(in.place, spot.beside, up) * mix(1.0, soil.open, near);
  let color = soil.color * (0.8 + 0.4 * broad) * mix(1.0, 0.6, spot.wet) * mix(1.0, 0.5, max(damp, pool));
  let rough = mix(mix(0.98, 0.84, saturate(soil.high)), 0.42, damp) * (1.0 - 0.9 * pool);
  return vec4f(hazed(surfaced(color, in.place, normal, open, rough) + color * glowAt(in.place, spot.beside, normal, 0.0), in.place), 1.0);
}
`;
