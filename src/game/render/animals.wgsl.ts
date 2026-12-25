import { AIR_WGSL } from '../../engine/render/air.wgsl.ts';
import { FRAME_WGSL } from '../../engine/render/frame.wgsl.ts';
import { worldWgsl } from '../land/world.wgsl.ts';
import { ACTOR_BONES, HAIR_WGSL } from './hair.wgsl.ts';
import { READER } from '../../world-objects/pack/reader.ts';
import { COMMON } from '../../world-objects/shader.ts';

export const ANIMALS_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}${COMMON}${READER}${worldWgsl(3)}
${HAIR_WGSL}
/** The bones hold the place of the actor too, so a corner comes out in metres relative to the camera. */
@vertex fn corner(@builtin(vertex_index) index: u32, @builtin(instance_index) actor: u32) -> Point {
  let still = packedAt(index);
  var found = movedAt(still, vec4f(f32(actor * ${ACTOR_BONES}u), 0.0, 0.0, 1.0), vec4f(0.0));
  if (part.has.y > 0.0) { found.position += swing(still, actor); }
  var out: Point;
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

fn lit(in: Point, seen: Picture, facing: f32) -> vec3f {
  let normal = relief(normalize(in.normal) * facing, in.world, in.uv, seen.slope);
  let tint = tintAt(in, textureSampleLevel(patternMap, once, in.spot, 0.0).rgb);
  // Short fur: the points of the hairs catch the light of the sky at the rim of the body, and between them it is darker.
  let rim = pow(1.0 - saturate(dot(normal, -normalize(in.world))), 3.0) * 0.35;
  let fur = seen.color.rgb * mix(0.5, 1.15, smoothstep(0.35, 0.85, brightness(seen.color.rgb)));
  return hazed(graded(fur * tint, part.surface) * (daylight(normal, in.world, openOf(normal)) + skylight(normal, 1.0) * rim + glowAt(in.world, besideWay(in.world), normal, in.world.y - look.floor)), in.world);
}

@fragment fn skin(in: Point) -> @location(0) vec4f {
  return vec4f(lit(in, pictureAt(in.uv), 1.0), 1.0);
}

@fragment fn hairShadow(in: Point) {
  let alpha = textureSample(coverMap, smoothly, in.uv).r;
  if (alpha - frayed(lockAt(in.uv)) < 0.5) { discard; }
}

/**
 * Locks of hair on cards. The alpha chooses the samples, so the edge of a hair is soft. A card has no light of its own: the form of the body
 * under it gives the broad light, and the way of its strands the rest.
 */
@fragment fn hair(in: Point) -> Strand {
  let seen = pictureAt(in.uv);
  let lock = lockAt(in.uv);
  let cover = strandCover(seen.color.a, in.uv) - frayed(lock);
  let edge = max(fwidth(cover), 0.0001);
  let along = strandWay(in.world, in.uv);
  let normal = relief(normalize(in.normal), in.world, in.uv, seen.slope);
  let color = graded(strandColor(seen.color.rgb, lock) * in.color, part.surface);
  let light = strandLight(normal, along, in.world, lock) + glowAt(in.world, besideWay(in.world), normal, in.world.y - look.floor);
  if (cover <= 0.5) { discard; }
  return Strand(vec4f(hazed(color * light, in.world), saturate((cover - 0.5) / edge)), depthOf(in.clip, seen.color.a, lock));
}

/** An eye is wet, but the light of the sky in it is one small soft spot. The upper lid shades it. */
@fragment fn eye(in: Point) -> @location(0) vec4f {
  let normal = normalize(in.normal);
  let back = reflect(normalize(in.world), normal);
  let window = normalize(vec3f(0.35 * look.sunDirection.x, 0.8, 0.35 * look.sunDirection.z) - 0.75 * normalize(in.world));
  let spot = smoothstep(0.93, 0.985, dot(back, window)) * 0.4;
  let shaded = mix(1.0, 0.5, smoothstep(0.05, 0.6, normal.y));
  return vec4f(lit(in, pictureAt(in.uv), 1.0) * shaded + skylight(vec3f(0.0, 1.0, 0.0), 1.0) * spot, 1.0);
}
`;
