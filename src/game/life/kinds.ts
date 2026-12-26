import type { ObjectId } from '../objects/catalogue.ts';
import type { WorldName } from '../world/worlds.ts';

/** How one kind of animal lives. The names are moves of its object. */
export interface Species {
  id: ObjectId;
  /** What it does while nothing comes near. A walk goes over the ground, all others stay in their place. */
  calm: readonly string[];
  walk: string | null;
  alert: string;
  flee: string;
  /** How much faster than its form the flight is played. The way over the ground grows with it, so no foot slides. */
  pace: number;
  /** Metres that it keeps to its neighbours, and the radius of its body for trees and rocks. */
  apart: number;
  body: number;
  /** Metres up for each metre of the flight: only for birds. */
  climb: number;
  /** Metres for each turn of the flight move, when the library gives it no speed. */
  stride?: number;
}

const DEER = { calm: ['Graze', 'Graze', 'Look around', 'Walk'], walk: 'Walk', alert: 'Look around', flee: 'Leap', apart: 2.1, body: 0.45, climb: 0 } as const;
const WADER = { calm: ['Strike', 'Idle', 'Look around'], walk: null, alert: 'Look around', flee: 'Fly', apart: 1.3, body: 0.3 } as const;
const ZEBRA = { ...DEER, flee: 'Gallop', apart: 2.3, body: 0.5 } as const;
/** It never flees, see family.ts. */
const ELEPHANT = { calm: ['Drink'], walk: 'Walk', alert: 'Raise trunk', flee: 'Walk', pace: 1, apart: 4, body: 1.4, climb: 0 } as const;

export const SPECIES = [
  { id: 'stag', ...DEER, pace: 1.6 },
  { id: 'hind', ...DEER, pace: 1.7 },
  { id: 'fawn', ...DEER, pace: 1.9, apart: 1.2, body: 0.25 },
  { id: 'fallow', ...DEER, pace: 1.75 },
  { id: 'hare', calm: ['Graze', 'Graze', 'Alert'], walk: null, alert: 'Alert', flee: 'Run', pace: 2.6, apart: 1.1, body: 0.15, climb: 0 },
  { id: 'fox', calm: ['Look around', 'Walk'], walk: 'Walk', alert: 'Look around', flee: 'Run', pace: 2, apart: 1.5, body: 0.2, climb: 0 },
  { id: 'crow', calm: ['Peck', 'Peck', 'Idle'], walk: null, alert: 'Idle', flee: 'Fly', pace: 0.95, apart: 0.7, body: 0.15, climb: 0.55 },
  { id: 'zebra', ...ZEBRA, pace: 1.35 },
  { id: 'zebra-foal', ...ZEBRA, pace: 1.5, apart: 1.4, body: 0.3 },
  { id: 'eagle', calm: ['Soar'], walk: null, alert: 'Soar', flee: 'Soar', pace: 1, apart: 6, body: 1, climb: 0 },
  { id: 'duck', calm: ['Swim', 'Swim', 'Dabble', 'Look around'], walk: null, alert: 'Look around', flee: 'Flap', pace: 1, apart: 0.8, body: 0.2, climb: 0.42, stride: 9 },
  { id: 'egret', ...WADER, pace: 0.95, climb: 0.2 },
  { id: 'heron', ...WADER, pace: 0.88, climb: 0.17 },
  { id: 'elephant', ...ELEPHANT },
  { id: 'elephant-bull', ...ELEPHANT },
  { id: 'elephant-calf', ...ELEPHANT, body: 0.8 },
  { id: 'frog', calm: ['Idle'], walk: null, alert: 'Idle', flee: 'Hop', pace: 1.8, apart: 0.5, body: 0.1, climb: 0 },
] as const satisfies readonly Species[];

export type SpeciesId = (typeof SPECIES)[number]['id'];

/** Who comes together. `who` gives the least and the most of each species. */
export interface Band {
  name: string;
  chance: number;
  who: readonly (readonly [SpeciesId, number, number])[];
  /** Metres from the way to the middle of the group. */
  beside: readonly [number, number];
  /** Metres of the way before the group at which it flees. */
  shy: number;
  size: readonly [number, number];
  /** `water` floats on pools, `shallows` stands in them, `air` circles so many metres over the ground. */
  on: 'ground' | 'water' | 'shallows' | 'air';
  high?: number;
}

const HARES: Band = { name: 'hares', chance: 0.2, who: [['hare', 2, 4]], beside: [7, 10], shy: 22, size: [1.05, 1.3], on: 'ground' };
const FOX: Band = { name: 'fox', chance: 0.15, who: [['fox', 1, 1]], beside: [8, 11], shy: 24, size: [1.05, 1.15], on: 'ground' };
const CROWS: Band = { name: 'crows', chance: 0.25, who: [['crow', 6, 11]], beside: [7.5, 10], shy: 25, size: [1.05, 1.25], on: 'ground' };
const MIXED: Band = { name: 'mixed deer', chance: 0.35, who: [['stag', 1, 1], ['hind', 3, 5], ['fawn', 1, 2], ['fallow', 1, 2]], beside: [7.6, 8.8], shy: 25, size: [0.94, 1.05], on: 'ground' };
const HINDS: Band = { name: 'hinds', chance: 0.25, who: [['hind', 3, 4], ['fawn', 1, 2]], beside: [7.4, 8.6], shy: 25, size: [0.94, 1.05], on: 'ground' };

/** The bands of each world. The chances of one world add up to at most 1. */
export const BANDS: Record<WorldName, readonly Band[]> = {
  forest: [MIXED, HINDS, CROWS, { ...HARES, chance: 0.08 }, { ...FOX, chance: 0.07 }],
  grassland: [
    { name: 'zebras', chance: 0.65, who: [['zebra', 5, 9], ['zebra-foal', 1, 2]], beside: [8, 12], shy: 27, size: [1.06, 1.18], on: 'ground' },
    { ...CROWS, chance: 0.2 },
  ],
  canyon: [{ ...HARES, chance: 0.4, who: [['hare', 3, 5]], beside: [6.5, 8] }, { ...CROWS, chance: 0.6, beside: [7, 9] }],
  marsh: [
    { name: 'herons', chance: 0.45, who: [['egret', 16, 24], ['heron', 2, 4]], beside: [5.5, 8.5], shy: 17, size: [1.15, 1.4], on: 'shallows' },
    { name: 'ducks', chance: 0.4, who: [['duck', 14, 24]], beside: [6.5, 12], shy: 20, size: [1.25, 1.5], on: 'water' },
    { name: 'frogs', chance: 0.15, who: [['frog', 3, 5]], beside: [6, 8], shy: 14, size: [1, 1.3], on: 'ground' },
  ],
  twilight: [{ ...MIXED, chance: 0.4 }, { ...HINDS, chance: 0.25 }, { ...FOX, chance: 0.25 }],
};

/** Who circles over a world. */
export const SKY: Partial<Record<WorldName, Band>> = {
  grassland: { name: 'eagle', chance: 0.7, who: [['eagle', 1, 1]], beside: [10, 24], shy: 0, size: [1.35, 1.5], on: 'air', high: 17 },
  canyon: { name: 'eagles', chance: 1, who: [['eagle', 2, 3]], beside: [0, 2], shy: 0, size: [1.4, 1.6], on: 'air', high: 19 },
};
