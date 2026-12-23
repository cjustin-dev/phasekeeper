import { entryPoints } from './rules';
import type { Adjustment, Entry, Game, Phase, Rules, Seat } from './types';

export type Cell = { playing: boolean; points: number; total: number; phase: number; phased: boolean; out: boolean };
export type Standing = {
  totals: number[];
  /** Index into game.phases; equal to phases.length once the player has finished them all. */
  phases: number[];
  /** Players in the current round. Everyone, except during a tie replay. */
  active: number[];
  tie: boolean;
  winners: number[] | null;
  leaders: number[];
  /** Cells for each round that counted. */
  history: Cell[][];
};

export const blankEntry = (): Entry => ({ cards: [], typed: null, phased: false, out: false });
const blankCurrent = (n: number) => Array.from({ length: n }, () => ({ entry: blankEntry(), done: false }));

export function newGame(o: { id: string; now: number; seats: Seat[]; firstDealer?: number; phases: Phase[]; rules: Rules; rulesName: string; phasesName: string }): Game {
  return {
    id: o.id, startedAt: o.now, finishedAt: null, seats: o.seats, firstDealer: o.firstDealer ?? 0,
    phases: o.phases, rules: o.rules, rulesName: o.rulesName, phasesName: o.phasesName,
    rounds: [], mode: 'play', current: blankCurrent(o.seats.length), skips: [], adjustments: [], declared: null,
  };
}

/** Everything on screen comes from here, recalculated from the rounds each time. That is what keeps undo and edits right. */
export function compute(g: Game): Standing {
  const n = g.seats.length;
  const last = g.phases.length;
  const totals = Array<number>(n).fill(0);
  const phases = Array<number>(n).fill(0);
  let active = totals.map((_, i) => i);
  let tie = false;
  let winners: number[] | null = null;
  const history: Cell[][] = [];

  const adjust = (after: number) => {
    for (const a of g.adjustments) {
      if (a.round !== after) continue;
      totals[a.player] += a.score;
      const p = phases[a.player];
      // By hand you can move anyone up to the last phase, but only finishing it for real ends the game.
      phases[a.player] = Math.max(0, Math.min(p + a.phase, Math.max(p, last - 1)));
    }
  };

  adjust(0);
  for (let r = 0; r < g.rounds.length && !winners; r++) {
    const row = g.rounds[r].entries;
    const cells: Cell[] = totals.map((_, i) => {
      const e = active.includes(i) ? row[i] : null;
      const phase = phases[i];
      if (!e) return { playing: false, points: 0, total: totals[i], phase, phased: false, out: false };
      const points = entryPoints(e, g.rules);
      totals[i] += points;
      if (e.phased || (g.rules.onFail === 'advance' && !tie)) phases[i] = Math.min(last, phase + 1);
      return { playing: true, points, total: totals[i], phase, phased: e.phased, out: e.out };
    });
    history.push(cells);
    adjust(r + 1);

    const finished = active.filter((i) => phases[i] >= last);
    if (finished.length) {
      const pool = g.rules.winner === 'lowest' && !tie ? active : finished;
      const low = Math.min(...pool.map((i) => totals[i]));
      const best = pool.filter((i) => totals[i] === low);
      if (best.length === 1) winners = best;
      else {
        tie = true;
        active = best;
        for (const i of best) phases[i] = last - 1;
      }
    }
  }
  if (g.declared) winners = g.declared;

  const started = g.rounds.length > 0 || g.adjustments.length > 0;
  const top = Math.max(...active.map((i) => phases[i]));
  const ahead = active.filter((i) => phases[i] === top);
  const low = Math.min(...ahead.map((i) => totals[i]));
  const leaders = winners ?? (started ? ahead.filter((i) => totals[i] === low) : []);
  return { totals, phases, active, tie, winners, leaders, history };
}

export const roundNumber = (g: Game) => g.rounds.length + 1;
export const dealer = (g: Game) => (g.firstDealer + g.rounds.length) % g.seats.length;
export const pendingSkip = (g: Game, player: number) => g.skips.find((s) => s.to === player && !s.cleared) ?? null;

const setCurrent = (g: Game, i: number, change: Partial<Entry>, done = g.current[i].done): Game => ({
  ...g,
  current: g.current.map((c, j) => (j === i ? { entry: { ...c.entry, ...change }, done } : c)),
});

/** Lay down (or take it back). Nothing is scored until the round ends. */
export const layDown = (g: Game, i: number): Game => setCurrent(g, i, { phased: !g.current[i].entry.phased });

/** First player out ends the round for everyone. */
export function goOut(g: Game, i: number): Game {
  if (g.mode !== 'play') return g;
  return setCurrent({ ...g, mode: 'score' }, i, { out: true, phased: true, cards: [], typed: null }, true);
}

/** The deck ran out, or the table agreed to stop: everyone scores and nobody is out. */
export const endRound = (g: Game): Game => (g.mode === 'play' ? { ...g, mode: 'score' } : g);

export const editHand = (g: Game, i: number, change: Partial<Entry>): Game =>
  g.mode === 'score' && !g.current[i].done ? setCurrent(g, i, change) : g;

export const reopenHand = (g: Game, i: number): Game =>
  g.current[i].entry.out ? g : setCurrent(g, i, {}, false);

export const canConfirm = (e: Entry) => e.out || e.typed !== null || e.cards.length > 0;

/** Confirms one hand. The last one in applies the round. */
export function confirmHand(g: Game, i: number): Game {
  if (g.mode !== 'score' || !canConfirm(g.current[i].entry)) return g;
  const next = setCurrent(g, i, {}, true);
  const { active } = compute(g);
  if (!active.every((p) => next.current[p].done)) return next;
  return {
    ...next,
    mode: 'play',
    rounds: [...g.rounds, { entries: next.current.map((c, p) => (active.includes(p) ? c.entry : null)) }],
    current: blankCurrent(g.seats.length),
  };
}

/** Why this skip is not allowed, or null when it is. */
export function skipBlock(g: Game, from: number, to: number): string | null {
  const round = roundNumber(g);
  if (from === to) return 'Pick someone else';
  if (!compute(g).active.includes(to)) return 'Not playing this round';
  if (pendingSkip(g, to)) return 'Already skipped';
  const now = g.skips.filter((s) => s.round === round);
  if (g.rules.skipsPlayed && now.filter((s) => s.from === from).length >= g.rules.skipsPlayed) return 'No skips left this round';
  if (g.rules.skipsTaken && now.filter((s) => s.to === to).length >= g.rules.skipsTaken) return 'Skipped enough this round';
  return null;
}

export const playSkip = (g: Game, from: number, to: number): Game =>
  skipBlock(g, from, to) ? g : { ...g, skips: [...g.skips, { round: roundNumber(g), from, to, cleared: false }] };

export const clearSkip = (g: Game, player: number): Game => ({
  ...g, skips: g.skips.map((s) => (s.to === player && !s.cleared ? { ...s, cleared: true } : s)),
});

export const adjustPlayer = (g: Game, a: Omit<Adjustment, 'round'>): Game =>
  a.score || a.phase ? { ...g, adjustments: [...g.adjustments, { ...a, round: g.rounds.length }] } : g;

/** Replaces a finished round. At most one player is out, and going out means you phased. */
export function editRound(g: Game, r: number, entries: (Entry | null)[]): Game {
  let out = false;
  const clean = entries.map((e) => {
    if (!e?.out) return e;
    if (out) return { ...e, out: false };
    out = true;
    return { ...e, phased: true, cards: [], typed: null };
  });
  const next = { ...g, rounds: g.rounds.map((x, i) => (i === r ? { entries: clean } : x)) };
  // An edit can settle a game earlier than before; hands being scored right now no longer apply.
  return compute(next).winners ? { ...next, mode: 'play', current: blankCurrent(g.seats.length) } : next;
}

export const declareWinners = (g: Game, winners: number[]): Game => ({ ...g, declared: winners, mode: 'play', current: blankCurrent(g.seats.length) });

/** Keeps the finish time in step with the result, whichever way it changed. */
export function stampFinish(g: Game, now: number): Game {
  const over = compute(g).winners !== null;
  if (over === (g.finishedAt !== null)) return g;
  return { ...g, finishedAt: over ? now : null };
}
