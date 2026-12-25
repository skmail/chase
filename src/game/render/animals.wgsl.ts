import { AIR_WGSL } from '../../engine/render/air.wgsl.ts';
import { FRAME_WGSL } from '../../engine/render/frame.wgsl.ts';
import { worldWgsl } from '../land/world.wgsl.ts';
import { READER } from '../../world-objects/pack/reader.ts';
import { COMMON } from '../../world-objects/shader.ts';

/** Bones that each actor has room for in the one list of all bones. The instance number of a draw is the number of the actor. */
export const ACTOR_BONES = 40;

export const ANIMALS_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}${COMMON}${READER}${worldWgsl(3)}
/** The bones hold the place of the actor too, so a corner comes out in metres relative to the camera. */
@vertex fn corner(@builtin(vertex_index) index: u32, @builtin(instance_index) actor: u32) -> Point {
  let found = movedAt(packedAt(index), vec4f(f32(actor * ${ACTOR_BONES}u), 0.0, 0.0, 1.0), vec4f(0.0));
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
  return hazed(graded(seen.color.rgb * tint, part.surface) * (daylight(normal, in.world, openOf(normal)) + glowAt(in.world, besideWay(in.world), normal, in.world.y - look.floor)), in.world);
}

@fragment fn skin(in: Point) -> @location(0) vec4f {
  return vec4f(lit(in, pictureAt(in.uv), 1.0), 1.0);
}

@fragment fn hairShadow(in: Point) {
  let alpha = textureSample(coverMap, smoothly, in.uv).r;
  if (alpha < 0.5) { discard; }
}

/** Locks of hair on cards. The alpha chooses the samples, so the edge of a hair is soft. Both sides of a card take the light as one soft form. */
@fragment fn hair(in: Point) -> @location(0) vec4f {
  let seen = pictureAt(in.uv);
  let cover = strandCover(seen.color.a, in.uv);
  let edge = max(fwidth(cover), 0.0001);
  let light = lit(in, seen, 1.0);
  if (cover <= 0.5) { discard; }
  return vec4f(light, saturate((cover - 0.5) / edge));
}
`;
