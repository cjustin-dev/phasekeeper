import { describe, expect, it } from 'vitest';
import * as E from '../src/rules/engine';
import { OFFICIAL_PHASES } from '../src/rules/phases';
import { OFFICIAL } from '../src/rules/rules';
import type { Card, Game, Rules } from '../src/rules/types';

const make = (n = 3, rules: Partial<Rules> = {}, phases = 10): Game =>
  E.newGame({
    id: 'g', now: 1, phases: OFFICIAL_PHASES.slice(0, phases), rules: { ...OFFICIAL, ...rules }, rulesName: 'Official', phasesName: 'Official',
    seats: Array.from({ length: n }, (_, i) => ({ profileId: null, name: 'P' + i, color: 'red', graphic: 'none' })),
  });
/** Plays a round: `out` goes out, the others hold these cards; `phased` lists who else laid down. */
const round = (g: Game, out: number, hands: Record<number, Card[]>, phased: number[] = []) => {
  for (const p of phased) g = E.layDown(g, p);
  g = E.goOut(g, out);
  for (const [p, cards] of Object.entries(hands)) g = E.confirmHand(E.editHand(g, +p, { cards }), +p);
  return g;
};

describe('scoring', () => {
  it('scores 1-9 as 5, 10-12 as 10, Skip as 15 and Wild as 25', () => {
    const g = round(make(5), 0, { 1: [1, 9], 2: [10, 12], 3: ['S'], 4: ['W', 'W'] });
    expect(E.compute(g).totals).toEqual([0, 10, 20, 15, 50]);
  });
  it('uses the house point values, with points for going out', () => {
    const g = round(make(3, { low: 1, high: 2, skip: 3, wild: 4, goOut: -5 }), 0, { 1: [9, 10], 2: ['S', 'W'] });
    expect(E.compute(g).totals).toEqual([-5, 3, 7]);
  });
  it('takes a typed number instead of cards', () => {
    let g = E.goOut(make(2), 0);
    g = E.confirmHand(E.editHand(g, 1, { typed: 65 }), 1);
    expect(E.compute(g).totals).toEqual([0, 65]);
  });
});

describe('ending a round', () => {
  it('laying down scores nobody and keeps the round going', () => {
    const g = E.layDown(make(), 1);
    expect(g.mode).toBe('play');
    expect(g.rounds).toHaveLength(0);
    expect(E.compute(g).phases).toEqual([0, 0, 0]);
    expect(E.layDown(g, 1).current[1].entry.phased).toBe(false);
  });
  it('waits for every player before applying, then advances only those who phased', () => {
    let g = E.goOut(E.layDown(make(), 1), 0);
    g = E.confirmHand(E.editHand(g, 1, { cards: [1] }), 1);
    expect(g.mode).toBe('score');
    expect(E.compute(g).totals).toEqual([0, 0, 0]);
    g = E.confirmHand(E.editHand(g, 2, { cards: [2] }), 2);
    expect(g.mode).toBe('play');
    expect(E.compute(g).phases).toEqual([1, 1, 0]);
    expect(E.compute(g).totals).toEqual([0, 5, 5]);
    expect(g.current.every((c) => !c.done && !c.entry.phased && !c.entry.cards.length)).toBe(true);
  });
  it('only the first player out counts', () => {
    const g = E.goOut(E.goOut(make(), 0), 1);
    expect(g.current.map((c) => c.entry.out)).toEqual([true, false, false]);
  });
  it('will not confirm an empty hand, but takes a typed 0', () => {
    let g = E.goOut(make(2), 0);
    expect(E.confirmHand(g, 1)).toBe(g);
    g = E.confirmHand(E.editHand(g, 1, { typed: 0 }), 1);
    expect(g.rounds).toHaveLength(1);
  });
  it('can end with nobody out', () => {
    let g = E.endRound(make(2));
    for (const p of [0, 1]) g = E.confirmHand(E.editHand(g, p, { cards: ['W'] }), p);
    expect(E.compute(g).totals).toEqual([25, 25]);
    expect(E.compute(g).phases).toEqual([0, 0]);
  });
  it('lets a confirmed hand be changed until the round applies', () => {
    let g = E.goOut(make(3), 0);
    g = E.confirmHand(E.editHand(g, 1, { cards: [1] }), 1);
    expect(E.editHand(g, 1, { cards: ['W'] })).toBe(g);
    g = E.editHand(E.reopenHand(g, 1), 1, { cards: ['W'] });
    g = E.confirmHand(g, 1);
    g = E.confirmHand(E.editHand(g, 2, { cards: [1] }), 2);
    expect(E.compute(g).totals).toEqual([0, 25, 5]);
  });
  it('moves the dealer on each round', () => {
    let g = make(2);
    expect(E.dealer(g)).toBe(0);
    g = round(g, 0, { 1: [1] });
    expect(E.dealer(g)).toBe(1);
    g = round(g, 0, { 1: [1] });
    expect(E.dealer(g)).toBe(0);
  });
  it('advances everyone when the house rule says so, but records who really phased', () => {
    const s = E.compute(round(make(3, { onFail: 'advance' }), 0, { 1: [1], 2: [1] }));
    expect(s.phases).toEqual([1, 1, 1]);
    expect(s.history[0].map((c) => c.phased)).toEqual([true, false, false]);
  });
});

describe('leader', () => {
  it('is nobody before a round is scored', () => expect(E.compute(make()).leaders).toEqual([]));
  it('is the highest phase, then the lowest score', () => {
    const g = round(make(3), 0, { 1: [1], 2: ['W'] }, [1]);
    expect(E.compute(g).leaders).toEqual([0]);
    const h = round(g, 2, { 0: ['W'], 1: [1] }, [1]);
    expect(E.compute(h).phases).toEqual([1, 2, 1]);
    expect(E.compute(h).leaders).toEqual([1]);
  });
  it('shows ties as ties', () => {
    const g = round(make(3, { goOut: 5 }), 0, { 1: [1], 2: [1] }, [1]);
    expect(E.compute(g).leaders).toEqual([0, 1]);
  });
});

describe('winning', () => {
  it('goes to the first to finish the last phase, whatever the score', () => {
    let g = round(make(2, {}, 2), 0, { 1: [1] }, [1]);
    g = round(g, 1, { 0: [1] });
    const s = E.compute(g);
    expect(s.winners).toEqual([1]);
    const h = round(round(make(2, {}, 2), 0, { 1: [1] }), 0, { 1: [1] });
    expect(E.compute(h).winners).toEqual([0]);
  });
  it('goes to the lowest total when several finish together', () => {
    const g = round(make(3, {}, 1), 0, { 1: ['W'], 2: [1] }, [1]);
    expect(E.compute(g).winners).toEqual([0]);
  });
  it('can go to the lowest score at the table instead', () => {
    const start = E.adjustPlayer(make(3, { winner: 'lowest' }, 1), { player: 0, score: 100, phase: 0, note: '' });
    const g = round(start, 0, { 1: ['W'], 2: [1] });
    expect(E.compute(g).winners).toEqual([2]);
  });
  it('replays the last phase between tied players only', () => {
    let g = round(make(3, { goOut: 5 }, 1), 0, { 1: [1], 2: [1] }, [1]);
    let s = E.compute(g);
    expect(s.winners).toBeNull();
    expect(s.tie).toBe(true);
    expect(s.active).toEqual([0, 1]);
    expect(s.phases).toEqual([0, 0, 0]);
    // nobody finishes: still tied; the third player is never waited for
    g = E.endRound(g);
    for (const p of [0, 1]) g = E.confirmHand(E.editHand(g, p, { cards: [1] }), p);
    s = E.compute(g);
    expect(s.winners).toBeNull();
    expect(s.active).toEqual([0, 1]);
    expect(s.history[1][2].playing).toBe(false);
    g = round(g, 1, { 0: ['W'] });
    expect(E.compute(g).winners).toEqual([1]);
    expect(E.compute(g).totals[2]).toBe(5);
  });
  it('makes tied players phase in a replay even when missing a phase normally moves you on', () => {
    let g = round(make(2, { goOut: 5, onFail: 'advance' }, 1), 0, { 1: [1] });
    expect(E.compute(g).tie).toBe(true);
    g = E.endRound(g);
    for (const p of [0, 1]) g = E.confirmHand(E.editHand(g, p, { cards: [p ? 1 : 'W'] }), p);
    expect(E.compute(g).winners).toBeNull();
  });
  it('can be declared by hand and stamped', () => {
    const g = E.stampFinish(E.declareWinners(make(), [2]), 99);
    expect(E.compute(g).winners).toEqual([2]);
    expect(g.finishedAt).toBe(99);
    expect(E.stampFinish({ ...g, declared: null }, 100).finishedAt).toBeNull();
  });
});

describe('editing the past', () => {
  it('recalculates totals and phases of later rounds', () => {
    let g = round(make(2), 0, { 1: ['W'] });
    g = round(g, 0, { 1: [1] }, [1]);
    expect(E.compute(g).totals).toEqual([0, 30]);
    const e = g.rounds[0].entries;
    g = E.editRound(g, 0, [e[0], { ...e[1]!, cards: [1], phased: true }]);
    expect(E.compute(g).totals).toEqual([0, 10]);
    expect(E.compute(g).phases).toEqual([2, 2]);
  });
  it('allows one player out, and out means phased with no cards', () => {
    let g = round(make(2), 0, { 1: ['W'] });
    g = E.editRound(g, 0, [{ cards: [], typed: null, phased: false, out: true }, { cards: [1], typed: null, phased: false, out: true }]);
    expect(g.rounds[0].entries).toEqual([
      { cards: [], typed: null, phased: true, out: true },
      { cards: [1], typed: null, phased: false, out: false },
    ]);
  });
  it('can undo a win, and can settle a game earlier', () => {
    let g = round(make(2, {}, 1), 0, { 1: [1] });
    expect(E.compute(g).winners).toEqual([0]);
    const e = g.rounds[0].entries;
    g = E.editRound(g, 0, [{ ...e[0]!, out: false, phased: false, cards: [1] }, e[1]]);
    expect(E.compute(g).winners).toBeNull();
    g = E.goOut(g, 1);
    g = E.editRound(g, 0, e);
    expect(E.compute(g).winners).toEqual([0]);
    expect(g.mode).toBe('play');
  });
});

describe('fixing by hand', () => {
  it('changes score and phase, survives later rounds and edits to earlier ones', () => {
    let g = round(make(2), 0, { 1: ['W'] });
    g = E.adjustPlayer(g, { player: 1, score: -10, phase: 3, note: 'miscount' });
    expect(E.compute(g).totals).toEqual([0, 15]);
    expect(E.compute(g).phases).toEqual([1, 3]);
    const e = g.rounds[0].entries;
    g = E.editRound(g, 0, [e[0], { ...e[1]!, cards: ['S'] }]);
    expect(E.compute(g).totals).toEqual([0, 5]);
  });
  it('never finishes the game or goes below phase 1', () => {
    let g = E.adjustPlayer(make(2), { player: 0, score: 0, phase: 50, note: '' });
    expect(E.compute(g).phases[0]).toBe(9);
    expect(E.compute(g).winners).toBeNull();
    g = E.adjustPlayer(g, { player: 0, score: 0, phase: -50, note: '' });
    expect(E.compute(g).phases[0]).toBe(0);
  });
  it('can take back a finish, or change who won on points', () => {
    const g = round(make(2, {}, 1), 0, { 1: [1] }, [1]);
    expect(E.compute(g).winners).toEqual([0]);
    expect(E.compute(E.adjustPlayer(g, { player: 0, score: 50, phase: 0, note: '' })).winners).toEqual([1]);
    const back = E.adjustPlayer(E.adjustPlayer(g, { player: 0, score: 0, phase: -1, note: '' }), { player: 1, score: 0, phase: -1, note: '' });
    expect(E.compute(back).winners).toBeNull();
  });
});

describe('skips', () => {
  it('stay until the owner clears them, across rounds, and block a second one', () => {
    let g = E.playSkip(make(3), 0, 1);
    expect(E.pendingSkip(g, 1)).toMatchObject({ from: 0, to: 1, round: 1 });
    expect(E.playSkip(g, 2, 1)).toBe(g);
    g = round(g, 0, { 1: [1], 2: [1] });
    expect(E.pendingSkip(g, 1)).not.toBeNull();
    expect(E.skipBlock(g, 2, 1)).toBe('Already skipped');
    g = E.clearSkip(g, 1);
    expect(E.pendingSkip(g, 1)).toBeNull();
    expect(E.skipBlock(g, 2, 1)).toBeNull();
    expect(g.skips).toHaveLength(1);
  });
  it('cannot target yourself', () => expect(E.skipBlock(make(), 1, 1)).not.toBeNull());
  it('follow the house limits, which start over each round', () => {
    let g = E.clearSkip(E.playSkip(make(3, { skipsPlayed: 1 }), 0, 1), 1);
    expect(E.skipBlock(g, 0, 2)).toBe('No skips left this round');
    expect(E.skipBlock(g, 2, 1)).toBeNull();
    g = round(g, 0, { 1: [1], 2: [1] });
    expect(E.skipBlock(g, 0, 2)).toBeNull();
    const h = E.clearSkip(E.playSkip(make(3, { skipsTaken: 1 }), 0, 1), 1);
    expect(E.skipBlock(h, 2, 1)).toBe('Skipped enough this round');
    expect(E.skipBlock(h, 0, 2)).toBeNull();
  });
});
