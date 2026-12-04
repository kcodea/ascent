import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * THE PUBLIC RANKED DUOS FEED, EXECUTED (R-DUOS-RECENT-FEED-01, owner 2026-12-03). `duos_recent_feed` over a stub of the
 * tables it reads (the real `duos_match_history` columns and RLS, the bot registry, `versus_group_matches.dev_forced`).
 * Proves: Ranked Duos only (never Versus Duos), newest first, the limit and the 200 cap, the offset, test tables left out,
 * readable by a session (an anonymous guest is `authenticated`) while the bare `anon` key is refused, the solo feed's
 * rule; the table's own RLS still hides other players' rows from a direct select. Applied twice: idempotent.
 */
const SQL = readFileSync(join(__dirname, '../../../../supabase/migrations/2026-12-19-duos-recent-feed.sql'), 'utf8');
const STUB = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;

  create table public.versus_group_matches (id uuid primary key, dev_forced boolean not null default false);
  create table public.versus_test_bots (bot_user uuid primary key);
  create table public.duos_match_history (
    match_id uuid primary key, mode text not null check (mode in ('ranked_duos', 'versus_duos')), players uuid[] not null,
    team_id uuid, set_id text, end_round int not null default 0, rank jsonb, record jsonb not null,
    source text not null default 'live', started_at timestamptz, completed_at timestamptz not null default now());
  alter table public.duos_match_history enable row level security;
  create policy "duos history read own games" on public.duos_match_history for select to authenticated
    using ((select auth.uid()) = any(players));
  revoke all on public.duos_match_history from public, anon, authenticated;
  grant select on public.duos_match_history to authenticated;
`;
const U = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const M = (n: number): string => `00000000-0000-0000-0001-${String(n).padStart(12, '0')}`;
let db: PGlite;

/** One finished game `n` minutes ago. */
async function game(n: number, mode: 'ranked_duos' | 'versus_duos', minsAgo: number, players: number[], o: { devForced?: boolean } = {}): Promise<void> {
  await db.query('insert into public.versus_group_matches values ($1, $2)', [M(n), o.devForced ?? false]);
  await db.query(
    `insert into public.duos_match_history (match_id, mode, players, team_id, end_round, rank, record, started_at, completed_at)
     values ($1, $2, $3, $4, 9, $5, $6, now() - interval '${minsAgo + 20} minutes', now() - interval '${minsAgo} minutes')`,
    [M(n), mode, players.map(U), mode === 'ranked_duos' ? U(999) : null,
      mode === 'ranked_duos' ? { divisionBefore: 4, delta: 11 } : null,
      { v: 1, mode, endRound: 9, teams: [{ team: 'a', kind: 'live', placement: 1, members: [] }] }],
  );
}
type Row = { match_id: string; mode: string; end_round: number; rank: unknown; record: unknown };
const feed = async (limit?: number, offset?: number): Promise<Row[]> =>
  (await db.query<Row>('select * from public.duos_recent_feed($1, $2)', [limit ?? null, offset ?? null])).rows;
async function as<T>(role: 'anon' | 'authenticated', uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${role}; select set_config('test.uid', '${uid ?? ''}', false);`);
  try { return await fn(); } finally { await db.exec('reset role;'); }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(SQL);
  await db.exec(SQL); // idempotent
  await db.query('insert into public.versus_test_bots values ($1)', [U(50)]);
  await game(1, 'ranked_duos', 60, [1, 2]); // IonLime + iamsam, an hour ago
  await game(2, 'ranked_duos', 10, [3, 4]); // the newest ranked game
  await game(3, 'versus_duos', 5, [1, 2, 3, 4]); // a Versus Duos table: never public
  await game(4, 'ranked_duos', 30, [5, 6]);
  await game(5, 'ranked_duos', 2, [7, 50]); // a test bot seated: left out
  await game(6, 'ranked_duos', 1, [8, 9], { devForced: true }); // a dev-forced test table: left out
  for (let i = 0; i < 205; i++) await game(100 + i, 'ranked_duos', 1000 + i, [10, 11]); // older games, for the cap
});
afterAll(async () => { await db?.close(); });

describe('duos_recent_feed', () => {
  it('lists Ranked Duos only, newest first, with the card fields', async () => {
    const rows = await feed(3);
    expect(rows.map((r) => r.match_id)).toEqual([M(2), M(4), M(1)]);
    expect(rows.every((r) => r.mode === 'ranked_duos')).toBe(true);
    expect(Object.keys(rows[0]!).sort()).toEqual(['completed_at', 'end_round', 'match_id', 'mode', 'rank', 'record', 'started_at']);
    expect(rows[0]!.rank).toEqual({ divisionBefore: 4, delta: 11 });
  });

  it('never returns Versus Duos, a test bot\'s game or a dev-forced table', async () => {
    const ids = (await feed(200)).map((r) => r.match_id);
    expect(ids).not.toContain(M(3));
    expect(ids).not.toContain(M(5));
    expect(ids).not.toContain(M(6));
  });

  it('respects the limit, caps it at 200, and pages with the offset', async () => {
    expect(await feed(1)).toHaveLength(1);
    expect(await feed(1000)).toHaveLength(200);
    expect(await feed()).toHaveLength(200); // null = the default page
    expect(await feed(0)).toHaveLength(1); // never an empty ask
    expect((await feed(2, 1)).map((r) => r.match_id)).toEqual([M(4), M(1)]);
  });

  it('a session reads everyone\'s games; the bare anon key is refused; the table stays private', async () => {
    // A guest who played none of these games (an anonymous sign-in is the authenticated role).
    const rows = await as('authenticated', U(77), () => feed(3));
    expect(rows.map((r) => r.match_id)).toEqual([M(2), M(4), M(1)]);
    await expect(as('anon', null, () => feed(3))).rejects.toThrow(/permission denied/);
    // The table's RLS is unchanged: a direct select still answers only your own games.
    const own = await as('authenticated', U(1), async () => (await db.query<{ match_id: string }>('select match_id from public.duos_match_history order by match_id')).rows);
    expect(own.map((r) => r.match_id)).toEqual([M(1), M(3)]);
  });
});
