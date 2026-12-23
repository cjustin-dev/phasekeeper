import { useSyncExternalStore } from 'react';
import type { Game, Phase, Rules } from '../rules/types';

export type Profile = { name: string; photo: string | null; color: string; graphic: string };
export type RulesPreset = { name: string; rules: Rules };
export type PhaseList = { name: string; phases: Phase[] };
export type Kinds = { profile: Profile; game: Game; rules: RulesPreset; phases: PhaseList };
export type Kind = keyof Kinds;
export type Doc<K extends Kind = Kind> = { key: string; kind: K; id: string; updatedAt: number; deleted: boolean; dirty: boolean; data: Kinds[K] };

/** Everything lives in memory and is written through to IndexedDB, so the app never waits for storage or network. */
const docs = new Map<string, Doc>();
const local = new Map<string, unknown>(); // this device only, never synced
const listeners = new Set<() => void>();
const editListeners = new Set<() => void>();
let version = 0;
let db: IDBDatabase | null = null;
export let storageFailed = false;

const changed = () => { version++; listeners.forEach((f) => f()); };
const keyOf = (kind: Kind, id: string) => `${kind}:${id}`;

const failed = (e: unknown) => { console.error('Saving on this device failed', e); if (!storageFailed) { storageFailed = true; changed(); } };
function write(store: 'docs' | 'local', items: unknown[]) {
  if (!db || !items.length) return;
  try {
    const tx = db.transaction(store, 'readwrite');
    for (const x of items) tx.objectStore(store).put(x);
    tx.onerror = tx.onabort = () => failed(tx.error);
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
    d.forEach((x) => docs.set(x.key, x));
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
  const doc: Doc = { key, kind, id, updatedAt, deleted, dirty: true, data };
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
/** Marks pushed docs clean, unless they were edited again while the push was on its way. */
export function markClean(sent: Doc[]) {
  const clean = sent.filter((s) => docs.get(s.key)?.updatedAt === s.updatedAt).map((s) => ({ ...s, dirty: false }));
  clean.forEach((d) => docs.set(d.key, d));
  write('docs', clean);
}
/** Takes docs from the server that are newer than ours. Returns the keys that changed. */
export function takeRemote(incoming: Omit<Doc, 'key' | 'dirty'>[]): string[] {
  const newer = incoming
    .map((d): Doc => ({ ...d, key: keyOf(d.kind, d.id), dirty: false }))
    .filter((d) => d.updatedAt > (docs.get(d.key)?.updatedAt ?? 0));
  newer.forEach((d) => docs.set(d.key, d));
  write('docs', newer);
  if (newer.length) changed();
  return newer.map((d) => d.key);
}
