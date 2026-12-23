import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../worker/index';

const MAX_CHANGES = 20; // a literal on purpose: the app pushes this many at once
let env: Env;
let stop: () => Promise<void>;
beforeAll(async () => {
  const p = await getPlatformProxy<Env>({ persist: false });
  env = { DB: p.env.DB, PASSCODE: 'wild cards' };
  stop = p.dispose;
  const sql = readFileSync('migrations/0001_init.sql', 'utf8').replace(/--.*$/gm, '');
  for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await env.DB.prepare(s).run();
});
afterAll(() => stop());
beforeEach(async () => { await env.DB.batch([env.DB.prepare('DELETE FROM docs'), env.DB.prepare('DELETE FROM attempts')]); });

const post = (path: string, body: unknown, o: { cookie?: string; ip?: string; env?: Env } = {}) =>
  worker.fetch(new Request('https://x.test' + path, {
    method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'cf-connecting-ip': o.ip ?? '1.1.1.1', ...(o.cookie ? { cookie: o.cookie } : {}) },
  }), o.env ?? env);
const unlock = (passcode: string, ip?: string) => post('/api/unlock', { passcode }, { ip });
const cookie = async () => (await unlock('wild cards')).headers.get('set-cookie')!.split(';')[0];
const doc = (id: string, updatedAt: number, data: unknown = { v: updatedAt }, deleted = false) => ({ kind: 'profile', id, updatedAt, deleted, data: JSON.stringify(data) });
const sync = async (c: string, since: number, changes: unknown[] = []) => (await post('/api/sync', { since, changes }, { cookie: c })).json() as Promise<{ seq: number; more: boolean; docs: { id: string; updatedAt: number; deleted: boolean; data: any }[] }>;

describe('passcode', () => {
  it('refuses everything until one is set', async () => {
    for (const PASSCODE of [undefined, '', '  ']) {
      const e = { DB: env.DB, PASSCODE };
      expect((await post('/api/unlock', { passcode: '' }, { env: e })).status).toBe(503);
      expect((await post('/api/sync', { since: 0, changes: [] }, { env: e })).status).toBe(503);
    }
  });
  it('gives a locked-down cookie for the right one only', async () => {
    const ok = await unlock(' wild cards ');
    expect(ok.status).toBe(200);
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api']) expect(ok.headers.get('set-cookie')).toContain(part);
    expect(ok.headers.get('set-cookie')).not.toContain('wild');
    const bad = await unlock('Wild cards');
    expect(bad.status).toBe(401);
    expect(bad.headers.get('set-cookie')).toBeNull();
  });
  it('keeps sync shut without a valid cookie, and after the passcode changes', async () => {
    const c = await cookie();
    const go = (o: object) => post('/api/sync', { since: 0, changes: [] }, o);
    expect((await go({})).status).toBe(401);
    expect((await go({ cookie: 'pk_device=' })).status).toBe(401);
    expect((await go({ cookie: c.slice(0, -1) + (c.endsWith('0') ? '1' : '0') })).status).toBe(401);
    expect((await go({ cookie: c })).status).toBe(200);
    expect((await go({ cookie: 'a=b; ' + c })).status).toBe(200);
    expect((await go({ cookie: c, env: { ...env, PASSCODE: 'new' } })).status).toBe(401);
  });
  it('allows 5 wrong tries per address, then blocks even the right passcode, but not other addresses', async () => {
    const left = [];
    for (let i = 0; i < 5; i++) left.push(((await (await unlock('no')).json()) as any).left);
    expect(left).toEqual([4, 3, 2, 1, 0]);
    const blocked = await unlock('wild cards');
    expect(blocked.status).toBe(429);
    expect(+blocked.headers.get('retry-after')!).toBeGreaterThan(890);
    expect((await unlock('wild cards', '2.2.2.2')).status).toBe(200);
  });
  it('cannot be beaten by guessing in parallel', async () => {
    const codes = (await Promise.all(Array.from({ length: 20 }, () => unlock('no')))).map((r) => r.status);
    expect(codes.filter((s) => s === 401)).toHaveLength(5);
    expect(codes.filter((s) => s === 429)).toHaveLength(15);
  });
  it('opens again after the wait, and a success clears the count', async () => {
    for (let i = 0; i < 6; i++) await unlock('no');
    await env.DB.prepare('UPDATE attempts SET resets_at = ?').bind(Date.now() - 1).run();
    expect(((await (await unlock('no')).json()) as any).left).toBe(4);
    expect((await unlock('wild cards')).status).toBe(200);
    expect(((await (await unlock('no')).json()) as any).left).toBe(4);
  });
  it('limits guesses from many addresses together', async () => {
    const codes = [];
    for (let i = 0; i < 42; i++) codes.push((await unlock('no', '9.9.9.' + i)).status);
    expect(codes.indexOf(429)).toBe(40);
  });
  it('does not count successes toward the shared limit', async () => {
    for (let i = 0; i < 45; i++) expect((await unlock('wild cards', '8.8.8.' + i)).status).toBe(200);
  });
});

describe('sync', () => {
  it('passes a change from one device to another, once', async () => {
    const c = await cookie();
    await sync(c, 0, [doc('a', 10, { name: "O'Neil \"Ace\" 🃏" })]);
    const b = await sync(c, 0);
    expect(b.docs).toEqual([{ kind: 'profile', id: 'a', updatedAt: 10, deleted: false, data: { name: "O'Neil \"Ace\" 🃏" } }]);
    expect((await sync(c, b.seq)).docs).toEqual([]);
  });
  it('keeps the newest edit, whichever arrives last', async () => {
    const c = await cookie();
    await sync(c, 0, [doc('a', 20)]);
    await sync(c, 0, [doc('a', 15)]);
    expect((await sync(c, 0)).docs[0].data).toEqual({ v: 20 });
    const before = (await sync(c, 0)).seq;
    await sync(c, 0, [doc('a', 21, { v: 21 }, true)]);
    const after = await sync(c, before);
    expect(after.docs[0]).toMatchObject({ deleted: true, updatedAt: 21 });
  });
  it('pages through a lot of data without losing any', async () => {
    const c = await cookie();
    for (let p = 0; p < 7; p++) await sync(c, 0, Array.from({ length: p % 2 ? MAX_CHANGES : 13 }, (_, i) => doc(`${p}-${i}`, 5)));
    const seen = new Set<string>();
    let since = 0;
    let more = true;
    for (let n = 0; more && n < 20; n++) { const r = await sync(c, since); r.docs.forEach((d) => seen.add(d.id)); since = r.seq; more = r.more; }
    expect(more).toBe(false);
    expect(seen.size).toBe(4 * 13 + 3 * MAX_CHANGES);
  });
  it('refuses bad input without saving any of it', async () => {
    const c = await cookie();
    const go = async (body: unknown) => (await post('/api/sync', body, { cookie: c })).status;
    expect(await go('{')).toBe(400);
    expect(await go('null')).toBe(400);
    expect(await go({ since: 'x', changes: [] })).toBe(400);
    expect(await go({ since: 0, changes: [doc('a', 1), { ...doc('b', 1), kind: 'secret' }] })).toBe(400);
    expect(await go({ since: 0, changes: [doc('', 1)] })).toBe(400);
    expect(await go({ since: 0, changes: Array.from({ length: MAX_CHANGES + 1 }, (_, i) => doc('x' + i, 1)) })).toBe(400);
    expect(await go({ since: 0, changes: [doc('a', 1), { ...doc('b', 1), data: '{broken' }] })).toBe(500);
    expect(await go(JSON.stringify({ since: 0, changes: [doc('a', 1, 'x'.repeat(1_500_000))] }))).toBe(413);
    expect((await sync(c, 0)).docs).toEqual([]);
  });
  it('only answers POST on known paths', async () => {
    expect((await worker.fetch(new Request('https://x.test/api/sync'), env)).status).toBe(404);
    expect((await post('/api/other', {})).status).toBe(404);
  });
});
