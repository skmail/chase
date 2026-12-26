import type { LegStyle } from '../../engine/animation/leg.ts';

export type LegName = 'leftHind' | 'rightHind' | 'leftFront' | 'rightFront';
export const LEGS: readonly LegName[] = ['leftHind', 'rightHind', 'leftFront', 'rightFront'];

/** How an animal is built and how it gallops. Lengths in metres, angles in radians, and `phase` is a part of one stride. */
export interface Build {
  /** The middle of the trunk along the body: this point goes over the way. */
  middle: number;
  /** From the middle to the nose, and to the rump. */
  nose: number;
  rump: number;
  /** Metres of one stride. */
  stride: number;
  /** Half of the way of the body over a foot that stands. */
  stance: { front: number; hind: number };
  /** Part of a swing in which the foot gets the speed of the body, and loses it again before it lands. The leg stays stretched there. */
  snatch: number;
  /** The middle of the time on the ground of each foot. First the hind feet push, then a flight with a long body, then the front feet catch it. */
  beats: Record<LegName, number>;
  /** The middle of the flight with the long body. All leaps are in this place of the stride. */
  flight: number;
  /** A foot stands so far beside the middle of its own way, and so far ahead of its hip. */
  narrow: { front: number; hind: number };
  ahead: { front: number; hind: number };
  /** How high the feet come up between two steps. */
  lift: { front: number; hind: number };
  /** Radians by which the upper leg swings ahead of its foot: shoulder first, then elbow, and the paw comes last. */
  lead: { front: number; hind: number };
  /** The turn of the lifted foot: its toes hang behind. */
  curl: { front: number; hind: number };
  /** From the foot joint to the point where the toes leave the ground. */
  toe: { ahead: number; down: number };
  /** The heel comes up by this angle before the foot leaves the ground. */
  rollOff: number;
  /** The body runs lower than the object stands at rest, and swings up and down. */
  low: number;
  bob: number;
  /** Swing of the whole body, bend of the back at each of its two joints, and the little that the joints of the back give in the long flight. The back gets long because it straightens, never like rubber. */
  rock: number;
  coil: number;
  stretch: number;
  /** The shoulder blades slide along the chest and come up over a leg that carries. */
  blade: { slide: number; rise: number };
  neck: { low: number; head: number };
  tail: { lift: number; wave: number; curve: number };
  /** Part of the angle that a rider would lean in a turn, and the most of it. */
  lean: number;
  mostLean: number;
  /** A paw in a fast corner slides to the outside by at most so many metres. */
  skid: number;
  legs: { front: LegStyle; hind: LegStyle };
}

/** Heavy: low, with a back that coils like a spring. */
export const LION: Build = {
  middle: 0, nose: 1.27, rump: 0.75,
  stride: 4.6, stance: { front: 0.375, hind: 0.45 }, snatch: 0.063,
  beats: { leftHind: 0.06, rightHind: 0.18, rightFront: 0.52, leftFront: 0.65 }, flight: 0.355,
  narrow: { front: 0.075, hind: 0.085 }, ahead: { front: 0.03, hind: -0.06 },
  lift: { front: 0.334, hind: 0.254 }, lead: { front: 0.023, hind: 0.101 }, curl: { front: 1.25, hind: 1 },
  toe: { ahead: 0.13, down: 0.09 }, rollOff: 0.75,
  low: 0.17, bob: 0.035, rock: 0.1, coil: 0.44, stretch: 0,
  blade: { slide: 0.07, rise: 0.035 },
  neck: { low: -0.42, head: 0.1 }, tail: { lift: 0.35, wave: 0.16, curve: -0.02 },
  lean: 0.85, mostLean: 0.55, skid: 0.16,
  legs: { front: { bulge: 1, follow: 0.55, fold: 1.273 }, hind: { bulge: -1, follow: 0.75, fold: 2.0 } },
};

/** Smaller and lighter than the male, and faster on her feet. */
export const LIONESS: Build = {
  ...LION, lead: { front: 0.128, hind: 0.006 }, nose: 1.11, rump: 0.67, stride: 4.35,
  narrow: { front: 0.066, hind: 0.075 }, stance: { front: 0.345, hind: 0.411 }, snatch: 0.05, ahead: { front: 0.099, hind: -0.074 }, lift: { front: 0.34, hind: 0.149 }, toe: { ahead: 0.115, down: 0.079 }, low: 0.16, bob: 0.035, rock: 0.16, coil: 0.634,
  legs: { front: { bulge: 1, follow: 0.55, fold: 1.6 }, hind: { bulge: -1, follow: 0.75, fold: 1.76 } },
};

/** The same build in another size, in longer bounds for it: a small one must hurry. */
const sized = (build: Build, size: number, stride: number): Build => {
  const both = ({ front, hind }: { front: number; hind: number }) => ({ front: front * size, hind: hind * size });
  return {
    ...build, stride, middle: build.middle * size, nose: build.nose * size, rump: build.rump * size, low: build.low * size, bob: build.bob * size * 1.8, skid: 0,
    stance: both(build.stance), narrow: both(build.narrow), ahead: both(build.ahead), lift: both(build.lift), toe: { ahead: build.toe.ahead * size, down: build.toe.down * size }, blade: { slide: build.blade.slide * size, rise: build.blade.rise * size },
  };
};
/** It runs after its mother on short legs: more strides than hers, each with a hop. */
export const CUB: Build = sized({ ...LIONESS, rock: 0.24, neck: { low: -0.2, head: 0.05 }, tail: { lift: 0.75, wave: 0.3, curve: 0.05 } }, 0.4, 2.7);

/** Light: high bounds on thin straight legs, and an even back. */
export const GAZELLE: Build = {
  middle: -0.3, nose: 1.05, rump: 0.43,
  stride: 4.7, stance: { front: 0.344, hind: 0.406 }, snatch: 0.056,
  beats: { leftHind: 0.095, rightHind: 0.185, rightFront: 0.552, leftFront: 0.655 }, flight: 0.355,
  narrow: { front: 0.035, hind: 0.045 }, ahead: { front: 0.036, hind: -0.013 },
  lift: { front: 0.266, hind: 0.189 }, lead: { front: 0.185, hind: 0.127 }, curl: { front: 1.5, hind: 1.3 },
  toe: { ahead: 0.06, down: 0.097 }, rollOff: 0.8,
  low: 0.16, bob: 0.035, rock: 0.2, coil: 0.386, stretch: 0.006,
  blade: { slide: 0.03, rise: 0.012 },
  neck: { low: -0.12, head: 0.05 }, tail: { lift: 0.9, wave: 0.2, curve: 0.08 },
  lean: 1, mostLean: 0.75, skid: 0,
  legs: { front: { bulge: 1, follow: 0.6, fold: 1.466 }, hind: { bulge: -1, follow: 0.75, fold: 0.896 } },
};
