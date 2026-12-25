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
  /** Haze below the horizon. */
  depth: Rgb;
  exposure: number;
}

/** Floats of the `Look` struct in WGSL: six vec4. */
export const LOOK_FLOATS = 24;

export function packLook(look: Look): Float32Array<ArrayBuffer> {
  const { sunYaw, sunPitch, exposure } = look;
  const flat = Math.cos(sunPitch);
  return new Float32Array([
    -Math.sin(sunYaw) * flat, Math.sin(sunPitch), -Math.cos(sunYaw) * flat, exposure,
    ...look.zenith, 0, ...look.horizon, 0, ...look.sunHaze, 0, ...look.sun, 0, ...look.depth, 0,
  ]);
}
