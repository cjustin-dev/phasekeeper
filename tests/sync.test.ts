import { beforeEach, describe, expect, it, vi } from 'vitest';

// A tiny stand-in for the server: newest edit wins, everything after `since` comes back.
type Row = { kind: string; id: string; updatedAt: number; deleted: boolean; data: unknown; seq: number };
let rows: Map<string, Row>;
let seq: number;
let status: number;
let during: (() => void) | null;
let calls: { since: number; changes: any[] }[];
const server = async (_: string, init: RequestInit) => {
  const body = JSON.parse(init.body as string);
  if (status !== 200) return new Response('{}', { status });
  calls.push(body);
  if (body.changes.length) { during?.(); during = null; } // something the player does while a push is on its way
  seq++;
  for (const c of body.changes) {
    const old = rows.get(c.kind + c.id);
    if (!old || c.updatedAt > old.updatedAt) rows.set(c.kind + c.id, { ...c, data: JSON.parse(c.data), seq });
  }
  const docs = [...rows.values()].filter((r) => r.seq > body.since);
  return Response.json({ seq: docs.length ? seq : body.since, more: false, docs });
};
/** A fresh device: its own memory, the same server. */
const device = async () => {
  vi.resetModules();
  const store = await import('../src/data/store');
  const sync = await import('../src/data/sync');
  const live = await import('../src/data/live');
  store.setLocal('unlocked', true);
  return { ...store, ...sync, ...live };
};
const who = (name: string) => ({ name, photo: null, color: 'red', graphic: 'sun' });
beforeEach(() => { rows = new Map(); seq = 0; status = 200; during = null; calls = []; vi.stubGlobal('fetch', server); vi.spyOn(console, 'warn').mockImplementation(() => {}); });

describe('sync', () => {
  it('carries edits and removals between devices', async () => {
    const a = await device();
    const b = await device();
    a.put('profile', 'n', who('Nora')); await a.syncNow(); await b.syncNow();
    expect(b.get('profile', 'n')?.name).toBe('Nora');
    b.remove('profile', 'n'); await b.syncNow(); await a.syncNow();
    expect(a.get('profile', 'n')).toBeNull();
    expect(a.syncState()).toBe('ok');
  });
  it('an edit made while a push is on its way still goes out', async () => {
    const a = await device();
    a.put('profile', 'n', who('Nora'));
    during = () => a.put('profile', 'n', who('Nora B'));
    await a.syncNow();
    expect((rows.get('profilen')!.data as any).name).toBe('Nora B');
    expect(a.get('profile', 'n')?.name).toBe('Nora B');
    expect(a.dirtyDocs()).toHaveLength(0);
  });
  it('an idle device does not push its old copy over a newer one', async () => {
    const a = await device();
    const b = await device();
    a.put('profile', 'n', who('old')); await a.syncNow(); await b.syncNow();
    b.put('profile', 'n', who('new')); await b.syncNow();
    calls = [];
    await a.syncNow();
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.flatMap((c) => c.changes)).toEqual([]);
    expect(a.get('profile', 'n')?.name).toBe('new');
  });
  it('a device with a slow clock can still change what it has seen', async () => {
    const a = await device();
    rows.set('profilen', { kind: 'profile', id: 'n', updatedAt: Date.now() + 9e6, deleted: false, data: who('future'), seq: ++seq });
    await a.syncNow();
    a.put('profile', 'n', who('mine')); await a.syncNow();
    expect((rows.get('profilen')!.data as any).name).toBe('mine');
  });
  it('keeps changes when offline or locked out, and sends them later', async () => {
    const a = await device();
    a.put('profile', 'n', who('Nora'));
    status = 500; await a.syncNow();
    expect([a.syncState(), a.dirtyDocs().length]).toEqual(['offline', 1]);
    status = 401; await a.syncNow();
    expect([a.syncState(), a.dirtyDocs().length]).toEqual(['locked', 1]);
    status = 200; a.setLocal('unlocked', true); await a.syncNow();
    expect([a.syncState(), a.dirtyDocs().length, rows.size]).toEqual(['ok', 0, 1]);
  });
  it('sends many changes in pushes the server accepts', async () => {
    const a = await device();
    for (let i = 0; i < 45; i++) a.put('profile', 'p' + i, { ...who('P' + i), photo: 'x'.repeat(i < 5 ? 300_000 : 10) });
    await a.syncNow();
    expect(rows.size).toBe(45);
    for (const c of calls) { expect(c.changes.length).toBeLessThanOrEqual(20); expect(JSON.stringify(c).length).toBeLessThan(1_500_000); }
  });
  it('a stale copy of a game never replaces one with more rounds', async () => {
    const a = await device();
    const b = await device();
    const { newGame, layDown, goOut, confirmHand, editHand } = await import('../src/rules/engine');
    const { OFFICIAL } = await import('../src/rules/rules');
    const { OFFICIAL_PHASES } = await import('../src/rules/phases');
    const seat = { profileId: null, name: 'A', color: 'red', graphic: 'sun' };
    const round = (d: typeof a) => { d.act((g) => goOut(g, 0)); d.act((g) => confirmHand(editHand(g, 1, { cards: [1] }), 1)); };
    a.openGame(newGame({ id: 'g', now: 1, seats: [seat, seat], phases: OFFICIAL_PHASES, rules: OFFICIAL, rulesName: '', phasesName: '' }));
    round(a); await a.syncNow(); await b.syncNow();
    round(a); round(a); await a.syncNow();
    // the phone still has round 1; it is tapped before it syncs, and its edit is the newest
    const later = () => new Promise((ok) => setTimeout(ok, 40)); // so the tap below really is the newest edit
    b.resumeGame('g'); await later(); b.act((g) => layDown(g, 1)); await b.syncNow(); await a.syncNow();
    for (const d of [a, b]) expect(d.liveGame()!.rounds).toHaveLength(3);
    expect(b.past()).toEqual([]);
    // the other way round: rounds played offline survive a stray tap elsewhere that synced first
    round(a); round(a); await later();
    b.act((g) => layDown(g, 1)); await b.syncNow(); await a.syncNow(); await b.syncNow();
    for (const d of [a, b]) expect(d.liveGame()!.rounds).toHaveLength(5);
    expect(a.past().length).toBeGreaterThan(0);
    // undo on one device is not a conflict: going back a round still syncs
    a.undo(); a.undo(); await a.syncNow(); await b.syncNow();
    expect(b.liveGame()!.rounds).toHaveLength(4);
  });
  it('an undo made while the round was being sent is not a conflict', async () => {
    const a = await device();
    const { newGame, goOut, confirmHand, editHand } = await import('../src/rules/engine');
    const { OFFICIAL } = await import('../src/rules/rules');
    const { OFFICIAL_PHASES } = await import('../src/rules/phases');
    const seat = { profileId: null, name: 'A', color: 'red', graphic: 'sun' };
    a.openGame(newGame({ id: 'g', now: 1, seats: [seat, seat], phases: OFFICIAL_PHASES, rules: OFFICIAL, rulesName: '', phasesName: '' }));
    a.act((g) => goOut(g, 0)); a.act((g) => confirmHand(editHand(g, 1, { cards: [1] }), 1));
    during = () => a.undo();
    await a.syncNow();
    expect(a.liveGame()!.rounds).toHaveLength(0);
    expect((rows.get('gameg')!.data as { rounds: unknown[] }).rounds).toHaveLength(0);
  });
  it('undo leaves the cards other players are counting alone', async () => {
    const a = await device();
    const { newGame, goOut, confirmHand, editHand } = await import('../src/rules/engine');
    const { OFFICIAL } = await import('../src/rules/rules');
    const { OFFICIAL_PHASES } = await import('../src/rules/phases');
    const seat = { profileId: null, name: 'A', color: 'red', graphic: 'sun' };
    a.openGame(newGame({ id: 'g', now: 1, seats: [seat, seat, seat], phases: OFFICIAL_PHASES, rules: OFFICIAL, rulesName: '', phasesName: '' }));
    a.act((g) => goOut(g, 0));
    a.act((g) => editHand(g, 1, { cards: [5] }), false);
    a.act((g) => confirmHand(g, 1));
    a.act((g) => editHand(g, 2, { cards: ['W', 3], phased: true }), false);
    a.undo();
    expect(a.liveGame()!.current.map((c) => [c.entry.cards, c.entry.phased, c.done])).toEqual([[[], true, true], [[5], false, false], [['W', 3], true, false]]);
    a.undo(); // the step before that is "Go out": back to play, nothing scored
    expect(a.liveGame()!.mode).toBe('play');
    expect(a.liveGame()!.current.map((c) => c.entry.cards)).toEqual([[], [], []]);
  });
  it('fills in rule settings a game was saved without', async () => {
    const a = await device();
    rows.set('gameg', { kind: 'game', id: 'g', updatedAt: 5, deleted: false, data: { rounds: [], rules: { low: 7 } }, seq: ++seq });
    await a.syncNow();
    expect(a.get('game', 'g')!.rules).toMatchObject({ low: 7, wild: 25, onFail: 'repeat' });
  });
  it('drops undo steps when another device carried on with the game', async () => {
    const a = await device();
    const b = await device();
    const { newGame, layDown } = await import('../src/rules/engine');
    const { OFFICIAL } = await import('../src/rules/rules');
    const { OFFICIAL_PHASES } = await import('../src/rules/phases');
    const seat = { profileId: null, name: 'A', color: 'red', graphic: 'sun' };
    a.openGame(newGame({ id: 'g', now: 1, seats: [seat, seat], phases: OFFICIAL_PHASES, rules: OFFICIAL, rulesName: '', phasesName: '' }));
    a.act((g) => layDown(g, 0));
    expect(a.past()).toHaveLength(1);
    await a.syncNow(); await a.syncNow();
    expect(a.past()).toHaveLength(1);
    await b.syncNow(); b.resumeGame('g'); b.act((g) => layDown(g, 1)); await b.syncNow();
    await a.syncNow();
    expect(a.liveGame()!.current.map((c) => c.entry.phased)).toEqual([true, true]);
    expect(a.past()).toEqual([]);
    a.undo();
    expect(a.liveGame()!.current[1].entry.phased).toBe(true);
  });
});
