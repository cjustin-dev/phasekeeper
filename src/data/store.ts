import { useSyncExternalStore } from 'react';
import { withDefaults } from '../rules/rules';
import type { Game, Phase, Rules } from '../rules/types';

export type Profile = { name: string; photo: string | null; color: string; graphic: string };
export type RulesPreset = { name: string; rules: Rules };
export type PhaseList = { name: string; phases: Phase[] };
export type Kinds = { profile: Profile; game: Game; rules: RulesPreset; phases: PhaseList };
export type Kind = keyof Kinds;
export type Doc<K extends Kind = Kind> = { key: string; kind: K; id: string; updatedAt: number; deleted: boolean; dirty: boolean; data: Kinds[K]; /** updatedAt of the server copy this one was made from, 0 if never synced */ base: number };

/** Everything lives in memory and is written through to IndexedDB, so the app never waits for storage or network. */
const docs = new Map<string, Doc>();
const local = new Map<string, unknown>(); // this device only, never synced
const listeners = new Set<() => void>();
const editListeners = new Set<() => void>();
let version = 0;
let db: IDBDatabase | null = null;
export let storageFailed = false;

const changed = () => { version++; listeners.forEach((f) => f()); };
/** Games saved before a rule setting existed get its default. */
const complete = (d: Doc): Doc => (d.kind === 'game' ? { ...d, data: { ...(d.data as Game), rules: withDefaults((d.data as Game).rules) } } : d);
const keyOf = (kind: Kind, id: string) => `${kind}:${id}`;

const failed = (e: unknown) => { console.error('Saving on this device failed', e); if (!storageFailed) { storageFailed = true; changed(); } };
function write(store: 'docs' | 'local', items: unknown[]) {
  if (!db || !items.length) return;
  try {
    const tx = db.transaction(store, 'readwrite');
    for (const x of items) tx.objectStore(store).put(x);
    tx.onerror = tx.onabort = () => failed(tx.error);
    tx.commit?.(); // save now: without this, closing the app right after a tap can lose that tap
  } catch (e) { failed(e); }
}

export async function load(): Promise<void> {
  try {
    db = await new Promise<IDBDatabase>((ok, no) => {
      const r = indexedDB.open('phasekeeper', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('docs', { keyPath: 'key' }); r.result.createObjectStore('local', { keyPath: 'key' }); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    const all = <T,>(store: string) => new Promise<T[]>((ok, no) => {
      const r = db!.transaction(store).objectStore(store).getAll();
      r.onsuccess = () => ok(r.result as T[]);
      r.onerror = () => no(r.error);
    });
    const [d, l] = await Promise.all([all<Doc>('docs'), all<{ key: string; value: unknown }>('local')]);
    d.forEach((x) => docs.set(x.key, complete(x)));
    l.forEach((x) => local.set(x.key, x.value));
    void navigator.storage?.persist?.();
  } catch (e) { failed(e); }
  changed();
}

export const useStore = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => version);
export const onEdit = (f: () => void) => { editListeners.add(f); };

export const get = <K extends Kind>(kind: K, id: string): Kinds[K] | null => {
  const d = docs.get(keyOf(kind, id));
  return d && !d.deleted ? (d.data as Kinds[K]) : null;
};
export const list = <K extends Kind>(kind: K): { id: string; data: Kinds[K] }[] =>
  [...docs.values()].filter((d) => d.kind === kind && !d.deleted).map((d) => ({ id: d.id, data: d.data as Kinds[K] }));

function edit(kind: Kind, id: string, data: Kinds[Kind], deleted: boolean) {
  const key = keyOf(kind, id);
  // Always later than the version we have, so a device with a slow clock can still change something.
  const updatedAt = Math.max(Date.now(), (docs.get(key)?.updatedAt ?? 0) + 1);
  const doc: Doc = { key, kind, id, updatedAt, deleted, dirty: true, data, base: docs.get(key)?.base ?? 0 };
  docs.set(key, doc);
  write('docs', [doc]);
  changed();
  editListeners.forEach((f) => f());
}
export const put = <K extends Kind>(kind: K, id: string, data: Kinds[K]) => edit(kind, id, data, false);
export const remove = (kind: Kind, id: string) => { const d = docs.get(keyOf(kind, id)); if (d) edit(kind, id, d.data, true); };

export const getLocal = <T,>(key: string, fallback: T): T => (local.has(key) ? (local.get(key) as T) : fallback);
export function setLocal(key: string, value: unknown) {
  local.set(key, value);
  write('local', [{ key, value }]);
  changed();
}

// --- used by sync ---
export const dirtyDocs = () => [...docs.values()].filter((d) => d.dirty);
/** Notes that the server has these versions. A doc edited again while the push was on its way stays dirty. */
export function markClean(sent: Doc[]) {
  const seen = sent.flatMap((s) => {
    const d = docs.get(s.key);
    return d ? [{ ...d, base: s.updatedAt, dirty: d.updatedAt !== s.updatedAt }] : [];
  });
  seen.forEach((d) => docs.set(d.key, d));
  write('docs', seen);
}

/**
 * Takes what the server has. The newest edit wins, with one exception: when a game was changed here and on another
 * device since they last synced, the copy with more finished rounds wins, so a stale device cannot wipe out an evening.
 * Returns the keys that were replaced here.
 */
export function takeRemote(incoming: Omit<Doc, 'key' | 'dirty' | 'base'>[]): string[] {
  const saved: Doc[] = [];
  const replaced: string[] = [];
  for (const r of incoming) {
    const remote = complete({ ...r, key: keyOf(r.kind, r.id), dirty: false, base: r.updatedAt });
    const mine = docs.get(remote.key);
    if (mine && mine.updatedAt === remote.updatedAt) continue;
    const conflict = mine?.dirty && mine.base !== remote.updatedAt;
    if (conflict && mine.kind === 'game' && !mine.deleted && !remote.deleted) {
      const ahead = (mine.data as Game).rounds.length - (remote.data as Game).rounds.length;
      if (ahead > 0 || (ahead === 0 && mine.updatedAt > remote.updatedAt)) {
        saved.push({ ...mine, base: remote.updatedAt, updatedAt: Math.max(mine.updatedAt, remote.updatedAt + 1) });
        continue;
      }
    } else if (mine && mine.updatedAt > remote.updatedAt) continue;
    saved.push(remote);
    replaced.push(remote.key);
  }
  saved.forEach((d) => docs.set(d.key, d));
  write('docs', saved);
  if (saved.length) changed();
  return replaced;
}
