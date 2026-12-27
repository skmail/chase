/** Linear light, before exposure. */
export type Rgb = readonly [r: number, g: number, b: number];

/** The light of a place at one time of day. The game chooses it, the renderer only draws it. */
export interface Look {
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
  /** What the sun gives to a surface that faces it. */
  sunLight: Rgb;
  /** Light that comes up from the ground. It has the colour of the world: red in a red canyon. */
  bounce: Rgb;
  /** Metres of air that leave a third of the light of a thing. */
  haze: number;
  /** How much thicker the air is at the ground, and at which height only a third of that is left. */
  mist: number;
  mistHigh: number;
  /**
   * The dust and mist that stand in the air. reach: metres in which their light and shade are seen. size: how large their banks are, 1 is some ten metres.
   * strong: how much a bank differs from the even haze. soft: how much the lens takes from the edges of what is far away.
   */
  dust: { readonly reach: number; readonly size: number; readonly strong: number; readonly soft: number };
  /** The part of the sky that reaches the ground: less below a roof of leaves. */
  roof: number;
  /** How much sun goes through a leaf. */
  leafLight: number;
  /** 0 is still, 1 a strong wind. */
  wind: number;
  exposure: number;
  /** 1 when the sun is a full moon: a wide disc, stars, and a path of light on water. */
  night: number;
  /** The print of the film: what the dark and the bright places are multiplied with. */
  shade: Rgb;
  shine: Rgb;
  /** The depth of its curve, 0 to 1, and how strong its colours are: 1 leaves them. */
  contrast: number;
  richness: number;
}

/** Floats of the `Look` struct in WGSL: thirteen vec4. */
export const LOOK_FLOATS = 52;
const THIRDS = ['zenith', 'horizon', 'sunHaze', 'sun', 'depth', 'sunLight', 'bounce'] as const;
const LASTS = ['haze', 'mist', 'mistHigh', null, 'roof', 'leafLight', 'wind'] as const;

/** Where the exposure lies in the numbers of `writeLook`. */
export const EXPOSURE = 3;
const NIGHT = 32;
const SHADE = 36;
const SHINE = 40;
const DUST = 44;
/** Metres from the camera to what the hunter looks at. */
export const PREY = 48;
/** How much the lens holds only that place, and how much the edge of the picture flies past, 0 to 1. */
export const TUNNEL = 33;
export const RUSH = 34;
/** How fast the camera goes, 0 to 1: what flies by needs less detail. */
export const HASTE = 35;
/** The colours of the haze: away from the sun and around it. */
export const HORIZON = 8;
export const SUN_HAZE = 12;
/** Metres of clear air, and the mist at the ground. */
export const HAZE = 7;
export const MIST = 11;

/** Writes the mean of some looks. `parts` say how much of each: their sum is 1. `sun`: where it stands, in radians. `floor`: height of the ground relative to the camera. */
export function writeLook(out: Float32Array, looks: readonly Look[], parts: ArrayLike<number>, { sun, floor }: { sun: { yaw: number; pitch: number }; floor: number }): void {
  out.fill(0);
  for (let i = 0; i < looks.length; i++) {
    const part = parts[i];
    if (part === 0) continue;
    const look = looks[i];
    out[EXPOSURE] += look.exposure * part;
    out[NIGHT] += look.night * part;
    for (let c = 0; c < 3; c++) {
      out[SHADE + c] += look.shade[c] * part;
      out[SHINE + c] += look.shine[c] * part;
    }
    out[DUST] += look.dust.reach * part;
    out[DUST + 1] += look.dust.size * part;
    out[DUST + 2] += look.dust.strong * part;
    out[DUST + 3] += look.dust.soft * part;
    out[SHADE + 3] += look.contrast * part;
    out[SHINE + 3] += look.richness * part;
    for (let k = 0; k < THIRDS.length; k++) {
      const color = look[THIRDS[k]];
      const o = 4 + k * 4;
      for (let c = 0; c < 3; c++) out[o + c] += color[c] * part;
      const last = LASTS[k];
      // Haze is mixed as thickness: 80 m and 300 m are far apart to the eye, 300 m and 520 m are not.
      if (last === 'haze') out[o + 3] += part / look.haze;
      else if (last) out[o + 3] += look[last] * part;
    }
  }
  const flat = Math.cos(sun.pitch);
  out[0] = -Math.sin(sun.yaw) * flat;
  out[1] = Math.sin(sun.pitch);
  out[2] = -Math.cos(sun.yaw) * flat;
  out[7] = 1 / out[7];
  out[19] = floor;
}
