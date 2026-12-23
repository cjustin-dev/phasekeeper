import { compute } from './engine';
import type { Game } from './types';

export type PlayerStats = {
  key: string; name: string; color: string; profileId: string | null;
  games: number; wins: number; best: number | null; scoreSum: number; rounds: number; phased: number; outs: number; skipped: number; skips: number;
};
/** The same person across games: by profile, or by name for a seat without one. */
const keyOf = (g: Game, i: number) => g.seats[i].profileId ?? 'name:' + g.seats[i].name.trim().toLowerCase();

/** All-time numbers from finished games. A shared win counts as a win for each. */
export function allTime(games: Game[]): { players: PlayerStats[]; skips: Map<string, Map<string, number>> } {
  const players = new Map<string, PlayerStats>();
  const skips = new Map<string, Map<string, number>>();
  for (const g of [...games].sort((a, b) => a.startedAt - b.startedAt)) {
    const st = compute(g);
    if (!st.winners) continue;
    g.seats.forEach((s, i) => {
      const key = keyOf(g, i);
      const p = players.get(key) ?? { key, name: s.name, color: s.color, profileId: s.profileId, games: 0, wins: 0, best: null, scoreSum: 0, rounds: 0, phased: 0, outs: 0, skipped: 0, skips: 0 };
      Object.assign(p, { name: s.name, color: s.color }); // the latest look wins
      p.games++;
      if (st.winners!.includes(i)) p.wins++;
      p.scoreSum += st.totals[i];
      p.best = Math.min(p.best ?? Infinity, st.totals[i]);
      for (const row of st.history) {
        if (!row[i].playing) continue;
        p.rounds++;
        if (row[i].phased) p.phased++;
        if (row[i].out) p.outs++;
      }
      players.set(key, p);
    });
    for (const k of g.skips) {
      const from = keyOf(g, k.from);
      const to = keyOf(g, k.to);
      players.get(from)!.skips++;
      players.get(to)!.skipped++;
      const row = skips.get(from) ?? new Map<string, number>();
      row.set(to, (row.get(to) ?? 0) + 1);
      skips.set(from, row);
    }
  }
  return { players: [...players.values()].sort((a, b) => b.wins - a.wins || b.wins / b.games - a.wins / a.games || a.name.localeCompare(b.name)), skips };
}
