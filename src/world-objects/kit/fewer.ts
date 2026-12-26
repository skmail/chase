/**
 * An object with only a share of its triangles. Forms keep their outline as long as they can, and what nobody misses goes first.
 * A tree or a bird with thousands of leaves or feathers loses whole ones, and the others grow, so that it stays as full.
 */
import * as MATHS from "../maths/index.ts";
import { FAR, fewestPieces, spread } from "./far.ts";
import { boundsOf, type Part } from "./mesh.ts";
import { hasPattern, isCut, MOST_PATCHED, patchesFor, patchesOf, Pattern } from "./patches.ts";
import { type Scraps, scrapsOf } from "./scraps.ts";
import { bodiesOf, bodyOf, shareOut, type Share } from "./seams.ts";
import { areaOf, isThin, simplifierOf, type Simplifier } from "./simplify.ts";
import type { Look } from "./slim.ts";
import { CORNER, weld, type Welded } from "./weld.ts";

/** With so many pieces nobody misses one of them. */
const MANY = 60;
/** So much larger than it was a leaf may become. */
const MOST_GROWN = 1.7;
/** A piece of more than this share of the object belongs to its outline: a tail feather, a branch of needles. */
const LARGE = 0.1;
/** How far each piece may change, in parts of the size of a middle one. */
const SIMPLER = [0.01, 0.03, 0.06, 0.12];
/** So much of its width a piece may change. */
const NARROW = 0.45;
/** The same for far away, and the largest share of the triangles that stems may have there. */
const [SIMPLEST, STEMS] = [[0.2, 0.35], 0.4];
/** Rather a third of the leaves in a good form than all of them without one. */
const FEWER_RATHER = 3;
/** So many times the last error stems may have there, one after the other. */
const LOOSER = [0.06, 0.12, 0.25, 0.5, 1, 2, 4];
/** The first step in parts of the size of the object, and how much coarser each next one is. */
const [FIRST, STEP] = [1 / 20_000, 1.45];
/** A wrong light on a corner is seen sooner than a corner that moved. In parts of the size, for a normal that turns by one. */
const LIGHT = 0.03;
/** Closed pieces below these sizes, in parts of the whole, get less error. */
const [SMALL, TINY] = [0.12, 0.04];
/** So far the surface of a cable or a bar may move, in parts of its thickness. Nobody misses the form of a bristle, thinner than this in metres. A wound cable is this many times longer than its box. */
const [BENT, THINNEST, WOUND] = [0.6, 0.002, 3];
/** The finest point of a pattern, in parts of the size. */
const POINT = 1 / 600;
/** So often it looks for a share that is below a limit. */
const TRIES = 4;
/** From here on nothing would be left of the form. */
const LAST = 1 / 9;
/** Where most triangles are in small sticks or in laid walls, no error brings the object under its limit. Then the rest keeps a form that is still closed. */
const [OUT_OF_REACH, STILL_WHOLE] = [1.15, 1 / 26];
/** Up to here an object looks as before: in parts of its size and, because a door is no larger on a long house, in metres. */
const [UNSEEN, UNSEEN_METRES] = [1 / 220, 0.2];
/** A change this small goes even when the object has room for it: less than a pixel when the object fills the screen, and from close by not more than these metres. */
const [IDLE, IDLE_METRES] = [1 / 700, 0.0025];
/** With fewer leaves or feathers than this share one sees what is behind them. */
const COVERED = 0.35;
/** A form that is too simple for the smallest feathers has lost them, and a head is bald. */
const NEARLY_ALL = 0.97;

type Lists = Pick<Part, "position" | "normal" | "uv" | "color" | "bones" | "weights" | "run" | "place">;
const WIDTHS = { position: 3, normal: 3, uv: 2, color: 3, bones: 4, weights: 4, run: 4, place: 4 } as const satisfies Record<keyof Lists, number>;

/** Together, in triangles. */
export const facesOf = (parts: readonly Part[]) => parts.reduce((sum, { position }) => sum + position.length / 9, 0);

/** The same, of some parts. */
const facesIn = (parts: readonly Part[], is: (i: number) => boolean) => parts.reduce((sum, { position }, i) => sum + (is(i) ? position.length / 9 : 0), 0);

/** The part with only these of its corners, three for each triangle. */
function picked<P extends Part>(part: P, corners: Uint32Array): P {
  const made: Record<string, Float32Array | Uint16Array> = {};
  for (const [name, width] of Object.entries(WIDTHS) as [keyof Lists, number][]) {
    const from = part[name];
    if (!from) continue;
    const to = new (from.constructor as Float32ArrayConstructor)(corners.length * width);
    for (let i = 0; i < corners.length; i++) for (let k = 0; k < width; k++) to[i * width + k] = from[corners[i]! * width + k]!;
    made[name] = to;
  }
  return { ...part, ...made };
}

/** The part with its share of the triangles of a body. */
function sideWith<P extends Part>(part: P, { source, corners: known }: Welded, { corners, strays }: Share): P {
  const made = picked(part, Uint32Array.from(corners, (corner) => source[corner]!));
  for (const { at, place } of strays) for (let k = 0; k < 3; k++) {
    made.position[at * 3 + k] = known[place * CORNER + k]!;
    made.normal[at * 3 + k] = known[place * CORNER + 3 + k]!;
  }
  return made;
}

/** Takes small pieces away and makes the others a little larger, so that together they cover nearly as much. Large ones stay as they are. */
function thinOut<P extends Part>(part: P, { place, source }: Welded, index: Uint32Array, { of, rank, size, count }: Scraps, share: number, large: number): P {
  const pieceOf = (at: number) => of[place[index[at]!]!]!;
  const kept: number[] = [];
  for (let i = 0; i < index.length; i += 3) if (size[pieceOf(i)]! > large || rank[pieceOf(i)]! < share) kept.push(i, i + 1, i + 2);
  const made = picked(part, Uint32Array.from(kept, (at) => source[index[at]!]!));
  const { position } = made;
  const grown = Math.min(share ** -0.45, MOST_GROWN);
  const [middle, uses] = [new Float32Array(count * 3), new Uint32Array(count)];
  const names = kept.map(pieceOf);
  for (const [i, name] of names.entries()) {
    uses[name]!++;
    for (let k = 0; k < 3; k++) middle[name * 3 + k]! += position[i * 3 + k]!;
  }
  for (const [i, name] of names.entries()) {
    if (size[name]! > large) continue;
    for (let k = 0; k < 3; k++) {
      const at = middle[name * 3 + k]! / uses[name]!;
      position[i * 3 + k] = at + (position[i * 3 + k]! - at) * grown;
    }
  }
  return made;
}

/** At most so many triangles of leaves, the simplest ones. */
function fewLeaves(part: Part, { mesh, scraps: { of, rank }, forms }: Pieces, triangles: number): Part {
  const { index, corners, place, source } = mesh;
  const form = forms.find((list) => list.length / 3 <= triangles * FEWER_RATHER) ?? forms.at(-1)!;
  const kept = fewestPieces(form, (at) => of[place[form[at]!]!]!, rank, triangles);
  const made = picked(part, Uint32Array.from(kept, (corner) => source[corner]!));
  spread(made.position, Array.from(kept, (corner) => of[place[corner]!]!), areaOf(index, corners) / (areaOf(kept, corners) || 1));
  return made;
}

/** Pieces of about one size. */
interface Group {
  /** Finest first. */
  levels: Uint32Array[];
  /** How much of the error of the whole object these may have. */
  strict: number;
}
interface Form {
  mesh: Welded;
  simplifier: Simplifier;
  groups: Group[];
  /** Where the corners of each surface begin, and the end. */
  starts: number[];
  seam: Uint8Array | null;
}
/** One surface of a form. */
interface Side {
  form: Form;
  /** Its number among them. */
  side: number;
  /** Corners of all its triangles. */
  all: number;
  /** Its tint has one that goes into a picture. */
  pattern: Pattern | null;
}
interface Pieces {
  mesh: Welded;
  scraps: Scraps;
  /** All pieces, each one simpler than on the level before. */
  forms: Uint32Array[];
}

const piecesIn = (index: Uint32Array, { place }: Welded, { of }: Scraps): number => new Set(Array.from(index, (corner) => of[place[corner]!]!)).size;

function simplerPieces(mesh: Welded, { size }: Scraps, errors: readonly number[] = SIMPLER, thin = NARROW): Uint32Array[] {
  const simplifier = simplifierOf(mesh);
  const middle = [...size].toSorted((a, b) => a - b)[size.length >> 1]!;
  // Both edges of a narrow lock of hair would fall together, and its drawing would turn.
  const wide = areaOf(mesh.index, mesh.corners) / (size.reduce((sum, own) => sum + own, 0) || 1);
  const forms = [mesh.index];
  for (const error of errors) forms.push(simplifier.to(forms.at(-1)!, Math.min(middle * error, wide * thin)));
  return forms;
}

/** How thick each bar or cable is, in metres: four times its volume over its area. A plate, such as a roof or a wall, would be far longer than it is if it were a bar of that thickness. Its two sides may both move, so it gets a quarter of that. */
function thicknessOf({ index, corners, place }: Welded, { of, count, size }: Scraps): Float32Array {
  const [volume, area, first] = [new Float64Array(count), new Float64Array(count), new Int32Array(count).fill(-1)];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * CORNER, index[i + 1]! * CORNER, index[i + 2]! * CORNER];
    const name = of[place[index[i]!]!]!;
    if (first[name]! < 0) first[name] = a;
    const from = first[name]!;
    const [px, py, pz] = [corners[a]! - corners[from]!, corners[a + 1]! - corners[from + 1]!, corners[a + 2]! - corners[from + 2]!];
    const [ux, uy, uz] = [corners[b]! - corners[a]!, corners[b + 1]! - corners[a + 1]!, corners[b + 2]! - corners[a + 2]!];
    const [vx, vy, vz] = [corners[c]! - corners[a]!, corners[c + 1]! - corners[a + 1]!, corners[c + 2]! - corners[a + 2]!];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    volume[name]! += (px * nx + py * ny + pz * nz) / 6;
    area[name]! += Math.hypot(nx, ny, nz) / 2;
  }
  return Float32Array.from({ length: count }, (_, i) => {
    const thick = (4 * Math.abs(volume[i]!)) / (area[i]! || 1);
    const long = Math.abs(volume[i]!) / (0.785 * thick * thick || 1);
    if (thick < THINNEST) return Infinity;
    return long > size[i]! * WOUND ? thick / 4 : thick;
  });
}

/**
 * An eye or a screw has its own small form, and an error that nobody sees on the body would destroy it. The same is true for a
 * cable: it is long, but it may not move by more than a part of its thickness.
 */
function groupsOf(mesh: Welded, whole: number): Group[] {
  const scraps = scrapsOf(mesh);
  const { of, size } = scraps;
  const thick = thicknessOf(mesh, scraps);
  const { index, place } = mesh;
  const most = Math.min(whole * UNSEEN, UNSEEN_METRES);
  const strictOf = (name: number) => {
    const small = size[name]! > whole * SMALL ? 1 : size[name]! > whole * TINY ? SMALL * 3 : TINY * 3;
    // Steps of two keep the number of groups small.
    const slim = 2 ** Math.floor(Math.log2((thick[name]! * BENT) / most));
    return Math.min(small, Math.max(slim, TINY));
  };
  const lists = new Map<number, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const strict = strictOf(of[place[index[i]!]!]!);
    if (!lists.has(strict)) lists.set(strict, []);
    lists.get(strict)!.push(index[i]!, index[i + 1]!, index[i + 2]!);
  }
  return [...lists].map(([strict, list]) => ({ levels: [Uint32Array.from(list)], strict }));
}

/** Makes the object lighter by any share. What it finds out for one share it keeps for the next one, so a slider can move. */
export class Fewer {
  private readonly parts: readonly Part[];
  private readonly kinds: (Side | Pieces | null)[];
  /** All leaves for far away, also where there are only a few. */
  private readonly leaves: () => (Pieces | null)[];
  private readonly forms: Form[] = [];
  /** How far each level may be from the form, in metres. */
  private readonly errors = [0];
  private readonly size: number;

  /** With `canPatch` patterns go into a picture. A style that paints its own light into the corners cannot have that. */
  constructor(parts: readonly Part[], looks: readonly Look[], canPatch = false) {
    this.parts = parts;
    this.size = boundsOf([...parts]).getSize(new MATHS.Vector3()).length();
    const solid: { part: number; mesh: Welded; isPatched: boolean }[] = [];
    this.kinds = parts.map((part, i) => {
      // A laid wall is a few large faces already, and each of its corners knows its place in the wall.
      if (part.run || looks[i]!.exact) return null;
      const mesh = weld(part);
      if (mesh.index.length === 0) return null;
      const { isSolid, bothSides, isGlass, glows = false } = looks[i]!;
      // Leaves and feathers have two sides. Panes, slats and window bars are open at their ends too, but nobody may take one away.
      if (!isGlass && (!isSolid || (bothSides && isThin(mesh.index, mesh.place)))) {
        const scraps = scrapsOf(mesh);
        if (scraps.count >= MANY) return { mesh, scraps, forms: simplerPieces(mesh, scraps) };
      }
      if (!isSolid && !isGlass) return null;
      // A lit picture is painted into the corners, and has no light and shade that would hide a wrong one.
      if (glows && hasPattern(mesh)) return null;
      solid.push({ part: i, mesh, isPatched: canPatch && hasPattern(mesh) && !isCut(mesh) });
      return null;
    });
    let leaves: (Pieces | null)[] | undefined;
    this.leaves = () => (leaves ??= parts.map((part, i) => {
      const kind = this.kinds[i];
      if ((kind && "form" in kind) || looks[i]!.isSolid || looks[i]!.isGlass || part.position.length === 0) return null;
      const mesh = kind?.mesh ?? weld(part);
      const scraps = kind?.scraps ?? scrapsOf(mesh);
      return { mesh, scraps, forms: simplerPieces(mesh, scraps, [...SIMPLER, ...SIMPLEST], Infinity) };
    }));
    for (const together of bodiesOf(solid.map(({ mesh }) => mesh))) {
      const sides = together.map((i) => solid[i]!);
      const { mesh, starts, seam } = bodyOf(sides.map((side) => side.mesh));
      const form = { mesh, simplifier: simplifierOf(mesh, sides.some(({ isPatched }) => !isPatched), seam), groups: groupsOf(mesh, this.size), starts, seam };
      this.forms.push(form);
      for (const [k, side] of sides.entries()) {
        this.kinds[side.part] = { form, side: k, all: side.mesh.index.length, pattern: side.isPatched ? new Pattern(side.mesh) : null };
      }
    }
  }

  /** Somebody paints the patterns afterwards with `paintLater`. */
  isLater = false;

  private errorOf(level: number): number {
    return level === 0 ? 0 : this.size * FIRST * STEP ** (level - 1);
  }

  /** Coarser by one step. */
  private nextLevel(): void {
    // Each level begins at the one before it, so it only gets what the error may still grow.
    const error = this.errorOf(this.errors.length);
    for (const { groups, simplifier } of this.forms) {
      for (const { levels, strict } of groups) levels.push(simplifier.to(levels.at(-1)!, error * strict * (1 - 1 / STEP), 0, this.size * strict * LIGHT));
    }
    this.errors.push(error);
  }

  /** The same parts with at most so many triangles. A `gentle` one keeps more when its form would break. */
  within(most: number, gentle = false): Part[] {
    let share = most / facesOf(this.parts);
    let made = this.to(share, gentle);
    // Large leaves and laid walls stay whole, so the others have to give what these have too much.
    // A pattern has room for so many triangles, and without it they would show smeared stripes.
    const roomFor = (parts: readonly Part[]) => Math.min((most / facesOf(parts)) ** 1.5, ...parts.map((part, i) => (this.wearsPattern(part, i) ? MOST_PATCHED / (part.position.length / 9) : 1)));
    for (let i = 0; i < TRIES && roomFor(made) < 1; i++) {
      share *= 0.99 * roomFor(made);
      made = this.to(share, gentle);
    }
    if (most <= FAR && !gentle && facesOf(made) > most) return this.withPatterns(this.far(most, made));
    return this.withPatterns(facesOf(made) > most * OUT_OF_REACH ? this.to(most / facesOf(this.parts), gentle, STILL_WHOLE) : made);
  }

  /** Exactly within the limit, wherever leaves and stems can give enough. What a wall has is not touched. */
  private far(most: number, near: readonly Part[]): Part[] {
    const leaves = this.leaves();
    const isStem = (i: number) => Boolean(this.kinds[i] && "form" in this.kinds[i]!);
    const [stems, whole, all] = [facesIn(this.parts, isStem), facesIn(near, (i) => !isStem(i) && !leaves[i]), facesIn(this.parts, (i) => Boolean(leaves[i]))];
    const room = Math.max(most - whole, 0);
    const lighter = new Map(this.forms.map((form) => [form, shareOut(this.barest(form, Math.min((all > 0 ? room * STEMS : room) / Math.max(stems, 1), 1)), form.mesh, form.starts)]));
    const made = this.parts.map((part, i) => {
      const kind = this.kinds[i];
      if (!kind || !("form" in kind)) return near[i]!;
      return sideWith(part, kind.form.mesh, lighter.get(kind.form)![kind.side]!);
    });
    const forLeaves = most - whole - facesIn(made, isStem);
    return made.map((part, i) => {
      const kind = leaves[i];
      return kind ? fewLeaves(this.parts[i]!, kind, Math.max((forLeaves * this.parts[i]!.position.length) / 9 / all, 2)) : part;
    });
  }

  /** Each stalk and twig as simple as it can be, and the smallest ones go. */
  private barest({ groups, simplifier, mesh, seam }: Form, share: number): Uint32Array {
    let made = Uint32Array.from(groups.flatMap(({ levels }) => [...levels[0]!]));
    const most = Math.floor((made.length / 3) * share);
    for (const more of LOOSER) {
      if (made.length / 3 <= most) return made;
      const next = simplifier.to(made, this.size * LAST * more, most, 0, true);
      if (next.length < made.length) made = Uint32Array.from(next);
    }
    // A border between two surfaces is held, and a rock with a long one stays too heavy. From far away it may move a little: with more, a house gets a waist.
    if (seam && made.length / 3 > most) made = Uint32Array.from(simplifierOf(mesh, false).to(made, this.size * LAST * LOOSER[1]!, most, 0, true));
    // Then the pieces of which one sees the least go.
    const { of, count } = scrapsOf(mesh);
    const pieceOf = (at: number) => of[mesh.place[made[at]!]!]!;
    const seen = new Float32Array(count);
    for (let i = 0; i < made.length; i += 3) seen[pieceOf(i)]! -= areaOf(made.subarray(i, i + 3), mesh.corners);
    return fewestPieces(made, pieceOf, seen, most);
  }

  /** Paints the patterns. That takes longer than all the rest, so it comes last. */
  private withPatterns(made: Part[]): Part[] {
    return made.map((part, i) => {
      const pattern = this.wearsPattern(part, i);
      return pattern && part.position.length / 9 <= MOST_PATCHED ? { ...part, patches: (this.isLater ? patchesFor : patchesOf)(part, pattern, this.size * POINT) } : part;
    });
  }

  /** The pattern of a part that lost triangles. A whole one has its tints in its corners. */
  private wearsPattern(part: Part, i: number): Pattern | null {
    const kind = this.kinds[i];
    return kind && "pattern" in kind && part.position.length / 3 < kind.all ? kind.pattern : null;
  }

  /** The same parts with about this share of their triangles, 0 to 1, and with no larger error than `coarsest`, in parts of the size. */
  to(wish: number, gentle = false, coarsest = LAST): Part[] {
    const share = Math.min(wish, 1);
    if (share >= 1 && !gentle) return this.parts.map((part) => picked(part, Uint32Array.from({ length: part.position.length / 3 }, (_, i) => i)));
    const groups = this.forms.flatMap((form) => form.groups);
    const facesAt = (level: number) => groups.reduce((sum, { levels }) => sum + levels[level]!.length / 3, 0);
    const wanted = facesAt(0) * share;
    const last = (gentle ? Math.min(this.size * UNSEEN, UNSEEN_METRES) : this.size * coarsest) * STEP;
    const idle = gentle ? Math.min(this.size * IDLE, IDLE_METRES) : 0;
    let level = 0;
    while (groups.length > 0) {
      const next = this.errorOf(level + 1);
      if (next > idle && (facesAt(level) <= wanted || next > last)) break;
      if (this.errors.length === ++level) this.nextLevel();
    }
    // Between two levels: as many as are wanted, and not a jump.
    const [more, less] = [level > 0 ? facesAt(level - 1) : 0, facesAt(level)];
    const part = more > less && this.errorOf(level) > idle ? Math.min(Math.max((wanted - less) / (more - less), 0), 1) : 0;
    const lighter = new Map(this.forms.map((form) => [form, shareOut(this.between(form, level, part), form.mesh, form.starts)]));
    return this.parts.map((whole, i) => {
      const kind = this.kinds[i];
      if (!kind) return picked(whole, Uint32Array.from({ length: whole.position.length / 3 }, (_, k) => k));
      if ("scraps" in kind) {
        const { mesh, scraps, forms: simpler } = kind;
        const most = mesh.index.length * (gentle ? Math.max(share, COVERED) : share);
        const allowed = gentle ? simpler.filter((index) => piecesIn(index, mesh, scraps) >= scraps.count * NEARLY_ALL) : simpler;
        const form = allowed.find((index) => index.length <= most) ?? allowed.at(-1)!;
        return thinOut(whole, mesh, form, scraps, Math.min(most / form.length, 1), this.size * LARGE);
      }
      return sideWith(whole, kind.form.mesh, lighter.get(kind.form)![kind.side]!);
    });
  }

  /** The corners of a form between the level before this one and this one. */
  private between({ groups, simplifier }: Form, level: number, part: number): number[] {
    return groups.flatMap(({ levels, strict }) => {
      const [fine, coarse] = [levels[Math.max(level - 1, 0)]!, levels[level]!];
      const least = Math.round((coarse.length + (fine.length - coarse.length) * part) / 3);
      return [...(part > 0.03 && fine.length > coarse.length ? simplifier.to(fine, this.size * strict * LAST, least, this.size * strict * LIGHT) : coarse)];
    });
  }
}
