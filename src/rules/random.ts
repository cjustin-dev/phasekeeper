import table from './difficulty.json';
import { canonicalKey, parsePhase, phaseSize } from './phases';
import type { PartKind, Phase } from './types';

const DRAWS = table as Record<string, number>;

/** What the randomizer may use. "pair" is a set of 2, split out because not everyone likes lots of pairs. */
export type Ingredient = PartKind | 'pair';
export const INGREDIENTS: [Ingredient, string][] = [
  ['set', 'Sets'], ['run', 'Runs'], ['color', 'One color'], ['colorRun', 'One-color runs'], ['evenOdd', 'Even or odd'], ['pair', 'Pairs'],
];
export type Level = 'easy' | 'normal' | 'hard';
/** Average draws for the first and last phase. The official list runs from about 5 to 15. */
export const LEVELS: Record<Level, [number, number]> = { easy: [2.5, 9], normal: [4, 15], hard: [7, 20] };
export type RandomOptions = { count: number; use: Ingredient[]; level: Level };

/** Average draws to complete a phase in simulated deals, or null for one outside the table. */
export const draws = (p: Phase): number | null => DRAWS[canonicalKey(p)] ?? null;

export const NEARLY_IMPOSSIBLE = 22;
export function phaseWarning(p: Phase): string | null {
  const size = phaseSize(p);
  if (size > 10) return `Needs ${size} cards, but you only hold 10`;
  const d = draws(p);
  return d !== null && d > NEARLY_IMPOSSIBLE ? 'Nearly impossible with 10 cards' : null;
}

const SHOW = ['set', 'run', 'colorRun', 'color', 'evenOdd'];
const pool = Object.keys(DRAWS).map((key) => {
  const phase = parsePhase(key).sort((a, b) => SHOW.indexOf(a.kind) - SHOW.indexOf(b.kind) || b.n - a.n);
  const uses = new Set<Ingredient>(phase.map((x) => (x.kind === 'set' && x.n === 2 ? 'pair' : x.kind)));
  const pairs = phase.filter((x) => x.kind === 'set' && x.n === 2).length;
  return { key, phase, uses, simple: phase.length - pairs + Math.ceil(pairs / 2) <= 3, shape: phase.map((x) => x.kind).join() };
}).filter((x) => x.simple && phaseSize(x.phase) >= 5);

/**
 * Fills the open slots with random phases that get harder as they go. Locked slots stay as they are.
 * Every pick comes from the simulated table inside the level's range, so each one is achievable.
 */
export function randomPhases(o: RandomOptions, locked: (Phase | null)[] = [], avoid: Phase[] = [], rand: () => number = Math.random): Phase[] {
  const [lo, hi] = LEVELS[o.level];
  const allowed = pool.filter((x) => [...x.uses].every((u) => o.use.includes(u)));
  if (!allowed.length) throw new Error('Pick at least one kind of phase');
  const used = new Set([...locked.slice(0, o.count).filter((p) => p !== null), ...avoid].map(canonicalKey));
  const open: number[] = [];
  const picked: Phase[] = [];
  for (let i = 0; i < o.count; i++) {
    if (locked[i]) continue;
    open.push(i);
    const target = lo + ((hi - lo) * i) / Math.max(1, o.count - 1);
    const fresh = allowed.filter((x) => !used.has(x.key));
    const from = fresh.length ? fresh : allowed;
    const inRange = from.filter((x) => DRAWS[x.key] <= hi + 0.5);
    let near: typeof from = [];
    for (let reach = (hi - lo) / 8; !near.length; reach *= 2) {
      near = (inRange.length ? inRange : from).filter((x) => Math.abs(DRAWS[x.key] - target) <= reach);
    }
    // Pick the shape first, so the many three-piece combinations do not crowd out simple phases.
    const shapes = [...new Set(near.map((x) => x.shape))];
    const shape = shapes[Math.floor(rand() * shapes.length)];
    const options = near.filter((x) => x.shape === shape);
    const choice = options[Math.floor(rand() * options.length)];
    used.add(choice.key);
    picked.push(choice.phase);
  }
  picked.sort((a, b) => draws(a)! - draws(b)!);
  const out = locked.slice(0, o.count) as Phase[];
  open.forEach((slot, i) => { out[slot] = picked[i]; });
  return out;
}
