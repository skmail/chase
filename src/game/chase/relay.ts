import { isFirm } from '../world/forms.ts';
import { heightBeside } from '../world/land.ts';
import { smooth } from '../world/noise.ts';
import { obstacleOf } from '../world/obstacles.ts';
import { carAside } from './drive.ts';

/**
 * Lions hunt together. After some hundred metres the one that hunts is tired: its mouth hangs open, it gets slower, goes aside and falls back.
 * At the same place another one lies beside the way, breaks out when the gazelle comes, and takes over. The male hunts first, then the lioness,
 * and so on. All is a function of the `lead`: the place at which the hunter of the story is.
 */
export type Hunter = 'lion' | 'lioness';

/** A relay is at every third obstacle, so many metres after it, where the gazelle is far ahead and nothing else happens. */
const EVERY = 3;
const AFTER = 22;
/** Metres of the lead around a relay: the new one waits `ahead` of it, breaks out at `starts`, is in the lead at `joins`, and has come over to the line of the story at `settles`. */
const FRESH = { ahead: 15, starts: 2, joins: 35, settles: 56 };
/** The tired one loses speed from here on, for so many metres, and keeps this part of it. */
const TIRED = { from: 14, long: 80, left: 0.1 };
/** Metres after a relay at which the tired one begins to go aside and is there: `each` more for each metre that it goes. The new one is out of its hiding place by then: for a moment both run side by side, and one lion is always in the picture. */
const YIELDS = { from: 4, to: 24, each: 3 };
/** Metres after a relay at which the tired one is long out of the picture. It goes ahead and waits at the next place. */
const GONE = 130;
/** Metres beside the way at which the new one waits: the farthest place with firm and even ground. */
const WAITS = [10, 8, 6] as const;
const EVEN = 1.6;
/** Metres by which the tired one goes aside, away from the new one: the first of these that is far enough from the lens, which it passes so many metres after the relay. */
const MAKES_WAY = [3.2, 5.6, 7.6, 9.6] as const;
const CLEAR = 3.1;
const PASSES = 50;

export interface Relay { s: number; /** Metres to the side to which the tired one goes. */ yields: number; /** Metres to the side at which the new one waits. */ waits: number }

const softly = (from: number, to: number, x: number): number => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

function isOpen(s: number, d: number): boolean {
  for (let ahead = 0; ahead <= FRESH.settles - FRESH.ahead; ahead += 5) {
    const out = d * (1 - softly(1, FRESH.settles - FRESH.ahead, ahead));
    if (Math.abs(out) > 3 && (!isFirm(s + ahead, out) || Math.abs(heightBeside(s + ahead, out) - heightBeside(s + ahead, 0)) > EVEN)) return false;
  }
  return true;
}

const found = new Map<number, Relay>();
/** The relay with a number, from 0 on. */
export function relayOf(number: number): Relay {
  const known = found.get(number);
  if (known) return known;
  const s = obstacleOf(number * EVERY + 2).s + AFTER;
  // The camera sees more of the side away from it.
  const lens = carAside(s + 25);
  const seen = lens > 0 ? -1 : 1;
  const places = WAITS.flatMap((d) => [d * seen, -d * seen]);
  const waits = places.find((d) => isOpen(s + FRESH.ahead, d)) ?? WAITS[2] * seen;
  const passed = carAside(s + PASSES);
  const yields = -Math.sign(waits) * (MAKES_WAY.find((d) => Math.abs(-Math.sign(waits) * d - passed) > CLEAR) ?? MAKES_WAY[3]);
  const relay = { s, waits, yields };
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
  if (entry >= 0) {
    const { s } = relayOf(entry);
    const waits = s + FRESH.ahead;
    const joins = s + FRESH.joins;
    if (lead < s + FRESH.starts) return waits;
    if (lead < joins) {
      const long = FRESH.joins - FRESH.starts;
      const u = (lead - s - FRESH.starts) / long;
      // From rest to the full speed of the lead, without a push at both ends.
      return waits + (joins - waits) * (10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5) + long * (-4 * u ** 3 + 7 * u ** 4 - 3 * u ** 5);
    }
  }
  return lead - behind(lead - relayOf(entry + 1).s);
}

/** How far the tired one has gone aside, 0 to 1. */
const leaves = ({ s, yields }: Relay, at: number): number => softly(s + YIELDS.from, s + YIELDS.to + Math.abs(yields) * YIELDS.each, at);

/** Metres that a hunter runs beside the line of the story, at its own place `s` of the way. */
export function asideOf(hunter: Hunter, lead: number, s: number): number {
  const entry = entryOf(hunter, lead);
  const next = relayOf(entry + 1);
  const comes = entry < 0 ? 0 : relayOf(entry).waits * (1 - softly(relayOf(entry).s + FRESH.ahead + 1, relayOf(entry).s + FRESH.settles, s));
  return comes + next.yields * leaves(next, s);
}

/** The part of the player's way that a hunter takes, 0 to 1: the one that comes in takes it over, and the one that is tired leaves it. */
export function heedsAt(hunter: Hunter, lead: number, s: number): number {
  const entry = entryOf(hunter, lead);
  const next = relayOf(entry + 1);
  const comes = entry < 0 ? 1 : softly(relayOf(entry).s + FRESH.ahead + 1, relayOf(entry).s + FRESH.settles, s);
  return comes * (1 - leaves(next, s));
}

/** How much a relay is shown, 0 to 1, and to which side the fresh one lies. The camera goes back and up for it, so that both lions are in the picture. */
export function relayView(lead: number): number {
  const { s, waits } = relayOf(nearestTo(lead));
  return Math.sign(waits) * softly(s - 48, s - 4, lead) * (1 - softly(s + 28, s + 74, lead));
}
const nearestTo = (lead: number): number => Math.max(Math.round((lead - relayOf(0).s) / (138 * EVERY)), 0);

/** How tired a hunter is, 0 to 1: it shows long before it gives up. */
export function wearyAt(hunter: Hunter, lead: number): number {
  const { s } = relayOf(entryOf(hunter, lead) + 1);
  return smooth(s - 150, s + 24, lead);
}

/** Ground that must be free of trunks: the way of the new one out of its hiding place. */
export function* clearedAt(from: number, to: number): Generator<{ s: number; d: number }> {
  for (let number = 0; relayOf(number).s < to + 60; number++) {
    const { s, waits } = relayOf(number);
    if (s < from - 60) continue;
    for (let ahead = -1; ahead < FRESH.settles - FRESH.ahead; ahead += 2.5) yield { s: s + FRESH.ahead + ahead, d: waits * (1 - softly(1, FRESH.settles - FRESH.ahead, ahead)) };
  }
}
