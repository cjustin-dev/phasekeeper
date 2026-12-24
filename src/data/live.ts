import { compute, stampFinish } from '../rules/engine';
import type { Game } from '../rules/types';
import { get, getLocal, put, setLocal } from './store';

/** The game on this device's table, with the steps needed to undo. */
const MAX_UNDO = 30;

export const liveId = () => getLocal<string | null>('live', null);
export const liveGame = (): Game | null => { const id = liveId(); return id ? get('game', id) : null; };
export const past = () => getLocal<Game[]>('past', []);

export function openGame(g: Game) {
  setLocal('past', []);
  setLocal('live', g.id);
  put('game', g.id, g);
}
export function resumeGame(id: string) {
  if (liveId() === id) return;
  setLocal('past', []);
  setLocal('live', id);
}

type Watcher = (before: Game, after: Game) => void;
const watchers = new Set<Watcher>();
/** Hears every change made by a tap here. Undo and changes from other devices do not count. */
export const onAct = (f: Watcher) => { watchers.add(f); return () => { watchers.delete(f); }; };

/** Applies a change to the live game. Card taps pass undoable=false: "Take back" covers those. */
export function act(change: (g: Game) => Game, undoable = true) {
  const g = liveGame();
  if (!g) return;
  const next = stampFinish(change(g), Date.now());
  if (next === g) return;
  if (undoable) setLocal('past', [...past(), g].slice(-MAX_UNDO));
  put('game', g.id, next);
  watchers.forEach((f) => f(g, next));
}

export function undo() {
  const steps = past();
  const last = steps[steps.length - 1];
  if (!last) return;
  setLocal('past', steps.slice(0, -1));
  // Card taps are not steps of their own, so hands the others are still counting stay as they are now.
  const now = liveGame();
  const counting = now?.mode === 'score' && last.mode === 'score' && now.rounds.length === last.rounds.length;
  put('game', last.id, counting ? { ...last, current: last.current.map((c, i) => (c.done || now.current[i].done ? c : now.current[i])) } : last);
}

/** "Not me": back to the moment before the round was ended. */
export function reopenRound() {
  const g = liveGame();
  if (g?.mode !== 'score') return;
  const steps = past();
  const i = steps.findLastIndex((s) => s.mode === 'play');
  if (i >= 0 && steps[i].rounds.length === g.rounds.length) {
    setLocal('past', steps.slice(0, i));
    put('game', g.id, steps[i]);
  } else act((x) => ({ ...x, mode: 'play', current: x.current.map(() => ({ entry: { cards: [], typed: null, phased: false, out: false }, done: false })) }));
}

export const isOver = (g: Game) => compute(g).winners !== null;
