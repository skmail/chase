import { FRAME_WGSL } from './frame.wgsl.ts';

/** Sky from haze, not from a picture: smooth at each angle, so a slow camera move cannot shimmer. */
export const SKY_WGSL = /* wgsl */ `${FRAME_WGSL}
fn skyAt(ray: vec3f) -> vec3f {
  let height = ray.y;
  let toSun = dot(ray, look.sunDirection);

  // Haze thins out with height, and it is warm on the side of the sun.
  let clear = 1.0 - exp(-max(height, 0.0) * 3.6);
  let side = pow(saturate(toSun * 0.5 + 0.5), 5.0);
  let haze = mix(look.horizon, look.sunHaze, side);
  let air = mix(haze, look.zenith, clear);

  // Below the horizon the haze sinks into shade.
  let sink = 1.0 - exp(min(height, 0.0) * 7.0);
  let sky = mix(air, look.depth, sink);

  // A matte disc with a soft edge, about 1.6 degrees wide. No glow around it.
  let disc = smoothstep(0.99988, 0.99992, toSun) * smoothstep(-0.002, 0.002, height);
  return mix(sky, look.sun, disc);
}

@fragment fn sky(in: Cover) -> @location(0) vec4f {
  return vec4f(skyAt(normalize(view.forward.xyz + view.right.xyz * in.screen.x + view.up.xyz * in.screen.y)), 1.0);
}
`;
