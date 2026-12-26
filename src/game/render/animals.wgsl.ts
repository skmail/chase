import { AIR_WGSL } from '../../engine/render/air.wgsl.ts';
import { FRAME_WGSL } from '../../engine/render/frame.wgsl.ts';
import { worldWgsl } from '../land/world.wgsl.ts';
import { ACTOR_BONES, HAIR_WGSL } from './hair.wgsl.ts';
import { FACE_WGSL } from './face.wgsl.ts';
import { FUR_WGSL } from './fur.wgsl.ts';
import { MOUTH_WGSL } from './mouth.wgsl.ts';
import { READER } from '../../world-objects/pack/reader.ts';
import { COMMON } from '../../world-objects/shader.ts';

export const ANIMALS_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}${COMMON}${READER}${worldWgsl(3)}
${HAIR_WGSL}${FACE_WGSL}
/** The bones hold the place of the actor too, so a corner comes out in metres relative to the camera. */
@vertex fn corner(@builtin(vertex_index) index: u32, @builtin(instance_index) actor: u32) -> Corner { return cornerOf(index, actor, false); }
@vertex fn eyeCorner(@builtin(vertex_index) index: u32, @builtin(instance_index) actor: u32) -> Corner { return cornerOf(index, actor, true); }

fn cornerOf(index: u32, actor: u32, isEye: bool) -> Corner {
  let rest = packedAt(index);
  let still = faced(rest, actor, isEye);
  let face = faceOf(actor);
  var found = movedAt(still, vec4f(f32(actor * ${ACTOR_BONES}u), 0.0, 0.0, 1.0), vec4f(0.0));
  if (part.has.y > 0.0) { found.position += swing(still, actor); }
  var out: Corner;
  out.rest = restOf(rest.position, actor, isEye);
  out.parted = jawAt(out.rest);
  out.state = vec4f(face.lids.xy, face.lips.x, face.ears.w * (1.0 + face.mane));
  out.clip = view.projection * vec4f(found.position, 1.0);
  out.world = found.position;
  out.normal = found.normal;
  out.uv = found.uv;
  out.color = found.color * 2.0;
  out.spot = found.spot;
  return out;
}

/** The belly sees the ground only, and the body hides much of that. */
fn openOf(normal: vec3f) -> f32 { return mix(0.45, 1.0, smoothstep(-0.9, 0.4, normal.y)); }

fn pointOf(in: Corner) -> Point { return Point(in.clip, in.world, in.normal, in.uv, in.color, in.spot); }

/** The colour of the short hair before any light: between the points of the hairs it is darker. */
fn coatAt(in: Point, seen: Picture) -> vec3f {
  let tint = tintAt(in, textureSampleLevel(patternMap, once, in.spot, 0.0).rgb);
  // The picture has strong light and dark spots. From near they look like dirt, so only a part of them stays.
  let bright = max(brightness(seen.color.rgb), 0.06);
  return seen.color.rgb * tint * pow(0.62 / bright, 0.7) * mix(0.84, 1.05, smoothstep(0.35, 0.85, bright));
}
/** The hairs lie along the body from the head to the tail and part over each muscle: streaks, tufts, and the uneven tone of a wild coat. */
fn combed(rest: vec3f) -> f32 {
  let along = vec3f(rest.x + 0.35 * rest.y, rest.y - 0.25 * rest.x, rest.z);
  let size = length(fwidth(rest));
  let hairs = mix(lump(along * vec3f(38.0, 330.0, 330.0)), 0.5, smoothstep(0.0012, 0.004, size));
  let tufts = mix(lump(along * vec3f(14.0, 75.0, 75.0)), 0.5, smoothstep(0.006, 0.02, size));
  let tone = lump(rest * vec3f(3.0, 5.0, 5.0));
  // The short hair of a face is even and clean.
  let wild = mix(1.0, 0.35, smoothstep(-0.42, -0.28, rest.x));
  return (0.68 + 0.64 * hairs) * mix(1.0, 0.86 + 0.28 * tufts, wild) * mix(1.0, 0.9 + 0.2 * tone, wild);
}

/** Behind the ears and around the neck lies thick dark wool. The long locks grow out of it, and between them nobody sees skin. */
fn woolAt(rest: vec3f) -> f32 { return smoothstep(-0.27, -0.36, rest.x) * smoothstep(-0.86, -0.7, rest.x + 0.25 * rest.y) * smoothstep(-0.42, -0.24, rest.y); }
fn undercoat(coat: vec3f, rest: vec3f, mane: f32) -> vec3f {
  let deep = mix(vec3f(0.17, 0.115, 0.066), vec3f(0.06, 0.037, 0.024), smoothstep(-0.36, -0.55, rest.x));
  return mix(coat, deep * (0.55 + 1.6 * brightness(coat)), woolAt(rest) * mane);
}
/** Single locks far down behind the shoulder hang on nothing: they thin out. */
fn strayAt(rest: vec3f) -> f32 { return smoothstep(-0.46, -0.58, rest.x) * smoothstep(0.16, 0.0, rest.y); }

/** The relief of the old picture has the edges of its old nose and mouth: the muzzle is smooth. */
fn roughAt(rest: vec3f) -> f32 { return 1.0 - 0.9 * smoothstep(-0.16, -0.1, rest.x) * smoothstep(0.17, 0.12, rest.y); }

fn lit(in: Point, coat: vec3f, slope: vec3f) -> vec3f {
  let normal = relief(normalize(in.normal), in.world, in.uv, slope);
  return hazed(graded(coat, part.surface) * coatLight(in.world, normal, EXACT), in.world);
}
fn facing_(normal: vec3f) -> f32 { return dot(normal, look.sunDirection); }
/** All light on a coat. Short fur: the points of the hairs catch the light of the sky at the rim of the body. */
fn coatLight(world_: vec3f, normal: vec3f, looks: Looks) -> vec3f {
  let rim = pow(1.0 - saturate(dot(normal, -normalize(world_))), 3.0) * 0.35;
  // The hairs lie flat and have a silky sheen, in the colour of the coat.
  let facing = max(dot(normal, look.sunDirection), 0.0);
  var sun = 0.0;
  let eye = -normalize(world_);
  // Against the light the thin points of the hairs at the rim of the body let the sun through, and draw its outline.
  let against = pow(saturate(0.5 - 0.5 * dot(eye, look.sunDirection)), 2.0);
  let thin = pow(1.0 - saturate(dot(normal, eye)), 2.2) * against * saturate(facing_(normal) + 0.75);
  if (facing > 0.0 || thin > 0.02) { sun = sunBy(world_, normalize(normal + look.sunDirection), looks); }
  let sheen = glossy(normal, world_, openOf(normal), 0.5, sun) * 2.2;
  return sun * facing * look.sunLight + skylight(normal, openOf(normal)) + sheen + sun * thin * 2.4 * look.sunLight + skylight(normal, 1.0) * rim + glowAt(world_, besideWay(world_), normal, world_.y - look.floor);
}

@fragment fn skin(in: Corner) -> @location(0) vec4f {
  let seen = pictureAt(in.uv);
  var coat = coatAt(pointOf(in), seen) * combed(in.rest);
  if (in.state.w > 0.0 && isSlit(in.rest, in.state.z, in.parted)) { discard; }
  if (in.state.w > 0.0) { coat = undercoat(painted(coat, in.rest, in.state.z), in.rest, in.state.w - 1.0); }
  return vec4f(lit(pointOf(in), coat, seen.slope * select(1.0, roughAt(in.rest), in.state.w > 0.0)), 1.0);
}

@fragment fn hairShadow(in: Point) {
  let alpha = textureSample(coverMap, smoothly, in.uv).r;
  if (alpha - frayed(lockAt(in.uv)) < 0.5) { discard; }
}

/**
 * Locks of hair on cards. The alpha chooses the samples, so the edge of a hair is soft. A card has no light of its own: the form of the body
 * under it gives the broad light, and the way of its strands the rest.
 */
@fragment fn hair(in: Corner) -> Strand {
  let seen = pictureAt(in.uv);
  let lock = lockAt(in.uv);
  // Around the face the mane has the gold of the coat, so there is no border between the two.
  let gold = smoothstep(-0.62, -0.26, in.rest.x);
  // The first hairs of a lock come out of the undercoat one by one: a root is never an edge.
  let first = fract(sin(floor(lock.across * 26.0) * 51.3 + lock.own * 17.1) * 43758.5453);
  let root = smoothstep(0.1 + 0.26 * first, 0.0, lock.down) * mix(0.5, 0.6, gold) + strayAt(in.rest);
  let cover = strandCover(seen.color.a, in.uv) - frayed(lock) - root;
  let edge = max(fwidth(cover), 0.0001);
  let along = strandWay(in.world, in.uv);
  let normal = relief(normalize(in.normal), in.world, in.uv, seen.slope);
  let strand = strandColor(seen.color.rgb, lock) * in.color;
  let color = graded(mix(strand, vec3f(0.285, 0.19, 0.105) * (0.3 + 0.95 * brightness(seen.color.rgb)) * mix(0.8, 1.2, wispOf(lock).own), gold * 0.95), part.surface);
  let light = strandLight(normal, along, in.world, lock) + glowAt(in.world, besideWay(in.world), normal, in.world.y - look.floor);
  if (cover <= 0.5) { discard; }
  return Strand(vec4f(hazed(color * light, in.world), saturate((cover - 0.5) / edge)), depthOf(in.clip, seen.color.a, lock));
}

/** An eye is wet, but the light of the sky in it is one small soft spot. The upper lid shades it. */
@fragment fn eye(in: Corner) -> @location(0) vec4f {
  let normal = normalize(in.normal);
  let back = reflect(normalize(in.world), normal);
  let window = normalize(vec3f(0.35 * look.sunDirection.x, 0.8, 0.35 * look.sunDirection.z) - 0.75 * normalize(in.world));
  let spot = smoothstep(0.972, 0.99, dot(back, window)) * 0.5;
  let lids = select(vec3f(0.0, smoothstep(0.6, 0.05, normal.y), 0.0), lidded(in.rest, in.state), in.state.w > 0.0);
  let shaded = mix(0.4, 1.15, lids.y);
  let seen = pictureAt(in.uv);
  // Its form is a clean ball: the light needs no relief of the picture.
  let iris = max(graded(coatAt(pointOf(in), seen), part.surface), vec3f(0.0));
  let ball = hazed(iris * daylight(normal, in.world, 0.9), in.world) * shaded + vec3f(brightness(skylight(vec3f(0.0, 1.0, 0.0), 1.0))) * spot * mix(0.3, 1.0, lids.y);
  // A closed lid has the short pale hair of the coat, and a black edge.
  let skin = mix(vec3f(0.2, 0.115, 0.05), vec3f(0.012, 0.008, 0.006), lids.z);
  let lid = hazed(graded(skin, part.surface) * daylight(normal, in.world, 0.8), in.world);
  return vec4f(mix(ball, lid, lids.x), 1.0);
}
${FUR_WGSL}${MOUTH_WGSL}`;
