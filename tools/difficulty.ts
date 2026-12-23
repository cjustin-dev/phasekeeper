/**
 * Builds src/rules/difficulty.json: for every phase the randomizer can use, the average number of draws
 * one player needs to complete it, from simulated deals. Each turn draws one card from the deck and
 * discards the card that hurts least, so real games (with a discard pile to pick from) run a bit faster.
 * Run: npm run difficulty
 */
import { writeFileSync } from 'node:fs';
import { PART_LIMITS, canonicalKey, parsePhase, phaseSize } from '../src/rules/phases';
import type { Part, PartKind, Phase } from '../src/rules/types';

const GAMES = 600;
const MAX_TURNS = 60;
const ORDER: PartKind[] = ['colorRun', 'run', 'set', 'color', 'evenOdd'];

// A hand is 4 colors x 12 numbers, plus wilds. Skips are never kept.
const at = (c: number, v: number) => c * 12 + v - 1;
let seed = 1;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Removes one card of value v, from the color we hold least of, so color groups suffer least. */
function takeValue(h: Int8Array, v: number): boolean {
  let best = -1;
  let size = 99;
  for (let c = 0; c < 4; c++) {
    if (!h[at(c, v)]) continue;
    let n = 0;
    for (let k = 1; k <= 12; k++) n += h[at(c, k)];
    if (n < size) { size = n; best = c; }
  }
  if (best < 0) return false;
  h[at(best, v)]--;
  return true;
}

/** How many cards short of the phase this hand is, before wilds. */
function missing(h: Int8Array, parts: Part[], i: number, limit: number): number {
  if (i === parts.length) return 0;
  if (limit <= 0) return 99;
  const { kind, n } = parts[i];
  let best = 99;
  const go = (used: (copy: Int8Array) => number) => {
    const copy = h.slice();
    const short = used(copy);
    if (short >= Math.min(best, limit)) return;
    best = Math.min(best, short + missing(copy, parts, i + 1, Math.min(best, limit) - short));
  };
  if (kind === 'run') {
    for (let s = 1; s + n <= 13; s++) go((x) => { let m = 0; for (let v = s; v < s + n; v++) if (!takeValue(x, v)) m++; return m; });
  } else if (kind === 'colorRun') {
    for (let c = 0; c < 4; c++) for (let s = 1; s + n <= 13; s++) go((x) => { let m = 0; for (let v = s; v < s + n; v++) if (x[at(c, v)]) x[at(c, v)]--; else m++; return m; });
  } else if (kind === 'set') {
    let top = 1;
    let most = -1;
    for (let v = 1; v <= 12; v++) { const k = h[at(0, v)] + h[at(1, v)] + h[at(2, v)] + h[at(3, v)]; if (k > most) { most = k; top = v; } }
    go((x) => { let m = 0; for (let k = 0; k < n; k++) if (!takeValue(x, top)) m++; return m; });
  } else if (kind === 'color') {
    for (let c = 0; c < 4; c++) go((x) => { let need = n; for (let v = 1; v <= 12 && need; v++) while (x[at(c, v)] && need) { x[at(c, v)]--; need--; } return need; });
  } else {
    for (let odd = 0; odd < 2; odd++) go((x) => { let need = n; for (let v = 2 - odd; v <= 12 && need; v += 2) while (need && takeValue(x, v)) need--; return need; });
  }
  return best;
}

function play(parts: Part[]): number {
  const deck: number[] = [];
  for (let c = 0; c < 4; c++) for (let v = 1; v <= 12; v++) deck.push(at(c, v), at(c, v));
  for (let i = 0; i < 8; i++) deck.push(48);
  for (let i = 0; i < 4; i++) deck.push(49);
  const draw = () => { const i = Math.floor(rand() * deck.length); const c = deck[i]; deck[i] = deck[deck.length - 1]; deck.pop(); return c; };
  const h = new Int8Array(48);
  let wild = 0;
  let junk = 0;
  const add = (c: number) => { if (c === 48) wild++; else if (c === 49) junk++; else h[c]++; };
  for (let i = 0; i < 10; i++) add(draw());
  const short = () => missing(h, parts, 0, 99) - wild;
  for (let t = 1; t <= MAX_TURNS; t++) {
    add(draw());
    if (short() <= 0) return t;
    if (junk) { junk--; continue; }
    let best = 99;
    let picks: number[] = [];
    for (let c = 0; c < 48; c++) {
      if (!h[c]) continue;
      h[c]--;
      const s = short();
      h[c]++;
      if (s < best) { best = s; picks = [c]; } else if (s === best) picks.push(c);
    }
    h[picks[Math.floor(rand() * picks.length)]]--;
  }
  return MAX_TURNS;
}

export const measure = (p: Phase, games = GAMES) => {
  const parts = [...p].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.n - a.n);
  let sum = 0;
  for (let i = 0; i < games; i++) sum += play(parts);
  return Math.round((sum / games) * 10) / 10;
};

const all: Part[] = (Object.keys(PART_LIMITS) as PartKind[]).flatMap((kind) =>
  Array.from({ length: PART_LIMITS[kind].max - PART_LIMITS[kind].min + 1 }, (_, i) => ({ kind, n: PART_LIMITS[kind].min + i })));
const keys = new Set<string>();
const build = (p: Phase, from: number) => {
  if (p.length && phaseSize(p) >= 4) keys.add(canonicalKey(p));
  if (p.length === 5) return;
  for (let i = from; i < all.length; i++) if (phaseSize(p) + all[i].n <= 10) build([...p, all[i]], i);
};
build([], 0);

if (process.argv.includes('--count')) console.log(keys.size);
else {
  const t0 = Date.now();
  const table: Record<string, number> = {};
  for (const k of [...keys].sort()) table[k] = measure(parsePhase(k));
  writeFileSync('src/rules/difficulty.json', JSON.stringify(table));
  console.log(keys.size, 'phases', Math.round((Date.now() - t0) / 1000) + 's');
}
