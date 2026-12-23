import { dirtyDocs, getLocal, markClean, onEdit, setLocal, takeRemote, type Doc } from './store';

/** off: never unlocked on this device. locked: the passcode changed. setup: the server has no passcode yet. */
export type SyncState = 'off' | 'locked' | 'setup' | 'syncing' | 'ok' | 'offline';
const PUSH = 20;
const PUSH_BYTES = 700_000;

let state: SyncState = 'off';
let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const report = (s: SyncState) => { state = s; if (getLocal<SyncState | null>('syncState', null) !== s) setLocal('syncState', s); };
export const syncState = () => (getLocal('unlocked', false) || state !== 'off' ? state : 'off');

/** As many changes as fit in one push. A single oversized doc still goes alone. */
export function nextPush(all: Doc[]): { sent: Doc[]; changes: object[] } {
  const sent: Doc[] = [];
  const changes: object[] = [];
  let size = 0;
  for (const d of all) {
    const data = JSON.stringify(d.data);
    if (sent.length === PUSH || (sent.length && size + data.length > PUSH_BYTES)) break;
    size += data.length;
    sent.push(d);
    changes.push({ kind: d.kind, id: d.id, updatedAt: d.updatedAt, deleted: d.deleted, data });
  }
  return { sent, changes };
}

/** One request. False when the server will not talk to this device. */
async function exchange(sent: Doc[], changes: object[]): Promise<{ more: boolean } | false> {
  const res = await fetch('/api/sync', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ since: getLocal('since', 0), changes }),
  });
  if (res.status === 401) { setLocal('unlocked', false); report('locked'); return false; }
  if (res.status === 503) { report('setup'); return false; }
  if (!res.ok) throw new Error(`Sync failed: ${res.status}`);
  const body = (await res.json()) as { seq: number; more: boolean; docs: Omit<Doc, 'key' | 'dirty' | 'base'>[] };
  markClean(sent);
  // Another device carried on with this game: its rounds are newer than our undo steps, so those must go.
  if (takeRemote(body.docs).includes('game:' + getLocal<string | null>('live', null))) setLocal('past', []);
  setLocal('since', body.seq);
  return body;
}

async function once(): Promise<void> {
  // Look before sending: a game that moved on elsewhere must be compared with ours, not overwritten. (Checked once, just before sending.)
  for (let r; ; ) { r = await exchange([], []); if (!r) return; if (!r.more) break; }
  for (;;) {
    const { sent, changes } = nextPush(dirtyDocs());
    if (!sent.length) return report('ok');
    let r = await exchange(sent, changes);
    while (r && r.more) r = await exchange([], []);
    if (!r) return;
  }
}

/** Safe to call any time: runs never overlap, and a call during a run makes it go round once more. */
export function syncNow(): Promise<void> {
  if (!getLocal('unlocked', false)) return Promise.resolve();
  if (running) { again = true; return running; }
  report('syncing');
  running = once()
    .catch((e) => { console.warn(e); report('offline'); clearTimeout(timer); timer = setTimeout(syncNow, 60_000); })
    .finally(() => { running = null; if (again) { again = false; void syncNow(); } });
  return running;
}

/** Gets the latest before a game is continued here, but does not wait long: the table may have no connection. */
export const freshen = () => Promise.race([syncNow(), new Promise<void>((ok) => setTimeout(ok, 4000))]);

export type UnlockResult = { ok: true } | { ok: false; message: string };
export async function unlock(passcode: string): Promise<UnlockResult> {
  try {
    const res = await fetch('/api/unlock', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passcode }) });
    if (res.ok) { setLocal('unlocked', true); void syncNow(); return { ok: true }; }
    const b = (await res.json().catch(() => ({}))) as { error?: string; left?: number; seconds?: number };
    if (b.error === 'wrong') return { ok: false, message: b.left ? `That is not it. ${b.left} ${b.left === 1 ? 'try' : 'tries'} left.` : 'That is not it. Try again in 15 minutes.' };
    if (b.error === 'wait') return { ok: false, message: `Too many tries. Wait ${Math.ceil((b.seconds ?? 900) / 60)} minutes.` };
    if (b.error === 'setup') return { ok: false, message: 'The server has no passcode yet. See the setup steps in the README.' };
    return { ok: false, message: 'The server had a problem. Try again in a moment.' };
  } catch { return { ok: false, message: 'No connection. You can still play; sync will wait.' }; }
}

export function startSync() {
  onEdit(() => { clearTimeout(timer); timer = setTimeout(syncNow, 4000); });
  addEventListener('online', () => void syncNow());
  document.addEventListener('visibilitychange', () => void syncNow()); // on hide too: the last taps go out before the tablet sleeps
  setInterval(() => { if (!document.hidden) void syncNow(); }, 5 * 60_000);
  void syncNow();
}
