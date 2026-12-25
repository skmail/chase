/**
 * How water moves and what its corners say. Its relief is drawn twice, the second time larger, and each copy moves its own way. So it
 * never looks like a sheet that somebody pulls. V runs along the stream, so the UVs say for each place where the water goes.
 *
 * The corners have three numbers in the place of a tint. Red and green: how much light comes back from the bottom, 1 where there is no
 * depth and close to 0 where it is deep. Red also says how much one sees through. Blue: how much foam, 0 to 1. The drawing says where
 * its flecks are: the lighter it is than the colour of the surface, the sooner foam appears there.
 */
export interface Flow {
  /** Metres in a second along u and v, for the first copy with the flecks and for the second one. */
  along: readonly [number, number];
  across: readonly [number, number];
  foam: string;
}
/** Size of the second copy of the relief: smaller than 1 is larger waves. */
export const SECOND = 0.61;
/** How much of the sky water shows at a flat angle. It stays matte: a broad soft light, never a mirror. */
export const SHEEN = 0.72;
/** That sky: near the horizon, which water shows at a flat angle, and high up. */
export const HORIZON = [0.44, 0.52, 0.56] as const;
export const ZENITH = [0.17, 0.27, 0.34] as const;
/** What is left of the colour of the water where it is deep. Red goes first, so deep water is blue and green. */
export const DEEP = [0.12, 0.3, 0.34] as const;
/** And where it is shallow: a dark clear tone, because a pale one lies over the bed like milk. */
export const SHALLOW = [0.56, 0.74, 0.74] as const;

/**
 * Light that the waves gather into bright lines on a shallow bed. Each row is one wave: how often it fits in one picture along u and v,
 * and how fast it goes. The numbers are whole, so pieces of water that lie beside each other share their lines.
 */
export const RAYS = [[3, 2, 0.9], [-2, 3, -0.75], [1, -4, 0.6]] as const;
/** The same for the waves that bend those lines. */
export const BENDS = [[2, 1, 0.5], [-1, 2, -0.4]] as const;
/** How far they bend, how thin the lines are, and how strong. */
export const RAY = { bend: 0.9, thin: 11, strength: 0.27 } as const;
