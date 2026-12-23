import type { Card, Entry, Rules } from './types';

export const OFFICIAL: Rules = {
  low: 5, high: 10, skip: 15, wild: 25, goOut: 0,
  onFail: 'repeat', winner: 'first', skipsPlayed: 0, skipsTaken: 0, notes: '',
};

type Num = { key: 'low' | 'high' | 'skip' | 'wild' | 'goOut' | 'skipsPlayed' | 'skipsTaken'; label: string; kind: 'number'; min: number; max: number; step: number; zero?: string };
type Pick = { key: 'onFail' | 'winner'; label: string; kind: 'pick'; options: [string, string][] };

/** Drives the house rules form and the rules panel, so a new setting is one line here. */
export const RULE_FIELDS: (Num | Pick)[] = [
  { key: 'low', label: 'Cards 1 to 9', kind: 'number', min: 0, max: 100, step: 5 },
  { key: 'high', label: 'Cards 10 to 12', kind: 'number', min: 0, max: 100, step: 5 },
  { key: 'skip', label: 'Skip card', kind: 'number', min: 0, max: 100, step: 5 },
  { key: 'wild', label: 'Wild card', kind: 'number', min: 0, max: 100, step: 5 },
  { key: 'goOut', label: 'Points for going out', kind: 'number', min: -100, max: 100, step: 5 },
  { key: 'onFail', label: 'If you miss your phase', kind: 'pick', options: [['repeat', 'Try it again'], ['advance', 'Move on anyway']] },
  { key: 'winner', label: 'Who wins', kind: 'pick', options: [['first', 'First to finish the last phase'], ['lowest', 'Lowest score when someone finishes']] },
  { key: 'skipsPlayed', label: 'Skips a player can play each round', kind: 'number', min: 0, max: 10, step: 1, zero: 'No limit' },
  { key: 'skipsTaken', label: 'Times a player can be skipped each round', kind: 'number', min: 0, max: 10, step: 1, zero: 'No limit' },
];

export const cardPoints = (c: Card, r: Rules) => (c === 'S' ? r.skip : c === 'W' ? r.wild : c < 10 ? r.low : r.high);

export const entryPoints = (e: Entry, r: Rules) =>
  e.out ? r.goOut : e.typed ?? e.cards.reduce<number>((a, c) => a + cardPoints(c, r), 0);

/** Fills in settings a saved preset or game predates. */
export const withDefaults = (r: Partial<Rules>): Rules => ({ ...OFFICIAL, ...r });
