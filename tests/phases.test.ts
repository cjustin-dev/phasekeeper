import { describe, expect, it } from 'vitest';
import { OFFICIAL_PHASES, canonicalKey, parsePhase, phaseCards, phaseKey, phaseLines, phaseSize, phaseText } from '../src/rules/phases';
import { INGREDIENTS, LEVELS, draws, phaseWarning, randomPhases, type Ingredient, type Level } from '../src/rules/random';

const rng = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const ALL = INGREDIENTS.map(([k]) => k);

it('has the ten official phases in plain words', () => {
  expect(OFFICIAL_PHASES.map((p) => phaseText(p))).toEqual([
    '2 sets of 3', 'Set of 3 + run of 4', 'Set of 4 + run of 4', 'Run of 7', 'Run of 8', 'Run of 9',
    '2 sets of 4', '7 cards of one color', 'Set of 5 + set of 2', 'Set of 5 + set of 3',
  ]);
});
it('has shorter words for the big print', () => {
  expect(phaseLines(parsePhase('q4+c3+e3'), true)).toEqual(['Color run of 4', '3 of one color', '3 all even/odd']);
  expect(phaseLines(parsePhase('c5+c5'), true)).toEqual(['2 × 5 of one color']);
  expect(phaseLines(parsePhase('s3+r4'), true)).toEqual(['Set of 3', 'Run of 4']);
});
it('draws one card per card needed, and keys round-trip', () => {
  for (const p of [...OFFICIAL_PHASES, parsePhase('q4+e3+c3')]) {
    expect(phaseCards(p).flat()).toHaveLength(phaseSize(p));
    expect(parsePhase(phaseKey(p))).toEqual(p);
  }
});
it('warns about phases that are too big or nearly impossible, and not about official ones', () => {
  expect(phaseWarning(parsePhase('s6+s5'))).toContain('11 cards');
  expect(phaseWarning(parsePhase('q8'))).toContain('Nearly impossible');
  for (const p of OFFICIAL_PHASES) expect(phaseWarning(p)).toBeNull();
});

describe('random phases', () => {
  const run = (level: Level, count: number, use: Ingredient[] = ALL, seed = 1) => randomPhases({ level, count, use }, [], [], rng(seed));
  it('are different, fit in a hand, get harder and stay in the range of their level', () => {
    for (const level of ['easy', 'normal', 'hard'] as Level[])
      for (const count of [1, 3, 5, 10, 15])
        for (let seed = 1; seed <= 60; seed++) {
          const list = run(level, count, ALL, seed);
          const d = list.map((p) => draws(p)!);
          expect(list).toHaveLength(count);
          expect(new Set(list.map(canonicalKey)).size).toBe(count);
          expect(list.every((p) => phaseSize(p) <= 10 && phaseWarning(p) === null)).toBe(true);
          expect(d).toEqual([...d].sort((a, b) => a - b));
          expect(Math.max(...d)).toBeLessThanOrEqual(LEVELS[level][1] + 0.5);
          if (count >= 5) expect(d[count - 1]).toBeGreaterThan(d[0] * 1.5);
        }
  });
  it('use only the chosen kinds, even with a single one', () => {
    for (const [k] of INGREDIENTS)
      for (let seed = 1; seed <= 20; seed++)
        for (const p of run('normal', 10, [k], seed).flat())
          expect(p.kind === 'set' && p.n === 2 ? 'pair' : p.kind).toBe(k);
  });
  it('keep locked phases in place and do not repeat them', () => {
    const locked = [null, parsePhase('r7'), null, parsePhase('s5+s3')];
    for (let seed = 1; seed <= 50; seed++) {
      const list = randomPhases({ level: 'normal', count: 5, use: ALL }, locked, [], rng(seed));
      expect([phaseKey(list[1]), phaseKey(list[3])]).toEqual(['r7', 's5+s3']);
      expect(new Set(list.map(canonicalKey)).size).toBe(5);
    }
  });
  it('reroll one phase into a different one', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const list = run('normal', 10, ALL, seed);
      const next = randomPhases({ level: 'normal', count: 10, use: ALL }, list.map((p, i) => (i === 4 ? null : p)), [list[4]], rng(seed + 999));
      expect(canonicalKey(next[4])).not.toBe(canonicalKey(list[4]));
      expect(next.filter((_, i) => i !== 4)).toEqual(list.filter((_, i) => i !== 4));
    }
  });
});
