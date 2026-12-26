/** Finished objects as plain buffers for a page that draws with WebGPU and nothing else, see `src/webgpu/draw.ts`. */
import { Color } from "../maths/index.ts";
import { presetValues, type BuildOptions, type ParamValue } from "./contract.ts";
import type { SurfaceInfo } from "./describe.ts";
import type { WorldObject } from "./library.ts";
import { SECOND } from "./flow.ts";
import { boundsOf, type Part } from "./mesh.ts";
import { gainOf } from "./patches.ts";
import { matricesAt, type Bone, type Rig } from "./rig.ts";
import type { Shape } from "./stylise.ts";
import { STYLES, THEMES } from "./styles.ts";

export interface RawWish {
  preset?: string;
  /** For a form that is packed afterwards, see src/webgpu/pack: the relief as heights in the place of normals, and the tints without rounding. */
  fine?: boolean;
  /** Textures come as sheets for the card of the game where that is possible, see sheets.ts. */
  here?: boolean;
}
export interface RawPart {
  name: string;
  doubleSided: boolean;
  /** How much one sees through it, 0 for everything that is not glass. */
  clear: number;
  /**
   * Only for water: how the two copies of its relief move (repeats in a second along u and v), its colour with the size of the second
   * copy, and the colour of the foam. The corners then say depth and foam, see `Flow` in flow.ts.
   */
  flow: number[] | null;
  /** Hair on cards: the alpha of the colour picture says where the hairs are, 0.2 in a hole and 1 on a hair. The edge is at 0.6. */
  strands: boolean;
  /** The strands are leaves: they cover the same area at each distance, and fur grows thicker. */
  leaves: boolean;
  /** Colour and strength of the tint, then saturation and lightness: the style and the theme. */
  tint: number[];
  look: number[];
  /** The name of its two pictures. It begins with their size. */
  mapsKey: string;
  /** Position, normal and uv as floats, colour as four bytes. 36 bytes for each vertex. */
  vertices: Uint8Array<ArrayBuffer>;
  indices: Uint32Array<ArrayBuffer>;
  /** Four bones and their weights, one byte each. Only with movements. */
  holds: Uint8Array<ArrayBuffer> | null;
  /** The place of each vertex in `pattern`, two numbers from 0 to 65535. */
  spots: Uint16Array<ArrayBuffer> | null;
  /** The pattern of the fine mesh for a light one, 512 x 512 pixels: the square root of half the tint. See patches.ts. */
  pattern: Uint8Array | null;
  /** Only with `fine`: the tints of the vertices, 0 to 1, where a half is white. Bytes are too few for a part with white and dark feathers. */
  tints: Float32Array<ArrayBuffer> | null;
}
export interface RawObject {
  parts: RawPart[];
  min: number[];
  max: number[];
  /** Movements one after the other: for each frame and each bone the three rows of its matrix. */
  rig: {
    boneCount: number;
    /** Each bone with its parent and the place where it turns, at rest. To mix two movements, turn each bone in its joint: a mean of two matrices makes a limb thin. */
    skeleton: Bone[];
    matrices: Float32Array<ArrayBuffer>;
    /** With `once`, hold the last frame, and never mix it with the first one. */
    moves: Record<string, { seconds: number; speed: number; frames: number; first: number; once?: boolean; phase?: boolean; seat?: { height: number; back: number } }>;
  } | null;
}

const STRIDE = 36;
const HOLDS = 8;
/** A flame is not solid. */
const FLAME = 0.4;

/** The settings of a preset with the changes, and a clear word about each name that is wrong. */
export function startValues(object: WorldObject, { preset }: RawWish, { values, options: { style, theme } }: { values: Record<string, ParamValue>; options: BuildOptions }): Record<string, ParamValue> {
  const first = preset ?? Object.keys(object.presets)[0]!;
  if (!object.presets[first]) throw new Error(`"${object.name}" has no preset "${first}". It has: ${Object.keys(object.presets).join(", ")}`);
  for (const key of Object.keys(values)) if (!object.params[key]) throw new Error(`"${object.name}" has no setting "${key}". It has: ${Object.keys(object.params).join(", ")}`);
  const plain = Object.entries(STYLES).filter(([, { light, outline, creases, texture }]) => light === "smooth" && outline === 0 && !creases && texture).map(([name]) => name);
  if (!plain.includes(style)) throw new Error(`The style "${style}" needs lines or its own light, and raw WebGPU does not have them. These work: ${plain.join(", ")}`);
  if (!THEMES[theme]) throw new Error(`There is no theme "${theme}". Themes: ${Object.keys(THEMES).join(", ")}`);
  return { ...presetValues(object, first), ...values };
}

/** Corners that are equal in everything become one vertex. */
function weld({ position, normal, uv, color, bones, weights, patches }: Part, metres: number, gain: number, fine: boolean): Pick<RawPart, "vertices" | "indices" | "holds" | "spots" | "tints"> {
  const count = position.length / 3;
  const [data, indices] = [new Uint8Array(count * STRIDE), new Uint32Array(count)];
  const [floats, holds, spots] = [new Float32Array(data.buffer), bones && weights ? new Uint8Array(count * HOLDS) : null, patches ? new Uint16Array(count * 2) : null];
  const tints = fine ? new Float32Array(count * 3) : null;
  const known = new Map<string, number>();
  let used = 0;
  for (let i = 0; i < count; i++) {
    const at = used * STRIDE;
    for (let k = 0; k < 3; k++) {
      floats[at / 4 + k] = position[i * 3 + k]!;
      floats[at / 4 + 3 + k] = normal[i * 3 + k]!;
      // Half the range of a byte is full colour, because a tint can also make things lighter.
      const tint = Math.min(Math.max(color[i * 3 + k]! / 2 / gain, 0), 1);
      data[at + 32 + k] = Math.round(tint * 255);
      if (tints) tints[used * 3 + k] = tint;
    }
    floats[at / 4 + 6] = uv[i * 2]! / metres;
    floats[at / 4 + 7] = uv[i * 2 + 1]! / metres;
    data[at + 35] = 255;
    if (holds) {
      const four = [0, 1, 2, 3].map((k) => Math.round(weights![i * 4 + k]! * 255));
      // The four bytes together are exactly 1, or the skin would shrink.
      four[four.indexOf(Math.max(...four))]! += 255 - four.reduce((sum, value) => sum + value, 0);
      holds.set([...bones!.subarray(i * 4, i * 4 + 4), ...four], used * HOLDS);
    }
    if (spots) {
      // Each triangle has its own place in the pattern, so no two corners are the same.
      for (let k = 0; k < 2; k++) spots[used * 2 + k] = Math.round(patches!.uv[i * 2 + k]! * 65535);
      indices[i] = used++;
      continue;
    }
    const key = String.fromCharCode(...data.subarray(at, at + STRIDE), ...(holds?.subarray(used * HOLDS, (used + 1) * HOLDS) ?? []));
    const same = known.get(key);
    if (same === undefined) known.set(key, used++);
    indices[i] = same ?? used - 1;
  }
  return { vertices: data.slice(0, used * STRIDE), indices, holds: holds && holds.slice(0, used * HOLDS), spots, tints: tints && tints.slice(0, used * 3) };
}

function framesOf(rig: Rig): NonNullable<RawObject["rig"]> {
  const boneCount = rig.bones.length;
  const clips = Object.entries(rig.clips);
  const matrices = new Float32Array(clips.reduce((sum, [, { frames }]) => sum + frames, 0) * boneCount * 12);
  const moves: NonNullable<RawObject["rig"]>["moves"] = {};
  let first = 0;
  for (const [name, clip] of clips) {
    moves[name] = { seconds: clip.seconds, speed: clip.speed, frames: clip.frames, first, ...(clip.once && { once: true }), ...(clip.phase && { phase: true }), ...(clip.seat && { seat: clip.seat }) };
    for (let f = 0; f < clip.frames; f++) {
      for (const [b, { elements: e }] of matricesAt(rig, clip, f).entries()) {
        const at = ((first + f) * boneCount + b) * 12;
        for (let row = 0; row < 3; row++) for (let column = 0; column < 4; column++) matrices[at + row * 4 + column] = e[column * 4 + row]!;
      }
    }
    first += clip.frames;
  }
  return { boneCount, skeleton: rig.bones.map(({ name, parent, at }) => ({ name, parent, at })), matrices, moves };
}

export function packed(shapes: readonly Shape[], surfaces: readonly SurfaceInfo[], rig: Rig | null, options: BuildOptions, fine = false): RawObject {
  const [{ color }, theme] = [STYLES[options.style], THEMES[options.theme]];
  // Two tints after each other are one: the colour in the middle, as strong as both together.
  const strength = 1 - (1 - theme.tintAmount) * (1 - color.tintAmount);
  const own = new Color(color.tint);
  const tint = strength === 0 ? own : new Color(theme.tint).multiplyScalar((theme.tintAmount * (1 - color.tintAmount)) / strength).add(own.multiplyScalar(color.tintAmount / strength));
  const { min, max } = boundsOf([...shapes]);
  return {
    min: min.toArray(), max: max.toArray(), rig: rig && framesOf(rig),
    parts: shapes.map((shape, i) => {
      const { name, metres, doubleSided, strands, clear, burns, mapsKey, flows, color: own } = surfaces[i]!;
      // The bytes hold a part of the tint, and the lightness of the surface brings the rest.
      const gain = flows ? 1 : (shape.patches?.gain ?? gainOf(shape.color));
      return {
        name, strands: strands !== false, leaves: strands === "leaves", doubleSided: strands !== false || doubleSided, clear: clear || (burns ? FLAME : 0), mapsKey: mapsKey!,
        flow: flows && [...[...flows.along, ...flows.across].map((speed) => speed / metres), ...new Color(own).toArray(), SECOND, ...new Color(flows.foam).toArray(), 0],
        tint: [tint.r / gain, tint.g / gain, tint.b / gain, strength], look: [color.saturation, color.lightness * gain],
        ...weld(shape, metres, gain, fine), pattern: shape.patches?.pixels ?? null,
      };
    }),
  };
}
