import { AIR_WGSL } from '../../engine/render/air.wgsl.ts';
import { FRAME_WGSL } from '../../engine/render/frame.wgsl.ts';
import { READER } from '../../world-objects/pack/reader.ts';
import { COMMON } from '../../world-objects/shader.ts';

/** Half of the side of the ground in metres: from there on the haze hides everything. */
const FAR = 4000;
/** Metres after which the material repeats. A power of two, so that it fits WRAP in camera.ts together with its large shades. */
const TILE = 2;

/** Flat, endless ground at height 0 with one material of the library. */
export const GROUND_WGSL = /* wgsl */ `${FRAME_WGSL}${AIR_WGSL}${COMMON}${READER}
struct Ground { @builtin(position) clip: vec4f, @location(0) place: vec3f }

@vertex fn field(@builtin(vertex_index) index: u32) -> Ground {
  let corner = vec2f(f32(index & 1u), f32(index >> 1u)) * 2.0 - 1.0;
  let place = vec3f(corner.x * ${FAR}.0, -view.eye.y, corner.y * ${FAR}.0);
  return Ground(view.projection * vec4f(place, 1.0), place);
}

@fragment fn ground(in: Ground) -> @location(0) vec4f {
  let spot = in.place.xz + view.eye.xz;
  let uv = spot / ${TILE}.0;
  let seen = pictureAt(uv);
  // The same relief again, very large: without it the eye finds the tile that repeats.
  let broad = textureSample(firstMap, smoothly, uv.yx / 8.0).g + textureSample(firstMap, smoothly, uv / 32.0).g;
  let shade = 0.72 + 0.28 * broad;
  let normal = relief(vec3f(0.0, 1.0, 0.0), in.place, uv, seen.slope);
  return vec4f(hazed(graded(seen.color.rgb, part.surface) * shade * daylight(normal), in.place), 1.0);
}
`;
