/** Shared by each pass: the frame's uniforms and the triangle that covers the picture. */
export const FRAME_WGSL = /* wgsl */ `
struct View { right: vec4f, up: vec4f, forward: vec4f }
struct Look {
  sunDirection: vec3f, exposure: f32,
  zenith: vec3f, horizon: vec3f, sunHaze: vec3f, sun: vec3f, depth: vec3f,
}
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<uniform> look: Look;

struct Cover { @builtin(position) position: vec4f, @location(0) screen: vec2f }

@vertex fn cover(@builtin(vertex_index) index: u32) -> Cover {
  let corner = vec2f(f32((index << 1u) & 2u), f32(index & 2u)) * 2.0 - 1.0;
  return Cover(vec4f(corner, 0.0, 1.0), corner);
}
`;
