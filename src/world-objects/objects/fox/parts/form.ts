/** The body of a fox in numbers, in parts of the height of its withers: lighter and longer than a wolf. Measured on a cross fox that stands exactly from the side and on two red foxes that walk. */
import { Quaternion } from "../../../maths/index.ts";
import { type FootShape, mix, type Move, rest, smooth, type Species } from "../../../kit/animal.ts";
import { CANINE, canineMoves } from "../../../kit/creature.ts";

/** One centimetre of a red fox. Its head is built in real centimetres: x ahead from the front of the eyes, y up. */
export const FOX_CM = 1 / 34;
/** The poll in the same centimetres. */
export const FOX_POLL = [-9.3, 4.4] as const;
/** How large a face is against that of a wolf. */
export const FOX_FACE = 0.6;
/** The trunk of a wolf of this length is as long as that of a fox. */
export const FOX_LONG = 1.1;

/** The outline of the head from the side: x, top, bottom, half width. It gives the axes and the bones. The clay itself is in head.ts. */
const OUTLINE = [
  [-8.6, 4.6, -4.6, 3.7],
  [-6.4, 4.9, -5.6, 4.2],
  [-4.2, 4.7, -5.8, 4.1],
  [-2, 3.5, -5.6, 3.3],
  [0.3, 1.5, -5.6, 2.5],
  [2.6, -0.5, -5.6, 1.8],
  [4.6, -1.9, -5.5, 1.4],
  [6.3, -2.8, -4.6, 1],
] as const;
const LONG = 16.2;

/** The same movement with every bone going only a part of its way. The head of a fox is large against its neck, and would tear the skin of the throat. */
const gentler = (move: Move, share: number): Move => (animal, legs, bones) => {
  const clip = move(animal, legs, bones);
  const turns = new Float32Array(clip.turns.length);
  for (let i = 0; i < turns.length; i += 4) new Quaternion().slerp(new Quaternion().fromArray(clip.turns, i), share).toArray(turns, i);
  return { ...clip, turns, shifts: clip.shifts.map((shift) => shift * share) };
};

export interface Form {
  /** Half the brush at its thickest. */
  brush: number;
  legThickness: number;
  neckRaise: number;
}

export function foxOf({ brush, legThickness, neckRaise }: Form): Species {
  const { neck, front, hind, tail } = CANINE;
  const moves = canineMoves({ neck: 0.3, brush: 0.16 });
  const foot: FootShape = { ...front.foot, toe: [front.foot.toe[0] * mix(1, legThickness, 0.5), front.foot.toe[1]] };
  return {
    ...CANINE,
    moves: { ...moves, "Look around": gentler(moves["Look around"]!, mix(0.3, 0.55, smooth(0.2, 0.7, neckRaise))), Sit: rest({ seconds: 6, pitch: 0.48, sink: 0.05, thigh: 0.74, flat: 0 }) },
    tail: { ...tail, thick: brush + 0.025 },
    front: { ...front, foot },
    hind: { ...hind, foot },
    // A straight back, and a light belly high over thin legs.
    trunk: [
      [-0.545, 0.77, 0.67, 0.042, 0.1, 0.1],
      [-0.534, 0.84, 0.62, 0.072, 0.35, 0.1],
      [-0.503, 0.885, 0.592, 0.093, 0.42, 0.1],
      [-0.42, 0.945, 0.588, 0.108, 0.36, 0.15],
      [-0.31, 0.977, 0.6, 0.112, 0.28, 0.28],
      [-0.19, 0.992, 0.597, 0.113, 0.3, 0.32],
      [-0.055, 0.997, 0.582, 0.119, 0.34, 0.34],
      [0.075, 0.997, 0.553, 0.122, 0.38, 0.4],
      [0.185, 0.999, 0.533, 0.116, 0.48, 0.45],
      [0.28, 1, 0.522, 0.105, 0.6, 0.48],
    ],
    neck: {
      ...neck,
      // The head hangs a little less than that of a wolf.
      face: [-0.3, -0.08, -1.05],
      root: [
        { crest: 0.08, under: [[0.4, 0.512], [0.38, 0.5]], half: 0.112, narrowTop: 0.58, narrowBottom: 0.42, thick: 0 },
        { crest: 0.17, under: [[0.505, 0.56], [0.475, 0.53]], half: 0.107, narrowTop: 0.52, narrowBottom: 0.45, thick: 0 },
        { crest: 0.28, under: [[0.59, 0.652], [0.545, 0.595]], half: 0.101, narrowTop: 0.46, narrowBottom: 0.5, thick: 0.5 },
      ],
    },
    head: OUTLINE.map(([x, top, bottom, half]) => [(x - FOX_POLL[0]) / LONG, (top - FOX_POLL[1]) * FOX_CM, (x - FOX_POLL[0]) / LONG, (FOX_POLL[1] - bottom) * FOX_CM, half * FOX_CM, 0.2, 0.2] as const),
    headLength: LONG * FOX_CM,
  };
}
