/**
 * SEASON 0, PRE ALPHA, EXECUTED (owner 2026-12-14, R-RANK-SEASON-01). PGlite builds the ladder as production has it
 * (the medal-rank chain, the MMR ladder, the retune), plays real season-3 games, then runs
 * `2027-01-06-season-0.sql` (twice: idempotent) and checks:
 *
 * - `rank_season()` is the live season and equals RANK_SEASON in the client and in the Edge Function module;
 * - a request that names the old season is refused, so a build from before the reset moves nobody;
 * - a player's first game of the new season starts from Bronze I, 0 MMR, whatever they held before;
 * - `archive_rank_season(3)` copies every season-3 standing, zeroes the solo rows it copied, bumps their revision
 *   once, leaves a player who already played the new season alone, and changes nothing when run again;
 * - the live season can never be archived;
 * - no client role can read the archive or run the archive step;
 * - each of the six functions the file replaces is the newest definition in the repo, with only the season changed.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DUOS_RANK_RULES, RANK_RULES, RANK_SEASON, RANK_SEASON_NAME, initialRankPosition, resolveRank } from './rank';

const root = join(__dirname, '../../..');
const MIG_DIR = join(root, 'supabase/migrations');
const mig = (f: string): string => readFileSync(join(MIG_DIR, f), 'utf8').replace(/\r\n/g, '\n');
const SEASON_FILE = '2027-01-06-season-0.sql';
/** Every later season is one line: `rank_season()` answers the next number. The live one is applied on top. */
const NEXT_FILE = '2027-01-11-season-1.sql';
/** The season the fixture's standings are from: medals, before Season 0. Any season that is over closes the same way. */
const OLD_SEASON = 3;

const OLD_CHAIN = ['2026-09-20-medal-rank.sql', '2026-09-22-fight-ledger.sql', '2026-09-22-lobby-strength-going-in.sql', '2026-09-22-lobby-strength-bonus-floor.sql'].map(mig);
const MMR = [mig('2026-12-02-mmr-ladder-duos.sql'), mig('2026-12-02-mmr-ladder.sql'), mig('2026-12-25-mmr-table-retune.sql')].join('\n');
const duosSrc = mig('2026-10-29-ranked-duos.sql');
const DUOS_V1 = duosSrc.slice(duosSrc.indexOf('-- ── 4. The team\'s rating'), duosSrc.indexOf('-- ── 5. The duo pool'));
const SEASON = mig(SEASON_FILE);

const STUB = `
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema extensions; create schema analytics;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table auth.users (id uuid primary key);
  create table public.profiles (user_id uuid primary key references auth.users(id), rating int not null default 0, updated_at timestamptz default now());
  alter table public.profiles enable row level security;
  create table public.run_history (id bigserial primary key, user_id uuid not null, mode text, placement int, entry jsonb not null);
  create table public.duos_teams (id uuid primary key, name text, user_lo uuid, user_hi uuid);
  create table public.versus_cf_writer_keys (key_hash text primary key);
  grant usage on schema public to anon, authenticated, service_role;
`;

const U = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const TEAM = U(900);
const VETERANS = [1, 2, 3, 4];
const EARLY = 5; // plays a Season 0 game BEFORE the archive step runs
let db: PGlite;

type Row = Record<string, any>;
const profile = async (n: number): Promise<Row> => (await db.query<Row>('select * from public.profiles where user_id = $1', [U(n)])).rows[0]!;
const settle = async (n: number, runId: string, placement: number, season: number): Promise<any> => {
  const r = await db.query<{ j: any }>('select public.settle_rank($1, $2, $3, $4, $5, $6) as j', [U(n), runId, placement, season, RANK_RULES.rulesVersion, 1]);
  await db.query("update public.rank_results set created_at = created_at - interval '1 day' where user_id = $1", [U(n)]);
  return r.rows[0]!.j;
};

const before = new Map<number, Row>();
let teamBefore: Row;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  for (const sql of OLD_CHAIN) await db.exec(sql);
  await db.exec(DUOS_V1);
  await db.exec(MMR);

  // Real season-3 standings: each player wins a different number of games on the live (pre-reset) functions.
  for (const n of [...VETERANS, EARLY]) {
    await db.query('insert into auth.users (id) values ($1)', [U(n)]);
    for (let g = 0; g < 2 + n * 3; g++) await settle(n, `old-${n}-${g}`, 1, OLD_SEASON);
    before.set(n, await profile(n));
  }
  await db.query(`insert into public.duos_teams (id, name, user_lo, user_hi) values ($1, 'T', $2, $3)`, [TEAM, U(1), U(2)]);
  for (let g = 0; g < 9; g++) await db.query('select public.settle_duos_rank($1, $2, $3)', [TEAM, U(5000 + g), 1]);
  teamBefore = (await db.query<Row>('select * from public.duos_team_ranks where team_id = $1', [TEAM])).rows[0]!;

  // The four Versus readers are plain SQL functions over tables this fixture does not build; their text is checked
  // below instead, and the two settle functions plus the archive step run for real.
  await db.exec('set check_function_bodies = off;');
  await db.exec(SEASON);
  await db.exec(SEASON);
  await db.exec(mig(NEXT_FILE));
  await db.exec(mig(NEXT_FILE));
}, 180_000);
afterAll(async () => { await db?.close(); });

describe('Season 0 - Pre Alpha: the ladder season moves on (R-RANK-SEASON-01)', () => {
  it('the fixture means something: every veteran holds a real standing above the start', () => {
    for (const n of VETERANS) {
      expect(before.get(n)!.rank_season).toBe(OLD_SEASON);
      expect(before.get(n)!.rating).toBeGreaterThan(0);
    }
    expect(teamBefore.season).toBe(OLD_SEASON);
    expect(teamBefore.division * DUOS_RANK_RULES.divisionPoints + teamBefore.points).toBeGreaterThan(0);
  });

  it('the database, the client and the name agree', async () => {
    const live = (await db.query<{ s: number }>('select public.rank_season() as s')).rows[0]!.s;
    expect(live).toBe(RANK_SEASON);
    expect(RANK_SEASON).toBe(5);
    expect(RANK_SEASON_NAME).toBe('Season 1');
  });

  it('a request that names the old season is refused, and moves nothing', async () => {
    await expect(settle(1, 'stale-build', 1, OLD_SEASON)).rejects.toThrow(/unsupported_season/);
    expect(await profile(1)).toEqual(before.get(1));
  });

  it('the first game of the new season starts from Bronze I, 0 MMR, whatever the player held', async () => {
    const out = await settle(EARLY, 'new-early-1', 1, RANK_SEASON);
    const want = resolveRank(initialRankPosition(), 1, RANK_RULES);
    expect(out.result.before).toMatchObject({ divisionIndex: 0, points: 0 });
    expect(out.result.after).toMatchObject({ divisionIndex: want.after.divisionIndex, points: want.after.points });
    const p = await profile(EARLY);
    expect(p.rank_season).toBe(RANK_SEASON);
    expect([p.rank_division, p.rank_points]).toEqual([want.after.divisionIndex, want.after.points]);
    expect([p.rank_highest_division, p.rank_highest_points], 'the peak is this season\'s').toEqual([want.after.divisionIndex, want.after.points]);
    expect(p.rating).toBe(RANK_RULES.divisionPoints * want.after.divisionIndex + want.after.points);
    expect(p.rating).toBeLessThan(before.get(EARLY)!.rating);
  });
});

describe('archive_rank_season: closing the old season (run once at go-live)', () => {
  let earlyBefore: Row;
  let first: any;

  it('the live season can never be archived', async () => {
    await expect(db.query('select public.archive_rank_season($1)', [RANK_SEASON])).rejects.toThrow(/season_not_over/);
    await expect(db.query('select public.archive_rank_season($1)', [RANK_SEASON + 1])).rejects.toThrow(/season_not_over/);
    await expect(db.query('select public.archive_rank_season(null)')).rejects.toThrow(/season_not_over/);
  });

  it('copies every standing of the old season and zeroes the solo rows it copied', async () => {
    earlyBefore = await profile(EARLY);
    first = (await db.query<{ j: any }>('select public.archive_rank_season($1) as j', [OLD_SEASON])).rows[0]!.j;
    expect(first).toEqual({ season: OLD_SEASON, solo: VETERANS.length, duos: 1 });

    for (const n of VETERANS) {
      const was = before.get(n)!;
      const kept = (await db.query<Row>(`select * from public.rank_season_archive where kind = 'solo' and season = $1 and subject_id = $2`, [OLD_SEASON, U(n)])).rows[0]!;
      expect([kept.division, kept.points, kept.highest_division, kept.highest_points, kept.rating, kept.revision, kept.rules_version])
        .toEqual([was.rank_division, was.rank_points, was.rank_highest_division, was.rank_highest_points, was.rating, was.rank_revision, was.rank_rules_version]);
      const now = await profile(n);
      expect([now.rank_division, now.rank_points, now.rank_highest_division, now.rank_highest_points, now.rating, now.rank_demotion_ready])
        .toEqual([0, 0, 0, 0, 0, false]);
      expect(now.rank_revision, 'one bump, so every client adopts the zeroed row').toBe(was.rank_revision + 1);
      expect(now.rank_season, 'still stamped with the old season: not on the new board until a game is played').toBe(OLD_SEASON);
    }
  });

  it('a player who already played the new season keeps that standing', async () => {
    expect(await profile(EARLY)).toEqual(earlyBefore);
    const kept = await db.query(`select 1 from public.rank_season_archive where subject_id = $1`, [U(EARLY)]);
    expect(kept.rows).toHaveLength(0);
  });

  it('the Ranked Duos team is copied, and its first game of the new season starts fresh', async () => {
    const kept = (await db.query<Row>(`select * from public.rank_season_archive where kind = 'duos' and subject_id = $1`, [TEAM])).rows[0]!;
    expect([kept.season, kept.division, kept.points, kept.revision]).toEqual([OLD_SEASON, teamBefore.division, teamBefore.points, teamBefore.revision]);
    await db.query('select public.settle_duos_rank($1, $2, $3)', [TEAM, U(6000), 1]);
    const want = resolveRank(initialRankPosition(), 1, DUOS_RANK_RULES);
    const now = (await db.query<Row>('select * from public.duos_team_ranks where team_id = $1', [TEAM])).rows[0]!;
    expect([now.season, now.division, now.points]).toEqual([RANK_SEASON, want.after.divisionIndex, want.after.points]);
  });

  it('run again, it changes nothing', async () => {
    const snap = async (): Promise<unknown[]> => [
      (await db.query('select * from public.profiles order by user_id')).rows,
      (await db.query('select * from public.rank_season_archive order by kind, subject_id')).rows,
    ];
    const a = await snap();
    const again = (await db.query<{ j: any }>('select public.archive_rank_season($1) as j', [OLD_SEASON])).rows[0]!.j;
    expect(again).toEqual({ season: OLD_SEASON, solo: 0, duos: 0 });
    expect(await snap()).toEqual(a);
  });

  it('a zeroed veteran then plays: the game counts from the start and stamps the new season', async () => {
    const out = await settle(1, 'new-1-1', 1, RANK_SEASON);
    expect(out.result.before).toMatchObject({ divisionIndex: 0, points: 0 });
    expect((await profile(1)).rank_season).toBe(RANK_SEASON);
  });

  it('no client role can read the archive or run the archive step', async () => {
    const priv = (await db.query<Row>(`select
      has_table_privilege('anon', 'public.rank_season_archive', 'select') as anon_read,
      has_table_privilege('authenticated', 'public.rank_season_archive', 'select') as auth_read,
      has_function_privilege('anon', 'public.archive_rank_season(int)', 'execute') as anon_run,
      has_function_privilege('authenticated', 'public.archive_rank_season(int)', 'execute') as auth_run,
      has_function_privilege('service_role', 'public.archive_rank_season(int)', 'execute') as service_run`)).rows[0]!;
    expect(priv).toEqual({ anon_read: false, auth_read: false, anon_run: false, auth_run: false, service_run: true });
  });
});

describe('the six replaced functions are the newest definitions, with only the season changed', () => {
  const NAMES = ['settle_rank', 'settle_duos_rank', 'duos_leaderboard', 'duos_teams_of', 'live_dir_meta', 'versus_cf_ranked'];
  /** Every `create or replace function public.<name>(…) … $tag$ … $tag$;` statement in `sql`, in file order. */
  const defs = (sql: string, name: string): string[] => {
    const out: string[] = [];
    const re = new RegExp(`create\\s+or\\s+replace\\s+function\\s+public\\.${name}\\s*\\(`, 'gi');
    for (let m = re.exec(sql); m; m = re.exec(sql)) {
      const rest = sql.slice(m.index);
      const tag = /\bas\s+(\$[a-zA-Z_]*\$)/.exec(rest)!;
      const open = rest.indexOf(tag[1]!, tag.index);
      const close = rest.indexOf(tag[1]!, open + tag[1]!.length);
      out.push(rest.slice(0, rest.indexOf(';', close) + 1));
    }
    return out;
  };
  const earlier = readdirSync(MIG_DIR).filter((f) => f.endsWith('.sql') && f < SEASON_FILE).sort();

  for (const name of NAMES) {
    it(name, () => {
      let newest = '';
      for (const f of earlier) for (const d of defs(mig(f), name)) newest = d;
      expect(newest, `no earlier definition of ${name}`).not.toBe('');
      const mine = defs(SEASON, name);
      expect(mine).toHaveLength(1);
      const want = newest
        .replace(/c_season(\s+)constant int := 3;[^\n]*/g, (_m, sp: string) => `c_season${sp}constant int := public.rank_season();`)
        .replace(/season = 3\b/g, 'season = public.rank_season()');
      expect(want, 'the old definition named the season').not.toBe(newest);
      expect(mine[0]).toBe(want);
      expect(mine[0], 'no literal season left').not.toMatch(/season\s*=\s*\d|c_season\s+constant int := \d/);
    });
  }

  it('no later migration puts a literal season back', () => {
    const later = readdirSync(MIG_DIR).filter((f) => f.endsWith('.sql') && f > SEASON_FILE);
    for (const f of later) {
      const sql = mig(f);
      for (const name of NAMES) for (const d of defs(sql, name)) expect(d, `${f} redefines ${name}`).not.toMatch(/season\s*=\s*\d|c_season\s+constant int := \d/);
    }
  });
});
