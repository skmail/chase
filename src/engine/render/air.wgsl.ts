/** Air and daylight, from the look alone. The sky and every object use the same functions, so that far things melt into the sky without a seam. */
export const AIR_WGSL = /* wgsl */ `
/** The light of the air along a ray, without the disc of the sun. */
fn airAt(ray: vec3f) -> vec3f {
  // Haze thins out with height, and it is warm on the side of the sun.
  let clear = 1.0 - exp(-max(ray.y, 0.0) * 3.6);
  let side = pow(saturate(dot(ray, look.sunDirection) * 0.5 + 0.5), 5.0);
  let air = mix(mix(look.horizon, look.sunHaze, side), look.zenith, clear);
  // Below the horizon the haze sinks into shade.
  return mix(air, look.depth, 1.0 - exp(min(ray.y, 0.0) * 7.0));
}

/** Light that a matte surface gets: the sun, the half of the sky that it sees, and the ground for the rest. */
fn daylight(normal: vec3f) -> vec3f {
  let sun = max(dot(normal, look.sunDirection), 0.0) * look.sunLight;
  let sky = airAt(normalize(normal + vec3f(0.0, 1.001, 0.0)));
  return sun + mix(look.depth, sky, normal.y * 0.5 + 0.5);
}

/** Light of a place behind so much air. place: metres relative to the camera. */
fn hazed(light: vec3f, place: vec3f) -> vec3f {
  let far = length(place);
  let ray = place / max(far, 0.001);
  return mix(airAt(vec3f(ray.x, max(ray.y, 0.0), ray.z)), light, exp(-far / look.haze));
}
`;
