import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * ACCOUNT ERASURE, REPORTS AND DIAGNOSTICS, EXECUTED (R-ACCOUNT-DELETE-03, owner 2026-12-14: "Fix them").
 * PGlite with the tables that hold a player's id WITHOUT a foreign key. All three migrations run twice. Proves:
 *  - after a purge, the deleted player's id appears in none of those tables, and their name in none of the rows
 *    about them; another player's rows are untouched;
 *  - crash reports and bug reports stay (tied to nobody); reports and flags about the deleted player go;
 *  - the moderation log keeps the action and loses the id and names;
 *  - expiry: crash reports past 180 days and client write-failures past 90 days go, newer ones stay, in batches;
 *  - a database with none of these tables still purges.
 */
const mig = (f: string): string => readFileSync(join(__dirname, '../../../supabase/migrations', f), 'utf8');
const ALL = mig('2027-01-02-account-deletion.sql') + mig('2027-01-03-account-erasure.sql') + mig('2027-01-04-account-erasure-reports.sql');
const AUTH = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text, is_anonymous boolean not null default false);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
`;
const TABLES = `
  create schema moderation; create schema ops;
  create table public.client_crash_reports (id bigint generated always as identity primary key, created_at timestamptz not null default now(), user_id uuid, ua text, payload jsonb);
  create table public.bug_reports (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete set null, description text, report jsonb);
  create table public.dm_reports (id uuid primary key default gen_random_uuid(), reporter uuid not null references auth.users on delete cascade, sender uuid not null, body text);
  create table moderation.lobby_chat_reports (id bigint generated always as identity primary key, reporter uuid not null, reported uuid not null, body text);
  create table moderation.name_flags (id uuid primary key default gen_random_uuid(), kind text, target_id text, name text, owner_user uuid);
  create table moderation.name_resets (kind text, target_id text, name_key text, primary key (kind, target_id, name_key));
  create table moderation.log (id bigint generated always as identity primary key, at timestamptz not null default now(), actor text, action text, kind text, target_id text, before jsonb, after jsonb);
  create table ops.events (id bigserial primary key, at timestamptz not null default now(), source text not null, kind text not null, key text, detail jsonb);
`;
const U = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const TABLE_NAMES = ['public.client_crash_reports', 'public.bug_reports', 'public.dm_reports', 'moderation.lobby_chat_reports',
  'moderation.name_flags', 'moderation.name_resets', 'moderation.log', 'ops.events'];
/** The deleted player's name. The checks search whole rows for it, random row ids included, and an id is made of 0-9
 *  and a-f: a name like "Ada" turned up inside one by chance and failed the test (2026-12-15). Keep letters past f. */
const GONE = 'Zorro';
let db: PGlite;

async function n(sql: string, params: unknown[] = []): Promise<number> {
  return (await db.query<{ n: number }>(`select count(*)::int as n from ${sql}`, params)).rows[0]!.n;
}
async function seed(d: PGlite, who: number, name: string, other: number): Promise<void> {
  const q = (sql: string, p: unknown[]): Promise<unknown> => d.query(sql, p);
  await q(`insert into public.client_crash_reports (user_id, ua, payload) values ($1, 'UA', '{"e":"boom"}')`, [U(who)]);
  await q(`insert into public.bug_reports (user_id, description, report) values ($1, 'cards overlap', $2)`, [U(who), JSON.stringify({
    description: 'cards overlap', context: { seed: 7 },
    client: { accountUserId: U(who), playerName: name, userAgent: 'UA', locale: 'en-US', sessionId: 's1', viewport: { w: 800 } },
  })]);
  await q(`insert into public.dm_reports (reporter, sender, body) values ($1, $2, 'rude')`, [U(other), U(who)]);
  await q(`insert into moderation.lobby_chat_reports (reporter, reported, body) values ($1, $2, 'a'), ($2, $1, 'b')`, [U(who), U(other)]);
  await q(`insert into moderation.name_flags (kind, target_id, name, owner_user) values ('account', $1, $2, $3)`, [U(who), name, U(who)]);
  await q(`insert into moderation.name_resets (kind, target_id, name_key) values ('account', $1, $2)`, [U(who), name.toLowerCase()]);
  await q(`insert into moderation.log (actor, action, kind, target_id, before, after) values ('mod', 'reset_name', 'account', $1, $2, '{"name":"Player"}')`, [U(who), JSON.stringify({ name })]);
  await q(`insert into ops.events (source, kind, key, detail) values ('client', 'write_failure', 'k', $1)`, [JSON.stringify({ user: U(who), write: 'boards' })]);
}
async function purge(d: PGlite, who: number): Promise<number> {
  await d.query(`select set_config('test.uid', $1, false)`, [U(who)]);
  await d.query('select public.request_account_deletion()');
  await d.query(`update public.account_deletions set purge_after = now() - interval '1 minute' where user_id = $1`, [U(who)]);
  return (await d.query<{ r: number }>('select maint.account_purge_run() as r')).rows[0]!.r;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(AUTH + TABLES);
  await db.exec(ALL); await db.exec(ALL);
  await db.query(`insert into auth.users (id) values ($1), ($2)`, [U(1), U(2)]);
  await seed(db, 1, GONE, 2);
  await seed(db, 2, 'Bo', 1);
  expect(await purge(db, 1)).toBe(1);
});
afterAll(async () => { await db.close(); });

describe('the purge leaves no id behind in the report tables', () => {
  it('the deleted id is in no row of any of them', async () => {
    for (const t of TABLE_NAMES) expect(await n(`${t} x where row_to_json(x)::text like $1`, [`%${U(1)}%`]), t).toBe(0);
  });

  it('the deleted name is in no moderation or bug-report row about them', async () => {
    for (const t of ['public.bug_reports', 'moderation.name_flags', 'moderation.name_resets', 'moderation.log'])
      expect(await n(`${t} x where row_to_json(x)::text ilike $1`, [`%${GONE}%`]), t).toBe(0);
  });

  it('the crash report and the bug report stay, tied to nobody, with the useful parts intact', async () => {
    expect(await n(`public.client_crash_reports where user_id is null and payload ->> 'e' = 'boom'`)).toBe(1);
    const bug = (await db.query<{ report: { description: string; context: unknown; client: Record<string, unknown> } }>(
      `select report from public.bug_reports where user_id is null`)).rows;
    expect(bug).toHaveLength(1);
    expect(bug[0]!.report.description).toBe('cards overlap');
    expect(bug[0]!.report.context).toEqual({ seed: 7 });
    expect(bug[0]!.report.client).toEqual({ viewport: { w: 800 } });
  });

  it('the moderation log keeps the action and loses the id and the names', async () => {
    const row = (await db.query(`select actor, action, kind, target_id, before, after from moderation.log where target_id is null`)).rows;
    expect(row).toEqual([{ actor: 'mod', action: 'reset_name', kind: 'account', target_id: null, before: null, after: null }]);
  });

  it('the other player keeps every row of their own', async () => {
    expect(await n(`public.client_crash_reports where user_id = $1`, [U(2)])).toBe(1);
    const bo = (await db.query<{ c: Record<string, unknown> }>(`select report -> 'client' as c from public.bug_reports where user_id = $1`, [U(2)])).rows;
    expect(bo[0]!.c).toMatchObject({ accountUserId: U(2), playerName: 'Bo', userAgent: 'UA' });
    expect(await n(`moderation.name_flags where owner_user = $1`, [U(2)])).toBe(1);
    expect(await n(`moderation.name_resets where target_id = $1`, [U(2)])).toBe(1);
    expect(await n(`moderation.log where target_id = $1 and before is not null`, [U(2)])).toBe(1);
    expect(await n(`ops.events where detail ->> 'user' = $1`, [U(2)])).toBe(1);
  });
});

describe('expiry', () => {
  it('crash reports past 180 days and write failures past 90 days go; newer ones and other events stay', async () => {
    await db.exec(`
      insert into public.client_crash_reports (created_at, ua) values (now() - interval '181 days', 'old1'), (now() - interval '400 days', 'old2'), (now() - interval '179 days', 'new');
      insert into ops.events (at, source, kind) values (now() - interval '91 days', 'client', 'write_failure'), (now() - interval '89 days', 'client', 'write_failure'), (now() - interval '300 days', 'retention', 'run');
    `);
    const first = (await db.query<{ j: unknown }>(`select maint.diagnostics_prune(1) as j`)).rows[0]!.j;
    expect(first).toEqual({ crashReports: 1, writeFailures: 1 });
    expect(await n(`public.client_crash_reports where ua = 'old2'`)).toBe(0); // oldest first
    const second = (await db.query<{ j: unknown }>(`select maint.diagnostics_prune() as j`)).rows[0]!.j;
    expect(second).toEqual({ crashReports: 1, writeFailures: 0 });
    expect(await n(`public.client_crash_reports where ua in ('old1', 'old2')`)).toBe(0);
    expect(await n(`public.client_crash_reports where ua = 'new'`)).toBe(1);
    expect(await n(`ops.events where source = 'retention'`)).toBe(1);
    expect(await n(`ops.events where at > now() - interval '90 days' and kind = 'write_failure'`)).toBeGreaterThanOrEqual(1);
  });

  it('the client roles cannot run either function', async () => {
    const r = (await db.query<{ a: boolean; b: boolean }>(
      `select has_function_privilege('authenticated', 'maint.diagnostics_prune(int)', 'execute') as a,
              has_function_privilege('anon', 'maint.account__erase_reports(uuid)', 'execute') as b`)).rows[0];
    expect(r).toEqual({ a: false, b: false });
  });
});

describe('a database with none of these tables', () => {
  it('still purges, and the prune reports zero', async () => {
    const bare = new PGlite();
    try {
      await bare.exec(AUTH);
      await bare.exec(ALL);
      await bare.query(`insert into auth.users (id) values ($1)`, [U(5)]);
      expect(await purge(bare, 5)).toBe(1);
      expect((await bare.query<{ n: number }>(`select count(*)::int as n from auth.users`)).rows[0]!.n).toBe(0);
      expect((await bare.query<{ j: unknown }>(`select maint.diagnostics_prune() as j`)).rows[0]!.j).toEqual({ crashReports: 0, writeFailures: 0 });
    } finally { await bare.close(); }
  });
});
