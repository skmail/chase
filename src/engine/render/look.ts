/** Linear light, before exposure. */
export type Rgb = readonly [r: number, g: number, b: number];

/** The light of a place at one time of day. The game chooses it, the renderer only draws it. */
export interface Look {
  /** Radians. */
  sunYaw: number;
  sunPitch: number;
  /** Sky overhead. */
  zenith: Rgb;
  /** Haze at the horizon, away from the sun. */
  horizon: Rgb;
  /** Haze around the sun. */
  sunHaze: Rgb;
  /** The disc of the sun. */
  sun: Rgb;
  /** Haze below the horizon, and the light that comes up from the ground. */
  depth: Rgb;
  /** What the sun gives to a surface that faces it. */
  sunLight: Rgb;
  /** Metres of air that leave a third of the light of a thing. */
  haze: number;
  exposure: number;
}

/** Floats of the `Look` struct in WGSL: seven vec4. */
export const LOOK_FLOATS = 28;

export function packLook(look: Look): Float32Array<ArrayBuffer> {
  const { sunYaw, sunPitch, exposure, haze } = look;
  const flat = Math.cos(sunPitch);
  return new Float32Array([
    -Math.sin(sunYaw) * flat, Math.sin(sunPitch), -Math.cos(sunYaw) * flat, exposure,
    ...look.zenith, haze, ...look.horizon, 0, ...look.sunHaze, 0, ...look.sun, 0, ...look.depth, 0, ...look.sunLight, 0,
  ]);
}
