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
  out.state = vec4f(face.lids.xy, face.lips.x, face.ears.w);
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
  return seen.color.rgb * tint * mix(0.5, 1.15, smoothstep(0.35, 0.85, brightness(seen.color.rgb)));
}
fn mottled(p: vec3f) -> f32 {
  let i = floor(p);
  let f = p - i;
  let u = f * f * (3.0 - 2.0 * f);
  var sum = 0.0;
  for (var k = 0u; k < 8u; k++) {
    let c = vec3f(f32(k & 1u), f32((k >> 1u) & 1u), f32(k >> 2u));
    let w = mix(1.0 - u, u, c);
    sum += furHash(i + c + 50.0).x * w.x * w.y * w.z;
  }
  return sum;
}
/** The hairs lie along the body from the head to the tail and part over each muscle: streaks, tufts, and the uneven tone of a wild coat. */
fn combed(rest: vec3f) -> f32 {
  let along = vec3f(rest.x + 0.35 * rest.y, rest.y - 0.25 * rest.x, rest.z);
  let size = length(fwidth(rest));
  let hairs = mix(mottled(along * vec3f(38.0, 330.0, 330.0)), 0.5, smoothstep(0.0012, 0.004, size));
  let tufts = mix(mottled(along * vec3f(14.0, 75.0, 75.0)), 0.5, smoothstep(0.006, 0.02, size));
  let tone = mottled(rest * vec3f(3.0, 5.0, 5.0));
  return (0.68 + 0.64 * hairs) * (0.72 + 0.56 * tufts) * (0.84 + 0.32 * tone);
}

fn lit(in: Point, coat: vec3f, slope: vec3f) -> vec3f {
  let normal = relief(normalize(in.normal), in.world, in.uv, slope);
  // Short fur: the points of the hairs catch the light of the sky at the rim of the body.
  let rim = pow(1.0 - saturate(dot(normal, -normalize(in.world))), 3.0) * 0.35;
  return hazed(graded(coat, part.surface) * (daylight(normal, in.world, openOf(normal)) + skylight(normal, 1.0) * rim + glowAt(in.world, besideWay(in.world), normal, in.world.y - look.floor)), in.world);
}

@fragment fn skin(in: Corner) -> @location(0) vec4f {
  let seen = pictureAt(in.uv);
  var coat = coatAt(pointOf(in), seen) * combed(in.rest);
  if (in.state.w > 0.0 && isSlit(in.rest, in.state.z, in.parted)) { discard; }
  if (in.state.w > 0.0) { coat = painted(coat, in.rest, in.state.z); }
  return vec4f(lit(pointOf(in), coat, seen.slope), 1.0);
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
  // At the face the first hairs of a lock come out of the short fur one by one: a root is never an edge.
  let root = in.state.w * smoothstep(-0.62, -0.3, in.rest.x) * smoothstep(0.34, 0.02, lock.down) * 0.6;
  let cover = strandCover(seen.color.a, in.uv) - frayed(lock) - root;
  let edge = max(fwidth(cover), 0.0001);
  let along = strandWay(in.world, in.uv);
  let normal = relief(normalize(in.normal), in.world, in.uv, seen.slope);
  // Around the face the mane has the gold of the coat, so there is no border between the two.
  let gold = in.state.w * smoothstep(-0.62, -0.26, in.rest.x);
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
  let spot = smoothstep(0.93, 0.985, dot(back, window)) * 0.4;
  let lids = select(vec3f(0.0, smoothstep(0.6, 0.05, normal.y), 0.0), lidded(in.rest, in.state), in.state.w > 0.0);
  let shaded = mix(0.4, 1.15, lids.y);
  let seen = pictureAt(in.uv);
  let ball = lit(pointOf(in), coatAt(pointOf(in), seen), seen.slope) * shaded + skylight(vec3f(0.0, 1.0, 0.0), 1.0) * spot * mix(0.3, 1.0, lids.y);
  // A closed lid has the short pale hair of the coat, and a black edge.
  let skin = mix(vec3f(0.2, 0.115, 0.05), vec3f(0.012, 0.008, 0.006), lids.z);
  let lid = hazed(graded(skin, part.surface) * daylight(normal, in.world, 0.8), in.world);
  return vec4f(mix(ball, lid, lids.x), 1.0);
}
${FUR_WGSL}${MOUTH_WGSL}`;
