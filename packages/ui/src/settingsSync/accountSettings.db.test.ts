import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * SETTINGS THAT FOLLOW THE ACCOUNT, EXECUTED (R-SETTINGS-SYNC-01). PGlite runs 2026-12-30-account-settings.sql and
 * checks on real Postgres: `sync_account_settings` merges per setting by the newer time, an empty call only reads, a
 * guest and a signed-out caller are refused, a clock running ahead is capped, malformed entries are skipped, a player
 * reads only their own row, and no API role can write the table directly.
 */
const SQL = readFileSync(join(__dirname, '../../../../supabase/migrations/2026-12-30-account-settings.sql'), 'utf8');

const STUB = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant usage on schema public to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated;
  grant execute on function auth.jwt() to anon, authenticated;
  -- Hosted Supabase's default privileges, so the tests prove the migration's revokes, not the stub's silence.
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
`;

let db: PGlite;
let seq = 0;
type Entry = { v: unknown; t: number };
type Answer = { status: string; settings?: Record<string, Entry> };

async function newUser(): Promise<string> {
  const u = `00000000-0000-0000-0000-${String(++seq).padStart(12, '0')}`;
  await db.query('insert into auth.users (id) values ($1)', [u]);
  return u;
}
async function as<T>(role: 'authenticated' | 'anon', u: string | null, claims: object, run: () => Promise<T>): Promise<T> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [u ?? '', JSON.stringify(claims)]);
  await db.exec(`set role ${role};`);
  try { return await run(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false);`); }
}
const sync = (u: string, changes: object, claims: object = {}): Promise<Answer> =>
  as('authenticated', u, claims, async () => (await db.query<{ r: Answer }>('select public.sync_account_settings($1::jsonb) as r', [JSON.stringify(changes)])).rows[0]!.r);
async function raises(run: () => Promise<unknown>): Promise<string> {
  try { await run(); } catch (e) { return String((e as Error).message); }
  return 'no error';
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(SQL);
  await db.exec(SQL); // idempotent: a re-run changes nothing
}, 120_000);
afterAll(async () => { await db?.close(); });

describe('sync_account_settings', () => {
  it('stores a change and returns the merged map; an empty call only reads', async () => {
    const u = await newUser();
    expect(await sync(u, {})).toEqual({ status: 'ok', settings: {} });
    expect((await db.query('select 1 from public.account_settings where user_id = $1', [u])).rows).toHaveLength(0); // a read makes no row
    const a = await sync(u, { 'social.spectatorMessages': { v: true, t: 1000 } });
    expect(a).toEqual({ status: 'ok', settings: { 'social.spectatorMessages': { v: true, t: 1000 } } });
    expect(await sync(u, {})).toEqual(a);
  });

  it('per setting, the newer change wins; settings not sent keep their value', async () => {
    const u = await newUser();
    await sync(u, { 'audio.music': { v: 0.2, t: 2000 }, 'social.lobbyChat': { v: false, t: 2000 } });
    const r = await sync(u, { 'audio.music': { v: 0.9, t: 1500 }, 'social.lobbyChat': { v: true, t: 2500 }, spectating: { v: { autoFollow: true }, t: 5 } });
    expect(r.settings).toEqual({
      'audio.music': { v: 0.2, t: 2000 }, // the older change lost
      'social.lobbyChat': { v: true, t: 2500 }, // the newer change won
      spectating: { v: { autoFollow: true }, t: 5 },
    });
    // An equal time does not replace what is stored (the first to arrive stays).
    expect((await sync(u, { 'audio.music': { v: 0.5, t: 2000 } })).settings!['audio.music']).toEqual({ v: 0.2, t: 2000 });
  });

  it('a time from a clock running ahead is capped at the server clock plus a minute', async () => {
    const u = await newUser();
    const far = Date.now() + 10 * 365 * 86_400_000;
    const r = await sync(u, { 'audio.music': { v: 0.1, t: far } });
    const t = r.settings!['audio.music']!.t;
    expect(t).toBeLessThan(Date.now() + 120_000);
    expect(t).toBeGreaterThan(Date.now() - 120_000);
  });

  it('malformed entries are skipped, never stored', async () => {
    const u = await newUser();
    const r = await sync(u, {
      'Bad Key': { v: 1, t: 5 }, noTime: { v: 1 }, noValue: { t: 5 }, zero: { v: 1, t: 0 }, text: 'x', textTime: { v: 1, t: '5' },
      ok: { v: null, t: 7.9 },
    });
    expect(r.settings).toEqual({ ok: { v: null, t: 7 } });
  });

  it('refuses a guest and a caller with no session; rejects a payload that is not an object or is too big', async () => {
    const u = await newUser();
    expect(await sync(u, { a: { v: 1, t: 5 } }, { is_anonymous: true })).toEqual({ status: 'refused' });
    expect(await as('authenticated', null, {}, async () => (await db.query<{ r: Answer }>(`select public.sync_account_settings('{}'::jsonb) as r`)).rows[0]!.r)).toEqual({ status: 'refused' });
    expect((await db.query('select 1 from public.account_settings where user_id = $1', [u])).rows).toHaveLength(0);
    expect(await raises(() => sync(u, [1, 2]))).toMatch(/bad_arguments/);
    expect(await raises(() => sync(u, { big: { v: Array.from({ length: 9000 }, (_, i) => `x${i}-${i * 7919}`), t: 5 } }))).toMatch(/bad_arguments/);
    const many = Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`k${i}`, { v: 1, t: 5 }]));
    expect(await raises(() => sync(u, many))).toMatch(/bad_arguments/);
  });

  it('a player reads only their own row, cannot write the table, and anon cannot call the function', async () => {
    const a = await newUser();
    const b = await newUser();
    await sync(a, { 'audio.music': { v: 0.2, t: 2000 } });
    await sync(b, { 'audio.music': { v: 0.8, t: 2000 } });
    const seen = await as('authenticated', a, {}, async () => (await db.query<{ user_id: string }>('select user_id from public.account_settings')).rows);
    expect(seen).toEqual([{ user_id: a }]);
    expect(await raises(() => as('authenticated', a, {}, () => db.query(`update public.account_settings set settings = '{}'::jsonb`)))).toMatch(/permission denied/);
    expect(await raises(() => as('authenticated', a, {}, () => db.query('delete from public.account_settings')))).toMatch(/permission denied/);
    expect(await raises(() => as('anon', null, {}, () => db.query(`select public.sync_account_settings('{}'::jsonb)`)))).toMatch(/permission denied/);
    expect(await raises(() => as('anon', null, {}, () => db.query('select * from public.account_settings')))).toMatch(/permission denied/);
  });
});
