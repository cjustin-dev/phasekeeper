/** One piece of a phase. */
export type PartKind = 'set' | 'run' | 'color' | 'colorRun' | 'evenOdd';
export type Part = { kind: PartKind; n: number };
export type Phase = Part[];

/** A card left in hand: 1-12, Skip or Wild. */
export type Card = number | 'S' | 'W';

/** Every rule the app enforces. New settings go here, in OFFICIAL, and in the RULE_FIELDS list in rules.ts. */
export type Rules = {
  low: number; // cards 1-9
  high: number; // cards 10-12
  skip: number;
  wild: number;
  goOut: number; // points for the player who goes out
  onFail: 'repeat' | 'advance';
  winner: 'first' | 'lowest';
  skipsPlayed: number; // most skips one player can play in a round, 0 = no limit
  skipsTaken: number; // most times one player can be skipped in a round, 0 = no limit
  notes: string; // custom written rules
};

export type Seat = { profileId: string | null; name: string; color: string; graphic: string };

export type Entry = { cards: Card[]; typed: number | null; phased: boolean; out: boolean };
/** null = the player sat this round out (a tie replay). */
export type Round = { entries: (Entry | null)[] };
export type Skip = { round: number; from: number; to: number; cleared: boolean };
/** A by-hand change, applied after `round` finished rounds. Kept as a difference so it survives edits to earlier rounds. */
export type Adjustment = { round: number; player: number; score: number; phase: number; note: string };

export type Game = {
  id: string;
  startedAt: number;
  finishedAt: number | null;
  seats: Seat[];
  firstDealer: number;
  phases: Phase[];
  rules: Rules;
  rulesName: string;
  phasesName: string;
  rounds: Round[];
  mode: 'play' | 'score';
  current: { entry: Entry; done: boolean }[];
  skips: Skip[];
  adjustments: Adjustment[];
  /** Set when the table ends the game by hand. */
  declared: number[] | null;
};
