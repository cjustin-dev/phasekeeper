import { describe, expect, it } from 'vitest';
import * as E from '../src/rules/engine';
import { moments } from '../src/rules/moments';
import { OFFICIAL_PHASES } from '../src/rules/phases';
import { OFFICIAL } from '../src/rules/rules';
import type { Game, Rules } from '../src/rules/types';

const make = (n = 3, phases = 10, rules: Partial<Rules> = {}): Game => E.newGame({
  id: 'g', now: 1, phases: OFFICIAL_PHASES.slice(0, phases), rules: { ...OFFICIAL, ...rules }, rulesName: 'Official', phasesName: 'Official',
  seats: Array.from({ length: n }, (_, i) => ({ profileId: null, name: 'P' + i, color: 'red', graphic: 'none' })),
});
const quiet = { laid: [], up: [], won: false, counted: false };
const hold = (g: Game, i: number, typed = 5) => E.editHand(g, i, { typed });

describe('moments', () => {
  it('laying down is one, taking it back is not', () => {
    const a = make(), b = E.layDown(a, 1);
    expect(moments(a, b)).toEqual({ ...quiet, laid: [1] });
    expect(moments(b, a)).toEqual(quiet);
  });
  it('going out counts as laying down only if you had not yet', () => {
    const a = make(), b = E.layDown(a, 1);
    expect(moments(a, E.goOut(a, 1)).laid).toEqual([1]);
    expect(moments(b, E.goOut(b, 1)).laid).toEqual([]);
  });
  it('"I phased" while scoring is a correction, not a moment', () => {
    const a = E.goOut(make(), 0);
    expect(moments(a, E.editHand(a, 1, { phased: true }))).toEqual(quiet);
  });
  it('counting cards or typing makes a flick; confirming does not', () => {
    const a = E.goOut(make(), 0), b = E.editHand(a, 1, { cards: [7] }), c = hold(a, 1);
    expect(moments(a, b)).toEqual({ ...quiet, counted: true });
    expect(moments(a, c)).toEqual({ ...quiet, counted: true });
    expect(moments(b, E.confirmHand(b, 1))).toEqual(quiet);
    const done = E.confirmHand(b, 1);
    expect(moments(done, E.reopenHand(done, 1))).toEqual(quiet);
  });
  it('the last hand turns the phases of those who made it, nobody else', () => {
    let a = E.goOut(E.layDown(make(), 1), 0);
    a = hold(E.confirmHand(hold(a, 1), 1), 2);
    expect(moments(a, E.confirmHand(a, 2))).toEqual({ ...quiet, up: [{ i: 0, from: 1, to: 2, phased: true }, { i: 1, from: 1, to: 2, phased: true }] });
  });
  it('knows who moved on without making it', () => {
    const a = hold(E.goOut(make(2, 10, { onFail: 'advance' }), 0), 1);
    expect(moments(a, E.confirmHand(a, 1)).up).toEqual([{ i: 0, from: 1, to: 2, phased: true }, { i: 1, from: 1, to: 2, phased: false }]);
  });
  it('a win is a win, with no phases to turn', () => {
    const a = hold(E.goOut(make(2, 1), 0), 1);
    expect(moments(a, E.confirmHand(a, 1))).toEqual({ ...quiet, won: true });
    // someone else moves up in the winning round
    let c = E.confirmHand(hold(E.goOut(make(2, 2), 0), 1), 1);
    c = hold(E.goOut(E.layDown(c, 1), 0), 1);
    expect(moments(c, E.confirmHand(c, 1))).toEqual({ ...quiet, won: true });
    const b = make();
    expect(moments(b, E.declareWinners(b, [2]))).toEqual({ ...quiet, won: true });
  });
  it('a tie on the last phase turns nothing', () => {
    const a = E.editHand(E.goOut(E.layDown(make(2, 1, { goOut: 5 }), 1), 0), 1, { typed: 5 }), b = E.confirmHand(a, 1);
    expect(E.compute(b).tie).toBe(true);
    expect(moments(a, b)).toEqual(quiet);
  });
  it('fixes and edits to old rounds stay quiet, even if they end the game', () => {
    const a = E.confirmHand(hold(E.goOut(make(2, 2), 0), 1), 1);
    expect(moments(a, E.adjustPlayer(a, { player: 1, score: 5, phase: 1, note: '' }))).toEqual(quiet);
    const b = E.confirmHand(hold(E.endRound(E.confirmHand(hold(E.goOut(make(2, 1), 0), 1), 1)), 1), 1);
    const open = E.editRound(b, 0, [{ ...E.blankEntry(), typed: 5 }, { ...E.blankEntry(), typed: 5 }]);
    const over = E.editRound(open, 0, [{ ...E.blankEntry(), out: true }, { ...E.blankEntry(), typed: 5 }]);
    expect(E.compute(open).winners).toBeNull();
    expect(E.compute(over).winners).toEqual([0]);
    expect(moments(open, over)).toEqual(quiet);
  });
});
