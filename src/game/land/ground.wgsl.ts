import { AIR_WGSL } from '../../engine/render/air.wgsl.ts';
import { FRAME_WGSL } from '../../engine/render/frame.wgsl.ts';
import { WATER } from '../world/land.ts';
import { worldWgsl } from './world.wgsl.ts';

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

/** The same grid, flat: the water of the marsh. */
@vertex fn pool(@location(0) corner: vec2u, @builtin(instance_index) slot: u32) -> Ground {
  var out = fieldAt(corner, slot);
  out.place.y = ${WATER} - world.eye.z;
  out.clip = view.projection * vec4f(out.place, 1.0);
  out.normal = vec3f(0.0, 1.0, 0.0);
  return out;
}

fn wave(at: vec2f, along: vec2f, long: f32, speed: f32) -> vec2f {
  return along * cos(dot(at, along) * 6.2831853 / long + world.eye.w * speed);
}

/** Dark still water: it shows the sky and the ground below it, and small waves run over it. */
@fragment fn water(in: Ground) -> @location(0) vec4f {
  let spot = landAt(in.place.xz);
  let marsh = smoothstep(0.35, 0.8, spot.shares.w);
  let deep = in.place.y - spot.height;
  if (marsh <= 0.0 || deep <= 0.0) { discard; }
  let far = length(in.place);
  let at = vec2f(in.place.x + view.eye.x, in.place.z + view.eye.z);
  let calm = exp(-far / 30.0);
  let bend = wave(at, vec2f(0.8, 0.6), 1.28, 1.9) + wave(at, vec2f(-0.6, 0.8), 0.64, 2.7) * 0.6 + wave(at, vec2f(0.28, -0.96), 0.32, 3.9) * 0.35;
  let normal = normalize(vec3f(bend.x, 0.0, bend.y) * 0.022 * calm + vec3f(0.0, 1.0, 0.0));
  let ray = in.place / far;
  let mirrored = reflect(ray, normal);
  let sky = airAt(normalize(vec3f(mirrored.x, abs(mirrored.y) + 0.02, mirrored.z)));
  let shine = 0.03 + 0.97 * pow(1.0 - saturate(dot(-ray, normal)), 5.0);
  let open = openAt(in.place, spot.beside, vec3f(0.0, 1.0, 0.0));
  let murk = vec3f(0.02, 0.03, 0.028) * (look.sunLight * sunAt(in.place, normal) * 0.3 + skylight(normal, 1.0)) * 3.0;
  let light = mix(murk, sky * mix(0.45, 1.0, open), shine);
  // At its edge the water is thin: the mud shows through it.
  let cover = saturate(shine + 1.0 - exp(-deep * 14.0)) * smoothstep(0.0, 0.03, deep) * marsh;
  return vec4f(hazed(light, in.place), cover);
}

struct Soil { color: vec3f, high: f32, slope: vec2f, open: f32 }

/** One kind of ground, from two sizes of the same picture that never repeat together. */
fn soilAt(kind: i32, uv: vec2f, wide: f32) -> Soil {
  let turned = vec2f(uv.x * 0.8 - uv.y * 0.6, uv.x * 0.6 + uv.y * 0.8) * 0.375;
  let a = textureSample(groundColors, evenly, uv, kind);
  let b = textureSample(groundColors, evenly, turned, kind);
  let slopeA = textureSample(groundSlopes, evenly, uv, kind);
  let slopeB = textureSample(groundSlopes, evenly, turned, kind);
  let t = smoothstep(0.35, 0.65, wide + (b.a - a.a) * 0.35);
  let bent = slopeB.xy * 2.0 - 1.0;
  let back = vec2f(bent.x * 0.8 + bent.y * 0.6, bent.y * 0.8 - bent.x * 0.6);
  return Soil(mix(a.rgb, b.rgb, t), mix(a.a, b.a, t), mix(slopeA.xy * 2.0 - 1.0, back, t), mix(slopeA.z, slopeB.z, t));
}

/** The higher of two kinds wins at each point, so moss lies between stones and does not fade over them. */
fn over(a: Soil, b: Soil, share: f32) -> Soil {
  let t = smoothstep(-0.12, 0.12, (b.high - a.high) * 0.6 + (share - 0.5) * 1.5);
  return Soil(mix(a.color, b.color, t), mix(a.high, b.high, t), mix(a.slope, b.slope, t), mix(a.open, b.open, t));
}

fn mixed(sum: Soil, one: Soil, share: f32) -> Soil {
  return Soil(sum.color + one.color * share, sum.high + one.high * share, sum.slope + one.slope * share, sum.open + one.open * share);
}

@fragment fn ground(in: Ground) -> @location(0) vec4f {
  let spot = landAt(in.place.xz);
  let far = length(in.place);
  let uv = vec2f(in.place.x + view.eye.x, in.place.z + view.eye.z) / 2.0;
  let wide = patches(in.place.xz, 3.0);
  let broad = patches(in.place.xz, 16.0);
  let small = patches(in.place.xz, 0.75);
  // Where animals run often the ground is worn, but it is no path: it comes and goes.
  let worn = smoothstep(3.4, 0.4, abs(spot.beside) + (wide - 0.5) * 4.5) * smoothstep(0.75, 0.35, broad);
  var soil = Soil(vec3f(0.0), 0.0, vec2f(0.0), 0.0);
  // The derivatives of the pictures must be known in all points, so each kind is read before any branch.
  let leaves = soilAt(0, uv, wide);
  let moss = soilAt(1, uv, small);
  let dry = soilAt(2, uv, wide);
  let earth = soilAt(3, uv, wide);
  let clay = soilAt(4, uv, wide);
  let mud = soilAt(5, uv, wide);
  let needles = soilAt(6, uv, small);
  let gravel = soilAt(7, uv, wide);
  var dark = leaves;
  dark.color *= vec3f(0.62, 0.55, 0.46);
  if (spot.shares.x > 0.0) { // Needles and old leaves in the wood, trodden earth with small stones where the animals run, and moss only in islands.
    let floor_ = over(dark, needles, saturate(broad * 1.5 - 0.45));
    var stones = gravel;
    stones.color *= vec3f(0.36, 0.3, 0.24);
    let trodden = over(over(earthy(earth), stones, saturate((small - 0.4) * 1.5) * 0.75), needles, saturate((wide - 0.45) * 1.7) * 0.7);
    var deep = moss;
    deep.color *= vec3f(0.5, 0.56, 0.42);
    soil = mixed(soil, over(over(floor_, trodden, worn * 0.8), deep, saturate(broad * 0.8 + wide * 0.75 - worn * 0.7 - 0.52)), spot.shares.x);
  }
  if (spot.shares.y > 0.0) { soil = mixed(soil, over(dry, earth, worn * 0.55 + (broad - 0.5) * 0.4), spot.shares.y); }
  if (spot.shares.z > 0.0) { soil = mixed(soil, clay, spot.shares.z); }
  if (spot.shares.w > 0.0) { soil = mixed(soil, over(mud, moss, saturate(broad * 0.9 - spot.wet * 0.8)), spot.shares.w); }
  if (spot.twilight > 0.0) { soil = mixed(soil, over(dark, moss, broad * 0.7 + 0.15), spot.twilight); }

  let up = normalize(in.normal);
  // Far away the single blades are too small to see: the land itself has the colour of its grass, in tufts and in broad waves.
  let straw = vec3f(0.6, 0.39, 0.15) * (0.42 + 0.55 * patches(in.place.xz, 1.5) + 0.35 * broad);
  soil.color = mix(soil.color, straw, spot.shares.y * mix(0.72, 1.0, smoothstep(8.0, 48.0, far)));
  // Steep land is bare rock in layers.
  let layer = patches(vec2f(in.place.x * 0.06, in.place.y + view.eye.y) , 0.75);
  let rock = mix(vec3f(0.36, 0.15, 0.085), vec3f(0.56, 0.27, 0.15), layer);
  soil.color = mix(soil.color, rock, spot.shares.z * smoothstep(0.9, 0.7, up.y));
  // The pictures lie flat on the land: their x is x, and their y is z.
  let near = exp(-far / 60.0);
  let normal = normalize(up + vec3f(-soil.slope.x, 0.0, -soil.slope.y) * -1.5 * near);
  let open = openAt(in.place, spot.beside, up) * mix(1.0, soil.open, near);
  let color = soil.color * (0.8 + 0.4 * broad) * mix(1.0, 0.6, spot.wet);
  return vec4f(hazed(color * (daylight(normal, in.place, open) + glowAt(in.place, spot.beside, normal, 0.0)), in.place), 1.0);
}

fn earthy(soil: Soil) -> Soil {
  var out = soil;
  out.color *= vec3f(0.6, 0.52, 0.44);
  return out;
}

`;
