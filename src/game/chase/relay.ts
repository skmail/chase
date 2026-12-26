import { isFirm } from '../world/forms.ts';
import { heightBeside } from '../world/land.ts';
import { smooth } from '../world/noise.ts';
import { obstacleOf } from '../world/obstacles.ts';
import { remembered } from '../world/worlds.ts';
import { carAside } from './drive.ts';

/**
 * Lions hunt together. After some hundred metres the one that hunts is tired: its mouth hangs open, it gets slower, goes aside and falls back.
 * The other one has followed them out of the picture. It comes from behind, past the camera, runs shoulder to shoulder with the tired one, and
 * takes over. The male hunts first, then the lioness, and so on. All is a function of the `lead`: the place at which the hunter of the story is.
 */
export type Hunter = 'lion' | 'lioness';

/** A relay is at every third obstacle, so many metres after it, where the gazelle is far ahead and nothing else happens. */
const EVERY = 3;
const AFTER = 62;
/** Metres of the fresh one: it follows so far `behind`, comes up over the last `comes` metres before a relay, where it is beside the tired one, and is on the line of the story from `takes` to `settles` after it. */
const FRESH = { behind: 30, comes: 92, takes: 4, settles: 34 };
/** The tired one loses speed from here on, for so many metres, and keeps this part of it. */
const TIRED = { from: 0, long: 60, left: 0.1 };
/** Metres after a relay at which the tired one begins to go aside and is there: `each` more for each metre that it goes. */
const YIELDS = { from: -8, to: 14, each: 3 };
/** Metres after a relay at which the tired one is long out of the picture. From there on it follows, and rests for its next turn. */
const GONE = 130;
/** Metres to the side at which the fresh one comes past the camera: the farthest place with firm and even ground. */
const PASSES_AT = [4.2, 3.7, 3.2] as const;
const EVEN = 1.2;
/** Metres by which the tired one goes aside, away from the fresh one: the first of these that is far enough from the lens, which it passes so many metres after the relay. */
const MAKES_WAY = [3.2, 5.6, 7.6, 9.6] as const;
const CLEAR = 3.1;
const PASSES = 40;

export interface Relay { s: number; /** Metres to the side to which the tired one goes. */ yields: number; /** Metres to the side at which the fresh one comes. */ beside: number }

const softly = (from: number, to: number, x: number): number => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

function isOpen(s: number, d: number): boolean {
  for (let at = s - 36; at <= s + FRESH.settles; at += 5) if (!isFirm(at, d) || Math.abs(heightBeside(at, d) - heightBeside(at, 0)) > EVEN) return false;
  return true;
}

const found = remembered<Relay>();
/** The relay with a number, from 0 on. */
export function relayOf(number: number): Relay {
  const known = found.get(number);
  if (known) return known;
  const s = obstacleOf(number * EVERY + 2).s + AFTER;
  // The camera is on one side: the fresh one comes past it on the other side.
  const free = carAside(s - 20) > 0 ? -1 : 1;
  const beside = PASSES_AT.map((d) => d * free).find((d) => isOpen(s, d)) ?? PASSES_AT[2] * free;
  const passed = carAside(s + PASSES);
  const yields = -free * (MAKES_WAY.find((d) => Math.abs(-free * d - passed) > CLEAR) ?? MAKES_WAY[3]);
  const relay = { s, beside, yields };
  found.set(number, relay);
  return relay;
}

/** The relay at which a hunter comes in, for the part of the chase around the lead: -1 is the start of the chase. */
function entryOf(hunter: Hunter, lead: number): number {
  let entry = hunter === 'lion' ? -1 : 0;
  // Its turn ends one relay after it came in.
  entry += 2 * Math.max(Math.floor((lead - relayOf(0).s) / (138 * EVERY * 2)) - 1, 0);
  while (lead > relayOf(entry + 1).s + GONE) entry += 2;
  return entry;
}

/** The part of the speed that is lost, summed up over the metres of the lead: how far the tired one is behind. */
function behind(lead: number): number {
  const u = Math.max(lead - TIRED.from, 0) / TIRED.long;
  const sum = u < 1 ? u ** 4 * (2.5 - 3 * u + u * u) : u - 0.5;
  return sum * TIRED.long * (1 - TIRED.left);
}

/** Where a hunter is on the way while the story has its hunter at `lead`. */
export function hunterAt(hunter: Hunter, lead: number): number {
  const entry = entryOf(hunter, lead);
  const follows = entry < 0 ? 0 : FRESH.behind * (1 - softly(relayOf(entry).s - FRESH.comes, relayOf(entry).s, lead));
  return lead - follows - behind(lead - relayOf(entry + 1).s);
}

/** How far the tired one has gone aside, 0 to 1. */
const leaves = ({ s, yields }: Relay, at: number): number => softly(s + YIELDS.from, s + YIELDS.to + Math.abs(yields) * YIELDS.each, at);

/** Metres that a hunter runs beside the line of the story, at its own place `s` of the way. */
export function asideOf(hunter: Hunter, lead: number, s: number): number {
  const entry = entryOf(hunter, lead);
  const next = relayOf(entry + 1);
  const comes = entry < 0 ? 0 : relayOf(entry).beside * (1 - softly(relayOf(entry).s + FRESH.takes, relayOf(entry).s + FRESH.settles, s));
  return comes + next.yields * leaves(next, s);
}

/** The part of the player's way that a hunter takes, 0 to 1: the one that comes in takes it over, and the one that is tired leaves it. */
export function heedsAt(hunter: Hunter, lead: number, s: number): number {
  const entry = entryOf(hunter, lead);
  const next = relayOf(entry + 1);
  const comes = entry < 0 ? 1 : softly(relayOf(entry).s + FRESH.takes, relayOf(entry).s + FRESH.settles, s);
  return comes * (1 - leaves(next, s));
}

/** How much a relay is shown, 0 to 1. The camera goes back and up for it, so that both lions are in the picture. */
export function relayView(lead: number): number {
  const { s } = relayOf(nearestTo(lead));
  return softly(s - 46, s - 10, lead) * (1 - softly(s + 14, s + 62, lead));
}
const nearestTo = (lead: number): number => Math.max(Math.round((lead - relayOf(0).s) / (138 * EVERY)), 0);

/**
 * The cub of the lioness runs after her in her turn. `behind`: metres to her, more and less all the time, because it falls back and catches up.
 * `beside`: metres on the side at which she came past the camera, so that she never hides it.
 */
export function cubAt(lead: number): { behind: number; beside: number } {
  return { behind: 1.75 + 0.6 * Math.sin(lead / 19) + 0.35 * Math.sin(lead / 7.7 + 1), beside: Math.sign(relayOf(entryOf('lioness', lead)).beside) * 1.5 };
}

/** How tired a hunter is, 0 to 1: it shows long before it gives up. */
export function wearyAt(hunter: Hunter, lead: number): number {
  const { s } = relayOf(entryOf(hunter, lead) + 1);
  return smooth(s - 150, s + 24, lead);
}

/** Ground that must be free of trunks: the way of the fresh one, past the camera. */
export function* clearedAt(from: number, to: number): Generator<{ s: number; d: number }> {
  for (let number = 0; relayOf(number).s < to + 80; number++) {
    const { s, beside } = relayOf(number);
    if (s < from - 60) continue;
    for (let at = s - 70; at < s + FRESH.settles; at += 2.5) yield { s: at, d: beside * (1 - softly(s + FRESH.takes, s + FRESH.settles, at)) };
  }
}
