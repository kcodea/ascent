import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_AETHER_CUP, bandCutoff, bandCutoffs, bandOfRank, competitionRanks, cupPointsFor, cupWeekAt } from './aetherCup';

/**
 * THE AETHER CUP, EXECUTED (owner 2026-12-02; R-CUP-01..05). PGlite runs the progression migrations in production order,
 * then 2026-10-18-aether.sql, then 2026-12-12-aether-cup.sql, and checks on real Postgres that the SQL agrees with
 * packages/progression/src/aetherCup.ts (the week clock across daylight saving, the points, tie-up ranks, the bands) and
 * that the server path holds: a ranked result files itself through the trigger, a replay never scores twice, a game in
 * the gap counts for no week, a Cup error never fails the rated settlement, Duos scores both players, a closed week pays
 * once through the Aether ledger, and no API role can write a point.
 */
const root = join(__dirname, '../../..');
const GENERAL = { ...DEFAULT_AETHER_CUP, opensAt: undefined };
const read = (f: string): string => readFileSync(join(root, 'supabase/migrations', f), 'utf8');
const FILES = ['2026-09-27-account-progression.sql', '2026-09-28-progression-crates.sql', '2026-09-28-progression-skins.sql', '2026-09-28-achievements.sql', '2026-09-29-crate-fixed-rarity-odds.sql', '2026-09-29-crate-uniform-within-rarity.sql', '2026-09-29-gauntlet-progress.sql', '2026-10-02-ancient-rarity.sql', '2026-11-03-secret-plushie-plate.sql', '2026-10-03-placement-xp.sql', '2026-10-13-versus.sql', '2026-10-14-versus-shop-start.sql', '2026-10-14-versus-scout.sql', '2026-10-14-versus-ready-pause.sql', '2026-10-14-versus-progression.sql'];
const STARTER_CHECK = ((t: string): string => t.slice(0, t.indexOf('-- ── 2. equip_cosmetic')))(read('2026-10-13-emotes.sql'));
const AETHER = read('2026-10-18-aether.sql');
const CUP = read('2026-12-12-aether-cup.sql');
const CUP_BANDS = read('2026-12-24-aether-cup-bands-never-empty.sql'); // R-CUP-BANDS-CASCADE-01

const STUB = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table public.profiles (author text primary key, discriminator text, user_id uuid unique references auth.users(id),
    rating int not null default 0, rank_highest_division int not null default 0, updated_at timestamptz not null default now());
  alter table public.profiles enable row level security;
  create table public.rank_results (user_id uuid, run_id text, placement int, seed bigint, created_at timestamptz default now(),
    promoted boolean not null default false, division_before int not null default 0, was_demotion_game boolean not null default false,
    demoted boolean not null default false, lobby_strength int, primary key (user_id, run_id));
  create table public.run_history (user_id uuid, mode text, entry jsonb, wins int, created_at timestamptz default now());
  create table public.practice_games (id bigserial primary key, user_id uuid, hero_id text, placement int, config jsonb, record jsonb, created_at timestamptz default now());
  create table public.duos_teams (id uuid primary key, user_lo uuid not null, user_hi uuid not null);
  create table public.duos_rank_results (team_id uuid not null references public.duos_teams(id), match_id uuid not null,
    placement int not null check (placement between 1 and 4), created_at timestamptz not null default now(), primary key (team_id, match_id));
  grant usage on schema public to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
`;
const API_GRANTS = `grant select, insert, update, delete on all tables in schema public to anon, authenticated;`;

let db: PGlite;
let userSeq = 0;
let gameSeq = 0;
async function one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T> {
  return (await db.query<T>(sql, params)).rows[0]!;
}
async function raises(sql: string, params: unknown[] = []): Promise<string> {
  try { await db.query(sql, params); } catch (e) { return String((e as Error).message); }
  return 'no error';
}
async function newUser(): Promise<string> {
  userSeq++;
  const u = `00000000-0000-0000-0000-${String(userSeq).padStart(12, '0')}`;
  await db.query('insert into auth.users (id) values ($1)', [u]);
  await db.query('insert into public.profiles (author, discriminator, user_id) values ($1, $2, $3)', [`P${userSeq}`, '0001', u]);
  return u;
}
type Rec = { status: string; weekId?: string; points?: number; total?: number };
async function record(u: string, queue: string, format: string, game: string, placement: number, at: string): Promise<Rec> {
  return (await one<{ r: Rec }>('select public.aether_cup_record($1, $2, $3, $4, $5, $6) as r', [u, queue, format, game, placement, at])).r;
}
async function entry(u: string, week: string): Promise<{ points: number; games: number } | undefined> {
  return (await db.query<{ points: number; games: number }>('select points, games from public.aether_cup_entries where user_id = $1 and week_id = $2', [u, week])).rows[0];
}
async function balance(u: string): Promise<number> {
  return (await db.query<{ balance: number }>('select balance from public.aether_wallets where user_id = $1', [u])).rows[0]?.balance ?? 0;
}
async function asRole<T>(role: string, u: string | null, run: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${role};`);
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u ?? '']);
    return await run();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

let shipped: Record<string, unknown>;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  for (const f of FILES) { await db.exec(read(f)); await db.exec(API_GRANTS); }
  await db.exec(STARTER_CHECK);
  await db.exec(AETHER);
  await db.exec(API_GRANTS);
  await db.exec(CUP);
  await db.exec(CUP_BANDS);
  // The shipped row carries the launch (R-CUP-07). Keep it for the mirror check, then run every other case on the plain
  // weekly clock; the launch has its own cases below.
  shipped = (await one<{ config: Record<string, unknown> }>('select config from public.aether_cup_config where id = 1')).config;
  await db.exec(`update public.aether_cup_config set config = config - 'opensAt' where id = 1`);
}, 120_000);
afterAll(async () => { await db?.close(); });

describe('the config row', () => {
  it('mirrors DEFAULT_AETHER_CUP', async () => {
    const { enabled, ...rest } = shipped;
    expect(enabled).toBe(true);
    expect(rest).toEqual(JSON.parse(JSON.stringify(DEFAULT_AETHER_CUP)));
  });
});

describe('the week clock (SQL = cupWeekAt)', () => {
  it('agrees on the anchor cases: Tuesday 10:00 opens, Monday 23:59 is in, the gap is closed', async () => {
    const at = async (iso: string) => (await one<{ week_id: string; live: boolean; starts_at: Date; ends_at: Date }>(
      'select week_id::text, live, starts_at, ends_at from public.aether_cup_week_at($1)', [iso]));
    // 2026-12-01 is a Tuesday. Eastern is UTC-5 in December.
    expect(await at('2026-12-01T15:00:00Z')).toMatchObject({ week_id: '2026-12-01', live: true }); // Tue 10:00 ET
    expect((await at('2026-12-01T15:00:00Z')).starts_at.toISOString()).toBe('2026-12-01T15:00:00.000Z');
    expect((await at('2026-12-01T15:00:00Z')).ends_at.toISOString()).toBe('2026-12-08T05:00:00.000Z'); // Tue 00:00 ET
    expect(await at('2026-12-08T04:59:00Z')).toMatchObject({ week_id: '2026-12-01', live: true }); // Mon 23:59 ET
    expect(await at('2026-12-08T05:00:00Z')).toMatchObject({ week_id: '2026-12-01', live: false }); // Tue 00:00 ET: the gap
    expect(await at('2026-12-08T14:59:59Z')).toMatchObject({ week_id: '2026-12-01', live: false }); // Tue 09:59 ET
    expect(await at('2026-12-01T14:59:00Z')).toMatchObject({ week_id: '2026-11-24', live: false });
  });

  it('agrees with the TS clock at 2000 instants across two years (both daylight saving changes)', async () => {
    let s = 12345;
    const next = (): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s; };
    const base = Date.UTC(2026, 0, 1);
    const span = 2 * 365 * 86_400_000;
    const instants: number[] = [];
    for (let i = 0; i < 2000; i++) instants.push(base + (next() % 100_000) * (span / 100_000) + (next() % 3_600_000));
    // The exact edges near the 2027 DST changes too.
    instants.push(Date.UTC(2027, 2, 16, 14, 0), Date.UTC(2027, 2, 16, 13, 59), Date.UTC(2027, 10, 9, 15, 0), Date.UTC(2027, 10, 9, 14, 59));
    const rows = (await db.query<{ i: number; week_id: string; starts_at: Date; ends_at: Date; next_starts_at: Date; live: boolean }>(
      `select t.i, w.week_id::text, w.starts_at, w.ends_at, w.next_starts_at, w.live
         from unnest($1::timestamptz[]) with ordinality as t(at, i), lateral public.aether_cup_week_at(t.at) w order by t.i`,
      [instants.map((ms) => new Date(ms).toISOString())])).rows;
    rows.forEach((r, k) => {
      const ts = cupWeekAt(instants[k]!, GENERAL);
      expect({ weekId: r.week_id, startsAt: r.starts_at.getTime(), endsAt: r.ends_at.getTime(), nextStartsAt: r.next_starts_at.getTime(), live: r.live }).toEqual(ts);
    });
  });
});

describe('the launch (R-CUP-07, SQL = cupWeekAt)', () => {
  it('nothing is live before Thu 2026-12-03 10:00 Eastern; the first week is Thursday to Monday; then Tuesdays', async () => {
    const cfg = JSON.stringify(DEFAULT_AETHER_CUP);
    const instants = [Date.UTC(2026, 10, 20), Date.UTC(2026, 11, 3, 14, 59), Date.UTC(2026, 11, 3, 15, 0), Date.UTC(2026, 11, 5),
      Date.UTC(2026, 11, 8, 4, 59), Date.UTC(2026, 11, 8, 8), Date.UTC(2026, 11, 8, 15), Date.UTC(2027, 0, 20)];
    for (const ms of instants) {
      const r = await one<{ week_id: string; starts_at: Date; ends_at: Date; next_starts_at: Date; live: boolean }>(
        'select week_id::text, starts_at, ends_at, next_starts_at, live from public.aether_cup_week_at($1, $2::jsonb)', [new Date(ms).toISOString(), cfg]);
      expect({ weekId: r.week_id, startsAt: r.starts_at.getTime(), endsAt: r.ends_at.getTime(), nextStartsAt: r.next_starts_at.getTime(), live: r.live }, new Date(ms).toISOString())
        .toEqual(cupWeekAt(ms));
    }
    expect(cupWeekAt(Date.UTC(2026, 11, 3, 14, 59)).live).toBe(false);
    expect(cupWeekAt(Date.UTC(2026, 11, 3, 15, 0))).toMatchObject({ weekId: '2026-12-03', live: true });
  });
});

describe('aether_cup_band_of (SQL = bandOfRank)', () => {
  it('agrees for every rank of fields from 1 to 230 players', async () => {
    const cfg = JSON.stringify(DEFAULT_AETHER_CUP);
    const rows = (await db.query<{ n: number; r: number; id: string | null }>(
      `select n, r, public.aether_cup_band_of(r, n, $1::jsonb)->>'id' as id from generate_series(1, 230) n, generate_series(1, n) r`, [cfg])).rows;
    for (const x of rows) expect(x.id).toBe(bandOfRank(x.r, x.n)?.id ?? null);
    expect(bandCutoff({ topPercent: 1 }, 50)).toBe(1);
    expect(bandCutoff({ topPercent: 1 }, 101)).toBe(2);
  });

  it('no band is ever empty: each cutoff reaches past the one above (R-CUP-BANDS-CASCADE-01)', async () => {
    // 7 players (the 2026-12-05 report): Top 1% and Top 10% both cut at rank 1 on their own, so rank 2 fell to Top 25%.
    expect(bandCutoffs(7)).toEqual([1, 2, 3, 4, 7]);
    expect([1, 2, 3, 4, 5, 7].map((r) => bandOfRank(r, 7)?.id)).toEqual(['top1', 'top10', 'top25', 'top50', 'all', 'all'].map((id) => DEFAULT_AETHER_CUP.bands.find((b) => b.id === id || (id === 'all' && b.topPercent >= 100))!.id));
    // A big field is unchanged: the percent cutoffs already climb.
    expect(bandCutoffs(1000)).toEqual(DEFAULT_AETHER_CUP.bands.map((b) => bandCutoff(b, 1000)));
    const cfg = JSON.stringify(DEFAULT_AETHER_CUP);
    for (const n of [1, 2, 7, 10, 40, 230]) {
      const sql = (await db.query<{ c: number[] }>('select public.aether_cup_band_cutoffs($1, $2::jsonb) as c', [n, cfg])).rows[0]!.c;
      expect(sql, `${n} players`).toEqual(bandCutoffs(n));
    }
  });
});

describe('recording games', () => {
  const WEEK = '2026-11-24';
  const IN = '2026-11-26T18:00:00Z'; // Thursday of that week

  it('scores 3 / 1 / 1 / 1 / 0 by solo placement and 3 / 1 / 1 / 1 by Duos placement', async () => {
    for (let p = 1; p <= 8; p++) {
      const u = await newUser();
      expect(await record(u, 'ranked', 'solo', `g${++gameSeq}`, p, IN)).toMatchObject({ status: 'ok', weekId: WEEK, points: cupPointsFor('solo', p) });
    }
    for (let p = 1; p <= 4; p++) {
      const u = await newUser();
      expect((await record(u, 'unranked', 'duos', `g${++gameSeq}`, p, IN)).points).toBe(cupPointsFor('duos', p));
    }
    expect([1, 2, 3, 4, 5, 8].map((p) => cupPointsFor('solo', p))).toEqual([3, 1, 1, 1, 0, 0]);
  });

  it('adds games up, dedupes a replay of the same game, keeps queues apart', async () => {
    const u = await newUser();
    expect((await record(u, 'ranked', 'solo', 'same', 1, IN)).total).toBe(3);
    expect(await record(u, 'ranked', 'solo', 'same', 1, IN)).toMatchObject({ status: 'deduped', total: 3 });
    expect((await record(u, 'unranked', 'solo', 'same', 2, IN)).total).toBe(4);
    expect(await entry(u, WEEK)).toEqual({ points: 4, games: 2 });
  });

  it('a game settled in the gap counts for no week', async () => {
    const u = await newUser();
    expect((await record(u, 'ranked', 'solo', 'gap', 1, '2026-12-08T10:00:00Z')).status).toBe('between_weeks');
    expect((await one<{ n: number }>('select count(*)::int as n from public.aether_cup_games where user_id = $1', [u])).n).toBe(0);
  });

  it('refuses bad input', async () => {
    const u = await newUser();
    expect(await raises('select public.aether_cup_record($1, $2, $3, $4, $5, $6)', [u, 'versus', 'solo', 'x', 1, IN])).toMatch(/bad_queue/);
    expect(await raises('select public.aether_cup_record($1, $2, $3, $4, $5, $6)', [u, 'ranked', 'trio', 'x', 1, IN])).toMatch(/bad_format/);
    expect(await raises('select public.aether_cup_record($1, $2, $3, $4, $5, $6)', [u, 'ranked', 'solo', 'x', 9, IN])).toMatch(/bad_placement/);
    expect(await raises('select public.aether_cup_record($1, $2, $3, $4, $5, $6)', [u, 'ranked', 'duos', 'x', 5, IN])).toMatch(/bad_placement/);
  });

  it('a ranked result files itself (and a queue column marks it Unranked); a Cup error never fails the result', async () => {
    const u = await newUser();
    await db.query(`insert into public.rank_results (user_id, run_id, placement, created_at) values ($1, 'r1', 1, $2)`, [u, IN]);
    expect(await entry(u, WEEK)).toEqual({ points: 3, games: 1 });
    // Placement 9 is refused by the Cup, yet the result row lands (the trigger only warns).
    await db.query(`insert into public.rank_results (user_id, run_id, placement, created_at) values ($1, 'r2', 9, $2)`, [u, IN]);
    expect((await one<{ n: number }>('select count(*)::int as n from public.rank_results where user_id = $1', [u])).n).toBe(2);
    expect(await entry(u, WEEK)).toEqual({ points: 3, games: 1 });
    // The Unranked queue writing rank_results with a queue column: filed as Unranked.
    await db.exec(`alter table public.rank_results add column queue text`);
    await db.query(`insert into public.rank_results (user_id, run_id, placement, created_at, queue) values ($1, 'r3', 2, $2, 'unranked')`, [u, IN]);
    expect((await one<{ queue: string }>(`select queue from public.aether_cup_games where user_id = $1 and game_key like '%:r3'`, [u])).queue).toBe('unranked');
    await db.exec(`alter table public.rank_results drop column queue`);
  });

  it('an Unranked lobby game enters on its Career row, once, and only an Unranked lobby row counts', async () => {
    const u = await newUser();
    const row = (queue: string | null, mode: string, placement: number, seed: number) => ({ queue, mode, placement, seed, at: '2026-12-02T15:00:00Z' });
    const put = (e: ReturnType<typeof row>) =>
      db.query(`insert into public.run_history (user_id, mode, entry, wins, created_at) values ($1, $2, $3, 0, $4)`, [u, e.mode, JSON.stringify(e), IN]);
    await put(row('unranked', 'lobby', 1, 11));
    expect(await entry(u, WEEK)).toEqual({ points: 3, games: 1 });
    await put(row('unranked', 'lobby', 1, 11)); // the same game uploaded again (a retry): no second score
    expect(await entry(u, WEEK)).toEqual({ points: 3, games: 1 });
    await put(row('unranked', 'lobby', 3, 12));
    expect(await entry(u, WEEK)).toEqual({ points: 4, games: 2 });
    await put(row('ranked', 'lobby', 1, 13)); // Ranked enters through rank_results, never through the Career row
    await put(row('unranked', 'practice', 1, 14)); // not a lobby game
    await put(row(null, 'lobby', 1, 15)); // a row from before queues
    expect(await entry(u, WEEK)).toEqual({ points: 4, games: 2 });
    expect((await one<{ queue: string }>(`select queue from public.aether_cup_games where user_id = $1 limit 1`, [u])).queue).toBe('unranked');
  });

  it('a Ranked Duos result scores both players with the team placement', async () => {
    const a = await newUser();
    const b = await newUser();
    const team = '10000000-0000-0000-0000-000000000001';
    await db.query('insert into public.duos_teams (id, user_lo, user_hi) values ($1, $2, $3)', [team, a, b]);
    await db.query(`insert into public.duos_rank_results (team_id, match_id, placement, created_at) values ($1, '20000000-0000-0000-0000-000000000001', 1, $2)`, [team, IN]);
    expect(await entry(a, WEEK)).toEqual({ points: 3, games: 1 });
    expect(await entry(b, WEEK)).toEqual({ points: 3, games: 1 });
  });

  it('no API role can record points or settle, and no API role writes the tables', async () => {
    const u = await newUser();
    for (const role of ['anon', 'authenticated']) {
      expect(await asRole(role, u, () => raises('select public.aether_cup_record($1, $2, $3, $4, $5, $6)', [u, 'ranked', 'solo', 'cheat', 1, IN]))).toMatch(/permission denied/);
      expect(await asRole(role, u, () => raises(`select public.aether_cup_settle('2026-11-24')`))).toMatch(/permission denied/);
      expect(await asRole(role, u, () => raises(`select public.aether_cup_settle_due()`))).toMatch(/permission denied/);
      expect(await asRole(role, u, () => raises(`update public.aether_cup_entries set points = 999`))).toMatch(/permission denied/);
      expect(await asRole(role, u, () => raises(`insert into public.aether_cup_games (user_id, game_key, week_id, queue, format, placement, points) values ($1, 'x', '2026-11-24', 'ranked', 'solo', 1, 3)`, [u]))).toMatch(/permission denied/);
    }
  });
});

describe('the payout', () => {
  const WEEK = '2026-11-03';
  const IN = '2026-11-05T18:00:00Z';

  it('ranks ties up, pays each band once through the ledger, and never pays twice', async () => {
    // A fresh field of 40 in its own week: points from a fixed spread with plenty of ties.
    const spread = [12, 9, 9, 7, 6, 6, 6, 5, 4, 4, 3, 3, 3, 3, 2, 2, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const users: string[] = [];
    for (const pts of spread) {
      const u = await newUser();
      users.push(u);
      // 3s and 1s from real placements, then one game that scores 0 so everyone qualified with a game.
      let left = pts;
      while (left >= 3) { await record(u, 'ranked', 'solo', `p${++gameSeq}`, 1, IN); left -= 3; }
      while (left >= 1) { await record(u, 'unranked', 'solo', `p${++gameSeq}`, 3, IN); left -= 1; }
      await record(u, 'ranked', 'solo', `p${++gameSeq}`, 7, IN);
    }
    const ranks = competitionRanks(spread);
    // The standings read (as one of the players) before the close settles nothing: the week ended in the past here, so
    // the read's fallback pays it. Read it as the 5th player.
    const viewer = users[4]!;
    const st = await asRole('authenticated', viewer, async () => (await one<{ s: any }>(`select public.aether_cup_standings('${WEEK}', 10) as s`)).s);
    expect(st.players).toBe(40);
    expect(st.settled).toBe(true);
    expect(st.rows.map((r: { rank: number }) => r.rank)).toEqual(ranks.slice(0, 10));
    expect(st.me).toEqual({ rank: ranks[4], points: 6, games: 3, bandId: bandOfRank(ranks[4]!, 40)!.id });
    expect(st.bands.map((b: { cutoff: number }) => b.cutoff)).toEqual(bandCutoffs(40));
    expect(st.lastWeek).toMatchObject({ weekId: WEEK, rank: ranks[4], players: 40 });

    for (let i = 0; i < users.length; i++) {
      const band = bandOfRank(ranks[i]!, 40)!;
      expect(await balance(users[i]!)).toBe(band.aether);
      const p = await one<{ rank: number; band_id: string; aether: number }>('select rank, band_id, aether from public.aether_cup_payouts where user_id = $1 and week_id = $2', [users[i], WEEK]);
      expect(p).toEqual({ rank: ranks[i], band_id: band.id, aether: band.aether });
    }
    // Ties tie up: the two 9s share 2nd; every 0 shares the same rank and band.
    expect(ranks.slice(0, 4)).toEqual([1, 2, 2, 4]);

    // Never twice: settle again, settle_due again, and a forced replay of the ledger key all change nothing.
    expect((await one<{ r: { status: string } }>(`select public.aether_cup_settle('${WEEK}') as r`)).r.status).toBe('already_settled');
    await db.exec(`update public.aether_cup_weeks set settled_at = null where week_id = '${WEEK}'`);
    await db.exec(`delete from public.aether_cup_payouts where week_id = '${WEEK}'`);
    await one(`select public.aether_cup_settle('${WEEK}') as r`);
    for (let i = 0; i < users.length; i++) expect(await balance(users[i]!)).toBe(bandOfRank(ranks[i]!, 40)!.aether);
    expect((await one<{ n: number }>(`select count(*)::int as n from public.aether_ledger where reason = 'aether_cup' and source_id = 'cup:${WEEK}'`)).n).toBe(40);
  });

  it('a running week does not pay, and a closed week refuses new games', async () => {
    const u = await newUser();
    const now = cupWeekAt(Date.now(), GENERAL); // the plain weekly clock, as this file's config row has no launch
    if (now.live) {
      expect((await record(u, 'ranked', 'solo', 'live1', 1, new Date().toISOString())).status).toBe('ok');
      expect((await one<{ r: { status: string } }>(`select public.aether_cup_settle('${now.weekId}') as r`)).r.status).toBe('live');
    }
    expect((await record(u, 'ranked', 'solo', 'late', 1, '2026-11-05T19:00:00Z')).status).toBe('closed');
  });

  it('keeps every earlier ledger reason and adds aether_cup', async () => {
    const def = (await one<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'aether_ledger_reason_check'`)).d;
    for (const r of ['ranked', 'versus', 'gauntlet', 'crate_purchase', 'crate_focus', 'grant', 'aether_cup']) expect(def).toContain(`'${r}'`);
    // Re-running the migration is a no-op (idempotent).
    await db.exec(CUP);
    expect((await one<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'aether_ledger_reason_check'`)).d).toBe(def);
  });

  it('signed out reads the standings with no "me"', async () => {
    const st = await asRole('anon', null, async () => (await one<{ s: any }>(`select public.aether_cup_standings('2026-11-03', 3) as s`)).s);
    expect(st.rows).toHaveLength(3);
    expect(st.me).toBeNull();
    expect(st.week).toMatchObject({ weekId: '2026-11-03', live: false });
  });
});
