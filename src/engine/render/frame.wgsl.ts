import { LUMPS } from './noise.ts';

/** Shared by each pass: the frame's uniforms and the triangle that covers the picture. */
export const FRAME_WGSL = /* wgsl */ `
struct View {
  // Their sum is the ray of a pixel. right and up are scaled to the edge of the picture.
  right: vec4f, up: vec4f, forward: vec4f,
  // From metres relative to the camera to the picture. Depth is 1 at the near plane and 0 at an endless distance.
  projection: mat4x4f,
  // The camera in the world, x and z wrapped at WRAP metres: only for patterns that repeat within it. Then the seconds, wrapped too.
  eye: vec4f,
  // From metres relative to the camera to each shadow picture.
  sun: array<mat4x4f, 3>,
}
struct Look {
  sunDirection: vec3f, exposure: f32,
  zenith: vec3f, haze: f32,
  // mist: how much thicker the air is at the ground, and at which height a third of that is left. floor: height of the ground around the chase, relative to the camera.
  horizon: vec3f, mist: f32,
  sunHaze: vec3f, mistHigh: f32,
  sun: vec3f, floor: f32,
  depth: vec3f, roof: f32,
  sunLight: vec3f, leafLight: f32,
  bounce: vec3f, wind: f32,
  // x: 1 when the sun is a full moon. y: how much the lens holds only the prey. z: how much it flies past. w: how fast the camera goes, 0 to 1.
  night: vec4f,
  // The print of the film, see graded in lens.wgsl.ts.
  shade: vec3f, contrast: f32,
  shine: vec3f, richness: f32,
  // The dust in the air. x: metres in which it is seen. y: the size of its banks. z: how strong they are. w: how soft the lens draws what is far away.
  dust: vec4f,
  // Metres from the camera to what the hunter looks at.
  prey: vec4f,
}
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<uniform> look: Look;
@group(0) @binding(2) var shadowMaps: texture_depth_2d_array;
@group(0) @binding(3) var shadowed: sampler_comparison;
@group(0) @binding(4) var lumps: texture_3d<f32>;
@group(0) @binding(5) var lumping: sampler;
/** The nearest and the farthest depth around each cell of the shadow pictures, see shadow-bounds.ts. */
@group(0) @binding(6) var shadowBounds: texture_2d_array<f32>;

/** Soft noise from 0 to 1 with one cell for each unit: the card mixes the eight corners of a cell. It repeats after ${LUMPS} cells. */
fn lump(p: vec3f) -> f32 {
  let i = floor(p);
  let f = p - i;
  return textureSampleLevel(lumps, lumping, (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${LUMPS}.0, 0.0).r;
}

struct Cover { @builtin(position) position: vec4f, @location(0) screen: vec2f }

/** At depth 0, the endless distance: a pass that tests the depth touches only what nothing covers. */
@vertex fn cover(@builtin(vertex_index) index: u32) -> Cover {
  let corner = vec2f(f32((index << 1u) & 2u), f32(index & 2u)) * 2.0 - 1.0;
  return Cover(vec4f(corner, 0.0, 1.0), corner);
}
`;
