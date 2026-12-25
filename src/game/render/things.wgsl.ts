import { AIR_WGSL } from '../../engine/render/air.wgsl.ts';
import { FRAME_WGSL } from '../../engine/render/frame.wgsl.ts';
import { READER } from '../../world-objects/pack/reader.ts';
import { COMMON } from '../../world-objects/shader.ts';

/** Objects that stand in the world. Group 2 holds where each one is. */
export const THINGS_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}${COMMON}${READER}
/** place: metres relative to the camera, and the size. turn: around the upright axis, then how the ground rises along x and z. */
struct Thing { place: vec4f, turn: vec4f }
@group(2) @binding(1) var<storage, read> things: array<Thing>;

@vertex fn corner(@builtin(vertex_index) index: u32, @builtin(instance_index) number: u32) -> Point {
  let found = packedAt(index);
  let thing = things[number];
  let s = sin(thing.turn.x);
  let c = cos(thing.turn.x);
  let own = found.position * thing.place.w;
  var spot = vec3f(c * own.x + s * own.z, own.y, c * own.z - s * own.x);
  spot.y += dot(spot.xz, thing.turn.yz);
  let normal = vec3f(c * found.normal.x + s * found.normal.z, found.normal.y, c * found.normal.z - s * found.normal.x);
  var out: Point;
  out.world = spot + thing.place.xyz;
  out.clip = view.projection * vec4f(out.world, 1.0);
  out.normal = normalize(vec3f(normal.x - thing.turn.y * normal.y, normal.y, normal.z - thing.turn.z * normal.y));
  out.uv = found.uv;
  out.color = found.color * 2.0;
  out.spot = found.spot;
  return out;
}

@fragment fn solid(in: Point) -> @location(0) vec4f {
  let seen = pictureAt(in.uv);
  let normal = relief(normalize(in.normal), in.world, in.uv, seen.slope);
  let tint = tintAt(in, textureSampleLevel(patternMap, once, in.spot, 0.0).rgb);
  return vec4f(hazed(graded(seen.color.rgb * tint, part.surface) * daylight(normal), in.world), 1.0);
}
`;
