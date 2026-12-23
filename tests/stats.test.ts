import { expect, it } from 'vitest';
import * as E from '../src/rules/engine';
import { OFFICIAL_PHASES } from '../src/rules/phases';
import { OFFICIAL } from '../src/rules/rules';
import { allTime } from '../src/rules/stats';

const game = (id: string, at: number, names: [string | null, string][], out: number, cards: number, skips: [number, number][] = []) => {
  let g = E.newGame({ id, now: at, phases: OFFICIAL_PHASES.slice(0, 1), rules: OFFICIAL, rulesName: '', phasesName: '', seats: names.map(([profileId, name]) => ({ profileId, name, color: 'red', graphic: 'sun' })) });
  for (const [a, b] of skips) g = E.clearSkip(E.playSkip(g, a, b), b);
  g = E.goOut(g, out);
  names.forEach((_, i) => { if (i !== out) g = E.confirmHand(E.editHand(g, i, { typed: cards }), i); });
  return g;
};

it('adds up finished games by profile, whatever the seat or later name', () => {
  const one = game('1', 1, [['n', 'Nora'], ['t', 'Theo']], 0, 50, [[0, 1], [0, 1], [1, 0]]);
  const two = game('2', 2, [['t', 'Teddy'], ['n', 'Nora']], 0, 30, [[1, 0]]);
  const three = game('3', 3, [['n', 'Nora'], ['t', 'Teddy']], 0, 10);
  const going = { ...game('4', 4, [['n', 'Nora'], ['t', 'Teddy']], 0, 10), rounds: [] };
  const { players, skips } = allTime([three, two, one, going]);
  expect(players.map((p) => [p.name, p.games, p.wins, p.scoreSum, p.best, p.rounds, p.outs, p.phased, p.skipped, p.skips])).toEqual([
    ['Nora', 3, 2, 30, 0, 3, 2, 2, 1, 3],
    ['Teddy', 3, 1, 60, 0, 3, 1, 1, 3, 1],
  ]);
  expect(skips.get('n')!.get('t')).toBe(3);
  expect(skips.get('t')!.get('n')).toBe(1);
});
it('is empty with no finished games', () => expect(allTime([]).players).toEqual([]));
