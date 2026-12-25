/** Trunk, neck and head of a four-legged animal: cross sections from the numbers of its species and the settings of one animal. */
import { type Bump, clamp, mix, type Section, smooth, Spine, type V3, vec } from "./skin.ts";
import { SkullForm } from "./skull.ts";
import type { Animal, Both, Build, BumpRow, Species, Pair, Way } from "./species.ts";

const turned = (angle: number, length: number) => vec(Math.cos(angle) * length, Math.sin(angle) * length);
const bezier = (a: V3, b: V3, c: V3, d: V3, t: number) =>
  a.clone().multiplyScalar((1 - t) ** 3).addScaledVector(b, 3 * t * (1 - t) ** 2).addScaledVector(c, 3 * t * t * (1 - t)).addScaledVector(d, t ** 3);

const plain = (top: V3, bottom: V3, half: number, narrowTop: number, narrowBottom: number): Section => ({ top, bottom, side: vec(0, 0, 1), half, narrowTop, narrowBottom });

function trunkSections(species: Species, b: Build): Section[] {
  const [begins, isFull, stays, ends] = species.belly;
  const full = 0.88 + b.muscle * 0.24;
  return species.trunk.map(([x, top, bottom, half, narrowTop, narrowBottom], i) => {
    const middle = smooth(begins, isFull, i) * (1 - smooth(stays, ends, i));
    const sag = middle * b.age * 0.045;
    return plain(
      vec(x * b.bodyLength, heightOf(species, b, top - sag)),
      vec(x * b.bodyLength, heightOf(species, b, bottom - middle * (b.belly - 0.4) * 0.09)),
      half * (i < species.hips ? full : mix(1, full, 0.4)) * (1 + middle * (b.belly - 0.4) * 0.3) * mix(0.94, 1.06, clamp(b.chest - 0.5)),
      clamp(narrowTop + b.age * 0.25 - (b.muscle - 0.5) * 0.25, 0, 0.8),
      narrowBottom
    );
  });
}

/** Legs and chest have their own length, and the withers still come out at 1 after the scale. */
export const heightOf = ({ elbow }: Species, b: Build, y: number) => elbow * b.legLength + (y - elbow) * b.chest;

/** 1 for a neck that reaches down to the grass. */
const lowered = ({ neck }: Species, angle: number) => (neck.hangs === undefined ? 0 : smooth(neck.hangs, neck.angles[0], angle));

function neckAndHead(species: Species, b: Build, trunk: readonly Section[], angle: number, drop: number): Section[] {
  const { neck } = species;
  const withers = trunk.at(-1)!.top;
  const low = lowered(species, angle);
  const both = ([raised, down]: Both<number>) => mix(raised, down, low);
  const wayOf = ([times, more, down]: Way, length: number) => turned(mix(angle * times + more, down, low), length);
  const size = species.headLength * b.headSize;
  // An animal that eats grass lets the neck hang from the withers, and the head hangs upright from the neck.
  const hang = neck.reach[2] * b.neckLength;
  const fall = Math.min(withers.y - drop - 0.022 - size, hang * 0.92);
  const grazing = withers.clone().add(vec(Math.sqrt(Math.max(hang * hang - fall * fall, 0)), -fall));
  const lean = angle * neck.lean[0] + neck.lean[1];
  const poll = withers.clone().add(turned(lean, (neck.reach[0] + neck.reach[1] * smooth(0.45, -0.2, lean)) * b.neckLength)).lerp(grazing, low);
  const underOf = ([[x, y], [lowX, lowY]]: Both<Pair>) => vec(mix(x, lowX, low) * b.bodyLength, heightOf(species, b, mix(y, lowY, low)));
  const breast = underOf(neck.root.at(-1)!.under);
  const [deepest, highest, down] = neck.face;
  const face = mix(mix(deepest, highest, clamp((angle + 1.1) / 2.1)), down, low);
  const [axis, over] = [turned(face, 1), turned(face + Math.PI / 2, 1)];
  const deep = b.headSize;
  const onHead = (a: number, d: number) => poll.clone().addScaledVector(axis, a * size).addScaledVector(over, d * deep);
  const thick = b.neckThickness;
  const [[along, below], [lowAlong, lowBelow]] = neck.throat;
  const throat = onHead(mix(along, lowAlong, low), -mix(below, lowBelow, low) * mix(1, thick, 0.25));
  const reach = withers.distanceTo(poll);
  const crest = (t: number) =>
    bezier(withers, withers.clone().add(wayOf(neck.crest.from, reach * 0.35)), poll.clone().sub(wayOf(neck.crest.to, reach * 0.35)), poll, t)
      .addScaledVector(turned(mix(angle, -0.9, low) + Math.PI / 2, 1), Math.sin(Math.PI * t) * (thick - both(neck.crest.arch)) * 0.13);
  const span = breast.distanceTo(throat);
  const under = (t: number) =>
    bezier(breast, breast.clone().add(wayOf(neck.under.from, span * 0.3)), throat.clone().sub(wayOf(neck.under.to, span * 0.35)), throat, t)
      .addScaledVector(turned(mix(angle, -1.2, low) - Math.PI / 2, 1), Math.sin(Math.PI * t) * ((thick - 0.95) * 0.09 * (1 - low * 0.5) + low * 0.03));
  const wide = mix(1, thick, 0.8) * (0.9 + b.muscle * 0.2);
  return [
    ...neck.root.map((row) => plain(crest(row.crest), underOf(row.under), row.half * mix(1, wide, row.thick), row.narrowTop, row.narrowBottom)),
    ...neck.rows.map(([t, u, half, narrowTop, narrowBottom, share]) => plain(crest(t), under(u), half * mix(1, wide, share), narrowTop, narrowBottom)),
    ...species.head.map(([a, d, jaw, depth, half, narrowTop, narrowBottom]) => plain(onHead(a, d), onHead(jaw, -depth), half * deep, narrowTop, narrowBottom)),
  ];
}

export const middleOf = ({ top, bottom }: Section): V3 => top.clone().add(bottom).multiplyScalar(0.5);
/** Turns neck and head to the side, a little more with every section. */
function bend(sections: readonly Section[], turn: number, from: number, to: number): Section[] {
  let at = middleOf(sections[0]!);
  return sections.map((section, i) => {
    const angle = turn * smooth(from, to, i);
    const own = middleOf(section);
    if (i > 0) {
      const step = own.clone().sub(middleOf(sections[i - 1]!));
      at = at.clone().add(vec(step.x * Math.cos(angle), step.y, step.x * Math.sin(angle)));
    }
    const up = section.top.clone().sub(own);
    const across = vec(up.x * Math.cos(angle), up.y, up.x * Math.sin(angle));
    return { ...section, top: at.clone().add(across), bottom: at.clone().sub(across), side: vec(-Math.sin(angle), 0, Math.cos(angle)) };
  });
}

function bumpsOf({ bumps, ribs }: Species, b: Build): Bump[] {
  const bone = 1 + b.age * 1.5 - b.muscle * 0.4;
  const strength: Record<BumpRow[5], number> = { all: 1, muscle: 0.7 + b.muscle * 1.6, bone, head: b.headSize, headBone: bone * b.headSize };
  const list = bumps.map(([key, level, along, across, push, by]): Bump => ({ key, level, reach: [along, across], push: push * strength[by] }));
  // Ribs show through a thin side.
  const thin = clamp(b.age * 1.3 - b.belly * 0.5);
  if (thin > 0) for (let i = 0; i < ribs.count; i++) list.push({ key: ribs.first + i * ribs.gap, level: -0.05, reach: [0.11, 0.45], push: 0.008 * thin });
  return list;
}

export function shapeAnimal(species: Species, b: Build): Animal {
  const { neck, head } = species;
  const withers = species.trunk.length - 1;
  const poll = withers + neck.root.length + neck.rows.length;
  const keys = { withers, chest: withers + neck.root.length, poll, nose: poll + head.length };
  const scale = b.height / heightOf(species, b, 1);
  const drop = 0.03 * b.walk * b.walk * b.legLength;
  const trunk = trunkSections(species, b);
  const [lowest, level, highest] = neck.angles;
  let angle = b.neckRaise < 0.5 ? mix(lowest, level, b.neckRaise * 2) : mix(level, highest, b.neckRaise * 2 - 1);
  let front = neckAndHead(species, b, trunk, angle, drop);
  // The mouth reaches the grass and does not go into it.
  for (let i = 0; i < 60 && Math.min(...front.flatMap(({ top, bottom }) => [top.y, bottom.y])) < drop + 0.012 + (neck.clear ?? 0); i++) {
    angle += 0.03;
    front = neckAndHead(species, b, trunk, angle, drop);
  }
  const sections = bend([...trunk, ...front], b.headTurn * 1.15, withers + 1, poll + 2);
  const sized = sections.map((section) => ({ ...section, top: section.top.clone().multiplyScalar(scale), bottom: section.bottom.clone().multiplyScalar(scale), half: section.half * scale }));
  const headKey = (a: number) => {
    const next = head.findIndex(([at]) => at >= a);
    if (next <= 0) return poll + a / head[0]![0];
    const [from, to] = [head[next - 1]![0], head[next]![0]];
    return poll + next + (a - from) / (to - from);
  };
  const skull = species.skull ? new SkullForm(species.skull, head, species.headLength, sized, poll, b.headSize * scale) : null;
  const bones = bumpsOf(species, b).map((bump) => ({ ...bump, push: bump.push * scale }));
  return { species, build: b, scale, drop, skull, bent: lowered(species, angle), keys, headKey, spine: new Spine(sized, bones, skull ?? undefined) };
}
