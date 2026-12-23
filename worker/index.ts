/** The API: unlock a device with the household passcode, and sync its saved data. Everything else is static files. */
export interface Env {
  DB: D1Database;
  PASSCODE?: string;
}

const COOKIE = 'pk_device';
const WINDOW_MS = 15 * 60_000;
const TRIES_PER_ADDRESS = 5;
const TRIES_TOTAL = 40;
const MAX_BODY = 1_500_000;
const MAX_CHANGES = 20;
const PAGE = 40; // must stay above MAX_CHANGES: a page always holds at least one whole push
const KINDS = ['profile', 'game', 'rules', 'phases'];

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

const text = new TextEncoder();
async function hmac(key: string, message: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', text.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, text.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** Compares without leaking where two strings differ: both sides are hashed first, so timing says nothing useful. */
async function same(a: string, b: string): Promise<boolean> {
  const salt = crypto.randomUUID();
  return (await hmac(salt, a)) === (await hmac(salt, b));
}
/** What an unlocked device keeps. It depends on the passcode, so changing the passcode locks every device out. */
const deviceToken = (passcode: string) => hmac(passcode, 'phasekeeper-device-v1');

async function unlock(req: Request, env: Env, passcode: string): Promise<Response> {
  const body = (await req.json().catch(() => null)) as { passcode?: unknown } | null;
  const given = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
  if (!given || given.length > 200) return json({ error: 'missing' }, 400);

  // Count the attempt before checking it, in one statement each, so parallel guesses cannot slip past the limit.
  const now = Date.now();
  const address = req.headers.get('cf-connecting-ip') ?? 'unknown';
  const count = (who: string) =>
    env.DB.prepare(
      `INSERT INTO attempts (who, tries, resets_at) VALUES (?1, 1, ?2)
       ON CONFLICT (who) DO UPDATE SET
         tries = CASE WHEN resets_at <= ?3 THEN 1 ELSE tries + 1 END,
         resets_at = CASE WHEN resets_at <= ?3 THEN ?2 ELSE resets_at END
       RETURNING tries, resets_at`,
    ).bind(who, now + WINDOW_MS, now);
  const [mine, all] = await env.DB.batch<{ tries: number; resets_at: number }>([count(address), count('all')]);
  const limited = [mine.results[0].tries > TRIES_PER_ADDRESS && mine, all.results[0].tries > TRIES_TOTAL && all].find((x) => x);
  if (limited) {
    const wait = Math.ceil((limited.results[0].resets_at - now) / 1000);
    return json({ error: 'wait', seconds: wait }, 429, { 'retry-after': String(wait) });
  }

  if (!(await same(given, passcode))) return json({ error: 'wrong', left: TRIES_PER_ADDRESS - mine.results[0].tries }, 401);

  await env.DB.batch([
    env.DB.prepare('DELETE FROM attempts WHERE who = ?1 OR resets_at <= ?2').bind(address, now),
    env.DB.prepare(`UPDATE attempts SET tries = tries - 1 WHERE who = 'all'`),
  ]);
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return json({ ok: true }, 200, {
    'set-cookie': `${COOKIE}=${await deviceToken(passcode)}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=34560000${secure}`,
  });
}

async function unlocked(req: Request, passcode: string): Promise<boolean> {
  const cookie = (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  return !!cookie && same(cookie.slice(COOKIE.length + 1), await deviceToken(passcode));
}

type Change = { kind: string; id: string; updatedAt: number; deleted: boolean; data: string };
const valid = (c: Change) =>
  !!c && KINDS.includes(c.kind) && typeof c.id === 'string' && c.id.length > 0 && c.id.length <= 64 &&
  Number.isSafeInteger(c.updatedAt) && typeof c.deleted === 'boolean' && typeof c.data === 'string';

async function sync(req: Request, env: Env): Promise<Response> {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: 'too big' }, 413);
  let body: { since?: unknown; changes?: unknown };
  try { body = JSON.parse(raw); } catch { return json({ error: 'bad request' }, 400); }
  const since = body?.since;
  const changes = body?.changes as Change[];
  if (!Number.isSafeInteger(since) || !Array.isArray(changes) || changes.length > MAX_CHANGES || !changes.every(valid)) return json({ error: 'bad request' }, 400);

  const read = env.DB.prepare('SELECT kind, id, updated_at, deleted, data, seq FROM docs WHERE seq > ?1 ORDER BY seq LIMIT ?2').bind(since, PAGE);
  let rows: { kind: string; id: string; updated_at: number; deleted: number; data: string; seq: number }[];
  if (changes.length) {
    // One statement for the whole push. A row is only replaced by a newer edit, and json(...) refuses broken data.
    const write = env.DB.prepare(
      `INSERT INTO docs (kind, id, updated_at, deleted, data, seq)
       SELECT value ->> 'kind', value ->> 'id', value ->> 'updatedAt', value ->> 'deleted', json(value ->> 'data'),
              (SELECT COALESCE(MAX(seq), 0) + 1 FROM docs)
       FROM json_each(?1) WHERE true
       ON CONFLICT (kind, id) DO UPDATE SET
         updated_at = excluded.updated_at, deleted = excluded.deleted, data = excluded.data, seq = excluded.seq
       WHERE excluded.updated_at > docs.updated_at`,
    ).bind(JSON.stringify(changes));
    rows = (await env.DB.batch<(typeof rows)[number]>([write, read]))[1].results;
  } else rows = (await read.all<(typeof rows)[number]>()).results;

  // One push shares one seq. If the page is full, leave the last seq for the next page so none of it is lost.
  const more = rows.length === PAGE;
  if (more) rows = rows.filter((r) => r.seq !== rows[rows.length - 1].seq);
  const next = rows.length ? rows[rows.length - 1].seq : since;
  // `data` is already JSON, so it is pasted in rather than parsed and written again (free plan: 10 ms of CPU).
  const docs = rows.map((r) => `{"kind":${JSON.stringify(r.kind)},"id":${JSON.stringify(r.id)},"updatedAt":${r.updated_at},"deleted":${r.deleted === 1},"data":${r.data}}`);
  return new Response(`{"seq":${next},"more":${more},"docs":[${docs.join(',')}]}`, {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (!pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    // Fail closed: with no passcode set, nothing can be read or written.
    const passcode = env.PASSCODE?.trim();
    if (!passcode) return json({ error: 'setup' }, 503);
    if (req.method !== 'POST') return json({ error: 'not found' }, 404);
    try {
      if (pathname === '/api/unlock') return await unlock(req, env, passcode);
      if (pathname === '/api/sync') return (await unlocked(req, passcode)) ? await sync(req, env) : json({ error: 'locked' }, 401);
      return json({ error: 'not found' }, 404);
    } catch (e) {
      console.error(e);
      return json({ error: 'server' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
