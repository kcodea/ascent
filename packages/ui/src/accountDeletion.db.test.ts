import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * ACCOUNT DELETION, EXECUTED (R-ACCOUNT-DELETE-01, owner 2026-12-13). PGlite builds a stub `auth` and one table of every
 * KIND the purge has to handle: a cascading foreign key (profiles), a set-null foreign key with a copied name (boards),
 * non-FK id + name columns (versus_matches), the player's id and name inside jsonb (duo_runs.members,
 * duos_match_history.record). `practice_games` and the other mapped tables are deliberately NOT created, to prove a
 * missing table is skipped and reported, never an error.
 */
const SQL = readFileSync(join(__dirname, '../../../supabase/migrations/2027-01-02-account-deletion.sql'), 'utf8');
const STUB = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text, is_anonymous boolean not null default false);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;

  create table public.profiles (user_id uuid primary key references auth.users on delete cascade, author text);
  create table public.boards (id bigserial primary key, user_id uuid references auth.users on delete set null, author text, hero_id text);
  create table public.versus_matches (id bigserial primary key, p1_user uuid, p2_user uuid, p1_name text, p2_name text);
  create table public.duo_runs (id bigserial primary key, members jsonb);
  create table public.duos_match_history (id bigserial primary key, players uuid[], record jsonb);
`;
const U = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const ALIAS = /^Deleted player #[0-9a-f]{6}$/;
let db: PGlite;

async function as<T>(uid: string | null, sql: string): Promise<T> {
  await db.query(`select set_config('test.uid', $1, false)`, [uid ?? '']);
  const r = await db.query<{ j: T }>(`select ${sql} as j`);
  return r.rows[0]!.j;
}
async function one<T>(sql: string): Promise<T> { return (await db.query<T>(sql)).rows[0]!; }

async function seed(n: number, name: string): Promise<void> {
  await db.query(`insert into auth.users (id, email) values ($1, $2)`, [U(n), `${name}@example.test`]);
  await db.query(`insert into public.profiles (user_id, author) values ($1, $2)`, [U(n), name]);
  await db.query(`insert into public.boards (user_id, author, hero_id) values ($1, $2, 'h1'), ($1, $2, 'h2')`, [U(n), name]);
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(SQL);
  await seed(1, 'Ada');
  await seed(2, 'Bo');
  await seed(3, 'Cy');
  await db.query(`insert into public.versus_matches (p1_user, p2_user, p1_name, p2_name) values ($1, $2, 'Ada', 'Bo'), ($2, $1, 'Bo', 'Ada')`, [U(1), U(2)]);
  await db.query(`insert into public.duo_runs (members) values ($1)`, [JSON.stringify([
    { seat: 'a1', userId: U(1), name: 'Ada', heroId: 'h1' }, { seat: 'a2', userId: U(2), name: 'Bo', heroId: 'h2' },
  ])]);
  await db.query(`insert into public.duos_match_history (players, record) values ($1, $2)`, [[U(1), U(2)], JSON.stringify({
    teams: [{ team: 'a', name: 'Team A', members: [{ userId: U(1), name: 'Ada' }, { userId: U(2), name: 'Bo' }] }],
  })]);
});
afterAll(async () => { await db.close(); });

describe('asking and cancelling', () => {
  it('a session with no user is refused and nothing is written', async () => {
    expect(await as(null, 'public.request_account_deletion()')).toEqual({ status: 'refused' });
    expect((await one<{ n: number }>('select count(*)::int as n from public.account_deletions')).n).toBe(0);
  });

  it('a request is pending for 14 days, and asking again does not move the date', async () => {
    const a = await as<{ status: string; purgeAfter: string }>(U(3), 'public.request_account_deletion()');
    expect(a.status).toBe('pending');
    const days = (new Date(a.purgeAfter).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(13.9);
    expect(days).toBeLessThan(14.1);
    const b = await as<{ purgeAfter: string }>(U(3), 'public.request_account_deletion()');
    expect(b.purgeAfter).toBe(a.purgeAfter);
    expect(await as<{ status: string }>(U(3), 'public.account_deletion_status()')).toMatchObject({ status: 'pending' });
  });

  it('cancel clears it, and another player never sees it', async () => {
    expect(await as(U(2), 'public.account_deletion_status()')).toEqual({ status: 'none' });
    expect(await as(U(3), 'public.cancel_account_deletion()')).toEqual({ status: 'none' });
    expect(await as(U(3), 'public.account_deletion_status()')).toEqual({ status: 'none' });
  });

  it('the client roles cannot read or write the table directly', async () => {
    const r = await one<{ sel: boolean; ins: boolean }>(
      `select has_table_privilege('authenticated', 'public.account_deletions', 'select') as sel,
              has_table_privilege('authenticated', 'public.account_deletions', 'insert') as ins`);
    expect(r).toEqual({ sel: false, ins: false });
  });
});

describe('the purge', () => {
  it('does nothing before the 14 days are up', async () => {
    await as(U(1), 'public.request_account_deletion()');
    await as(U(3), 'public.request_account_deletion()');
    expect((await one<{ n: number }>('select maint.account_purge_run() as n')).n).toBe(0);
    expect((await one<{ n: number }>('select count(*)::int as n from auth.users')).n).toBe(3);
    expect(await one('select due::int, waiting::int from maint.account_purge_report()')).toEqual({ due: 0, waiting: 2 });
  });

  it('erases a due account, keeps its boards under an alias, and leaves everyone else alone', async () => {
    await db.query(`update public.account_deletions set purge_after = now() - interval '1 minute' where user_id = $1`, [U(1)]);
    expect((await one<{ n: number }>('select maint.account_purge_run() as n')).n).toBe(1);

    // The account and everything that cascades from it are gone.
    expect((await db.query(`select 1 from auth.users where id = $1`, [U(1)])).rows).toHaveLength(0);
    expect((await db.query(`select 1 from public.profiles where user_id = $1`, [U(1)])).rows).toHaveLength(0);
    expect((await db.query(`select 1 from public.account_deletions where user_id = $1`, [U(1)])).rows).toHaveLength(0);

    // The boards stay, with no player id and one alias for all of them.
    const boards = (await db.query<{ author: string; user_id: string | null }>(`select author, user_id from public.boards where author like 'Deleted%'`)).rows;
    expect(boards).toHaveLength(2);
    expect(boards.every((b) => b.user_id === null && ALIAS.test(b.author))).toBe(true);
    expect(new Set(boards.map((b) => b.author)).size).toBe(1);
    const alias = boards[0]!.author;
    expect((await db.query(`select 1 from public.boards where author = 'Ada'`)).rows).toHaveLength(0);

    // Non-FK id + name columns: only this player's side of each match.
    const matches = (await db.query<{ p1_name: string; p2_name: string }>('select p1_name, p2_name from public.versus_matches order by id')).rows;
    expect(matches).toEqual([{ p1_name: alias, p2_name: 'Bo' }, { p1_name: 'Bo', p2_name: alias }]);

    // Inside jsonb: only the object carrying this player's id; order and every other field kept.
    const duo = await one<{ members: Array<{ seat: string; userId: string; name: string; heroId: string }> }>('select members from public.duo_runs');
    expect(duo.members).toEqual([
      { seat: 'a1', userId: U(1), name: alias, heroId: 'h1' }, { seat: 'a2', userId: U(2), name: 'Bo', heroId: 'h2' },
    ]);
    const hist = await one<{ record: { teams: Array<{ name: string; members: Array<{ name: string }> }> } }>('select record from public.duos_match_history');
    expect(hist.record.teams[0]!.name).toBe('Team A');
    expect(hist.record.teams[0]!.members.map((m) => m.name)).toEqual([alias, 'Bo']);

    // The other players are untouched; the not-yet-due request is still waiting.
    expect((await db.query(`select 1 from public.boards where author in ('Bo', 'Cy')`)).rows).toHaveLength(4);
    expect((await one<{ n: number }>('select count(*)::int as n from auth.users')).n).toBe(2);
    expect(await as<{ status: string }>(U(3), 'public.account_deletion_status()')).toMatchObject({ status: 'pending' });
  });

  it('logs when and how much, never who, and names the tables this database does not have', async () => {
    const log = await one<{ scrubbed: number; skipped: string[]; row: string }>(
      'select scrubbed, skipped, l::text as row from maint.account_purge_log l');
    expect(log.scrubbed).toBe(6); // 2 boards + 2 match sides + 1 duo run + 1 duos history row
    expect(log.skipped).toContain('public.practice_games.author');
    expect(log.skipped).toContain('public.versus_group_seats.name');
    expect(log.row).not.toContain(U(1));
    expect(log.row).not.toContain('Ada');
  });

  it('is repeatable: a second run finds nothing due', async () => {
    expect((await one<{ n: number }>('select maint.account_purge_run() as n')).n).toBe(0);
  });
});
