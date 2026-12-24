import { compute } from './engine';
import type { Game } from './types';

export type Moved = { i: number; from: number; to: number; phased: boolean };
/** What just happened at the table that is worth a little show. Phase numbers count from 1, as on the tiles. */
export type Moments = { laid: number[]; up: Moved[]; won: boolean; counted: boolean };

/** Compares the game before and after one tap. Edits to old rounds and by-hand fixes are not moments. */
export function moments(a: Game, b: Game): Moments {
  const same = a.rounds.length === b.rounds.length;
  const laid = same && a.mode === 'play' ? b.current.flatMap((c, i) => (c.entry.phased && !a.current[i].entry.phased ? [i] : [])) : [];
  const counted = same && a.mode === 'score' && b.mode === 'score'
    && b.current.some((c, i) => c.entry.cards !== a.current[i].entry.cards || c.entry.typed !== a.current[i].entry.typed);
  const ended = b.rounds.length === a.rounds.length + 1;
  if (!ended && a.declared === b.declared) return { laid, up: [], won: false, counted };
  const [x, y] = [compute(a), compute(b)];
  const last = b.rounds[b.rounds.length - 1];
  return {
    laid, counted,
    won: !x.winners && !!y.winners,
    up: !ended || y.winners ? [] : y.active.flatMap((i) => {
      const [from, to] = [x.phases[i] + 1, y.phases[i] + 1];
      return to > from ? [{ i, from, to, phased: !!last.entries[i]?.phased }] : [];
    }),
  };
}
