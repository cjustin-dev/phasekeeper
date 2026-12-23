import type { Part, PartKind, Phase } from './types';

const CODE: Record<PartKind, string> = { set: 's', run: 'r', color: 'c', colorRun: 'q', evenOdd: 'e' };
const KIND = Object.fromEntries(Object.entries(CODE).map(([k, v]) => [v, k])) as Record<string, PartKind>;

/** "s3+r4" and back. Used for the difficulty table and for comparing phases. */
export const phaseKey = (p: Phase) => p.map((x) => CODE[x.kind] + x.n).join('+');
export const parsePhase = (k: string): Phase => k.split('+').map((x) => ({ kind: KIND[x[0]], n: +x.slice(1) }));
/** The same whatever order the parts are in. */
export const canonicalKey = (p: Phase) =>
  phaseKey([...p].sort((a, b) => 'qrsce'.indexOf(CODE[a.kind]) - 'qrsce'.indexOf(CODE[b.kind]) || b.n - a.n));

export const OFFICIAL_PHASES: Phase[] = ['s3+s3', 's3+r4', 's4+r4', 'r7', 'r8', 'r9', 's4+s4', 'c7', 's5+s2', 's5+s3'].map(parsePhase);

export const PART_LIMITS: Record<PartKind, { min: number; max: number; label: string }> = {
  set: { min: 2, max: 8, label: 'Set' },
  run: { min: 3, max: 10, label: 'Run' },
  color: { min: 3, max: 10, label: 'One color' },
  colorRun: { min: 3, max: 8, label: 'One-color run' },
  evenOdd: { min: 3, max: 10, label: 'All even or all odd' },
};

export const phaseSize = (p: Phase) => p.reduce((a, x) => a + x.n, 0);

const words = (x: Part, many: number): string => {
  if (many > 1) {
    if (x.kind === 'set') return `${many} sets of ${x.n}`;
    if (x.kind === 'run') return `${many} runs of ${x.n}`;
    if (x.kind === 'colorRun') return `${many} one-color runs of ${x.n}`;
    if (x.kind === 'color') return `${many} groups of ${x.n} in one color`;
    return `${many} groups of ${x.n}, all even or all odd`;
  }
  if (x.kind === 'set') return `Set of ${x.n}`;
  if (x.kind === 'run') return `Run of ${x.n}`;
  if (x.kind === 'colorRun') return `Run of ${x.n} in one color`;
  if (x.kind === 'color') return `${x.n} cards of one color`;
  return `${x.n} cards, all even or all odd`;
};

/** Shorter wording for the big print on a tile when a phase has several pieces. */
const shortWords = (x: Part, many: number): string => {
  if (x.kind === 'set' || x.kind === 'run') return words(x, many);
  if (x.kind === 'colorRun') return many > 1 ? `${many} color runs of ${x.n}` : `Color run of ${x.n}`;
  const one = x.kind === 'color' ? `${x.n} of one color` : `${x.n} all even/odd`;
  return many > 1 ? `${many} × ${one}` : one;
};

/** One line per piece, identical neighbours joined: ["Set of 3", "Run of 4"], ["2 sets of 3"]. */
export function phaseLines(p: Phase, short = false): string[] {
  const out: string[] = [];
  for (let i = 0; i < p.length; ) {
    let j = i;
    while (j < p.length && p[j].kind === p[i].kind && p[j].n === p[i].n) j++;
    out.push((short ? shortWords : words)(p[i], j - i));
    i = j;
  }
  return out;
}

export const phaseText = (p: Phase, short = false) =>
  phaseLines(p, short).map((l, i) => (i ? l[0].toLowerCase() + l.slice(1) : l)).join(' + ');

export type MiniCard = { text: string; color: number };

/** Small example cards for each piece. Colors are 0 red, 1 blue, 2 green, 3 yellow. */
export function phaseCards(p: Phase): MiniCard[][] {
  const setValues = [8, 3, 11, 5, 1];
  let set = 0;
  let group = 1;
  return p.map((x) => {
    const ids = Array.from({ length: x.n }, (_, i) => i);
    if (x.kind === 'set') {
      const v = setValues[set++ % setValues.length];
      return ids.map((i) => ({ text: String(v), color: i % 4 }));
    }
    if (x.kind === 'run') return ids.map((i) => ({ text: String(i + 1), color: (i * 3) % 4 }));
    if (x.kind === 'colorRun') { const c = group++ % 4; return ids.map((i) => ({ text: String(i + 1), color: c })); }
    if (x.kind === 'color') { const c = group++ % 4; return ids.map(() => ({ text: '', color: c })); }
    return ids.map((i) => ({ text: String((i % 6) * 2 + 2), color: (i * 3) % 4 }));
  });
}
