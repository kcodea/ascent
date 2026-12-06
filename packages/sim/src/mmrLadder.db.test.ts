/**
 * THE MMR LADDER, EXECUTED (owner 2026-11-28, R-RANK-MMR-01 / R-RANK-MMR-02). PGlite builds the ladder exactly as
 * production has it (the medal-rank chain through the bonus-floor `settle_rank`), plays REAL v1 games through the old
 * function to make genuine v1 history, then runs `2026-12-02-mmr-ladder-duos.sql` + `2026-12-02-mmr-ladder.sql` (twice:
 * idempotent) and checks:
 *
 * - every stored v1 profile, rank_results row, run_history stamp and Duos team rank converts to
 *   `convertV1Position` (MMR = round(v1 scalar × 10 / 3)), stamped rules version 2, gate flags cleared;
 * - the new `settle_rank` agrees with `resolveRank(RANK_RULES)` field for field over a long random walk that crosses
 *   every medal both ways, and refuses a rules-version-1 submission;
 * - the new `settle_duos_rank` agrees with `resolveRank(DUOS_RANK_RULES)`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DUOS_RANK_RULES, RANK_RULES, convertV1Position, positionFromMmr, rankScalar, resolveRank, type RankPosition,
} from './rank';

const root = join(__dirname, '../../..');
const mig = (f: string): string => readFileSync(join(root, 'supabase/migrations', f), 'utf8');
const OLD_CHAIN = ['2026-09-20-medal-rank.sql', '2026-09-22-fight-ledger.sql', '2026-09-22-lobby-strength-going-in.sql', '2026-09-22-lobby-strength-bonus-floor.sql'].map(mig);
// filename (= apply) order; the 2026-12-25 retune (owner 2026-12-05, R-RANK-MMR-01 amended) replaces both settle functions' tables
const MMR = [mig('2026-12-02-mmr-ladder-duos.sql'), mig('2026-12-02-mmr-ladder.sql'), mig('2026-12-25-mmr-table-retune.sql')].join('\n');

/** The Duos team-rating section of the ranked-duos migration (tables, json, the v1 settle) — the rest needs Versus. */
const duosSrc = mig('2026-10-29-ranked-duos.sql');
const DUOS_V1 = duosSrc.slice(duosSrc.indexOf('-- ── 4. The team\'s rating'), duosSrc.indexOf('-- ── 5. The duo pool'));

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
const PLAYERS = 12;
let db: PGlite;

/** A deterministic LCG (no Math.random in sim). */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s; };
}

async function settle(user: string, runId: string, placement: number, rules: number, seed: number): Promise<any> {
  const r = await db.query<{ j: any }>('select public.settle_rank($1, $2, $3, 3, $4, $5) as j', [user, runId, placement, rules, seed]);
  // Age the ledger so a long walk is not refused by the real 20-per-10-minutes rate limit.
  await db.query("update public.rank_results set created_at = created_at - interval '1 day' where user_id = $1", [user]);
  return r.rows[0]!.j;
}

/** v1 snapshots taken BEFORE the migration, to compare against after. */
const v1Profiles = new Map<string, { position: RankPosition; highest: RankPosition }>();
const v1Results: { user: string; runId: string; before: RankPosition; after: RankPosition }[] = [];
let v1Team: { position: RankPosition; highest: RankPosition } | null = null;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  for (const sql of OLD_CHAIN) await db.exec(sql);
  await db.exec(DUOS_V1);

  // Real v1 history: each player plays a biased walk through the OLD settle_rank, with a career row per game.
  const next = lcg(777);
  for (let i = 1; i <= PLAYERS; i++) {
    const user = U(i);
    await db.query('insert into auth.users (id) values ($1)', [user]);
    const games = 10 + i * 9;
    for (let g = 0; g < games; g++) {
      const placement = [1, 1, 2, 3, 4, 4, 5, 8][next() % 8]!;
      const seed = i * 10_000 + g;
      await db.query(`insert into public.run_history (user_id, mode, placement, entry) values ($1, 'lobby', $2, $3)`, [user, placement, JSON.stringify({ seed: String(seed) })]);
      const out = await settle(user, `run-${i}-${g}`, placement, 1, seed);
      v1Results.push({ user, runId: `run-${i}-${g}`, before: out.result.before, after: out.result.after });
    }
    const p = (await db.query<{ j: any }>('select public.rank_profile_json(p) as j from public.profiles p where user_id = $1', [user])).rows[0]!.j;
    v1Profiles.set(user, { position: p.position, highest: p.highest });
  }
  // A v1 Duos team.
  await db.query(`insert into public.duos_teams (id, name, user_lo, user_hi) values ($1, 'T', $2, $3)`, [U(900), U(1), U(2)]);
  for (let g = 0; g < 60; g++) await db.query('select public.settle_duos_rank($1, $2, $3)', [U(900), U(5000 + g), [1, 1, 2, 3][next() % 4]!]);
  const t = (await db.query<any>('select * from public.duos_team_ranks where team_id = $1', [U(900)])).rows[0];
  v1Team = { position: { divisionIndex: t.division, points: t.points }, highest: { divisionIndex: t.highest_division, points: t.highest_points } };

  await db.exec(MMR);
  await db.exec(MMR); // idempotent: only rules-version-1 rows convert
}, 180_000);
afterAll(async () => { await db?.close(); });

const strip = (p: RankPosition): RankPosition => ({ divisionIndex: p.divisionIndex, points: p.points });

describe('the v1 → MMR conversion (owner 2026-11-28: "convert in place", history too)', () => {
  it('the v1 history actually reached past Bronze (the fixture means something)', () => {
    expect(Math.max(...[...v1Profiles.values()].map((p) => p.highest.divisionIndex))).toBeGreaterThanOrEqual(6);
  });

  it('every profile converts to convertV1Position, rating = MMR, version 2, revision bumped, no armed flag', async () => {
    const rows = (await db.query<any>('select * from public.profiles order by user_id')).rows;
    expect(rows).toHaveLength(PLAYERS);
    for (const row of rows) {
      const v1 = v1Profiles.get(row.user_id)!;
      const pos = convertV1Position(v1.position);
      expect({ divisionIndex: row.rank_division, points: row.rank_points }).toEqual(strip(pos));
      expect({ divisionIndex: row.rank_highest_division, points: row.rank_highest_points }).toEqual(strip(convertV1Position(v1.highest)));
      expect(row.rating).toBe(rankScalar(pos));
      expect(row.rank_rules_version).toBe(2);
      expect(row.rank_demotion_ready).toBe(false);
    }
  });

  it('every rank_results row and every career stamp converts the same way, with gate flags cleared', async () => {
    const rows = (await db.query<any>('select * from public.rank_results')).rows;
    expect(rows).toHaveLength(v1Results.length);
    const byRun = new Map(rows.map((r) => [`${r.user_id}|${r.run_id}`, r]));
    for (const v of v1Results) {
      const r = byRun.get(`${v.user}|${v.runId}`)!;
      const b = convertV1Position(v.before);
      const a = convertV1Position(v.after);
      expect({ divisionIndex: r.division_before, points: r.points_before }).toEqual(strip(b));
      expect({ divisionIndex: r.division_after, points: r.points_after }).toEqual(strip(a));
      expect(r.applied_delta).toBe(rankScalar(a) - rankScalar(b));
      expect([r.rules_version, r.was_promotion_game, r.was_demotion_game, r.promotion_unlocked, r.demotion_unlocked, r.promotion_kind]).toEqual([2, false, false, false, false, null]);
      expect(r.promoted).toBe(a.divisionIndex > b.divisionIndex);
      expect(r.demoted).toBe(a.divisionIndex < b.divisionIndex);
    }
    const hist = (await db.query<any>(`select entry from public.run_history where entry ? 'rank'`)).rows;
    expect(hist).toHaveLength(v1Results.length);
    for (const { entry } of hist) {
      expect(entry.rank.rulesVersion).toBe(2);
      expect(entry.ratingBefore).toBe(rankScalar(entry.rank.before));
      expect(entry.ratingAfter).toBe(rankScalar(entry.rank.after));
      expect(entry.ratingDelta).toBe(entry.rank.appliedDelta);
      expect(entry.rank.wasPromotionGame).toBe(false);
    }
  });

  it('the Duos team rank converts too', async () => {
    const t = (await db.query<any>('select * from public.duos_team_ranks where team_id = $1', [U(900)])).rows[0];
    expect({ divisionIndex: t.division, points: t.points }).toEqual(strip(convertV1Position(v1Team!.position)));
    expect({ divisionIndex: t.highest_division, points: t.highest_points }).toEqual(strip(convertV1Position(v1Team!.highest)));
    expect(t.rules_version).toBe(2);
    const old = (await db.query<{ n: number }>('select count(*)::int as n from public.duos_rank_results where rules_version <> 2')).rows[0]!.n;
    expect(old).toBe(0);
  });

  it('the new constraints hold the 24 × 250 shape', async () => {
    await expect(db.query('update public.profiles set rank_points = 250 where rank_division < 23')).rejects.toThrow();
    await expect(db.query('update public.profiles set rank_division = 24')).rejects.toThrow();
  });
});

describe('the MMR settle_rank (R-RANK-MMR-01)', () => {
  it('refuses a rules-version-1 submission', async () => {
    await expect(settle(U(1), 'old-client', 1, 1, 1)).rejects.toThrow(/unsupported_rules/);
  });

  it('agrees with resolveRank field for field over a random walk across every medal, both ways', async () => {
    const user = U(77);
    await db.query('insert into auth.users (id) values ($1)', [user]);
    let pos: RankPosition = positionFromMmr(0);
    let reached = 0;
    let dropped = 0;
    const next = lcg(99);
    for (let i = 0; i < 400; i++) {
      // Climb hard for the first half, then fall: every medal line is crossed both ways.
      const placement = i < 220 ? [1, 1, 1, 2, 2, 3, 4, 8][next() % 8]! : [8, 8, 7, 6, 5, 4, 3, 1][next() % 8]!;
      const out = await settle(user, `walk-${i}`, placement, 2, 50_000 + i);
      const ts = resolveRank(pos, placement, RANK_RULES);
      expect(out.status).toBe('ok');
      expect(out.result.after, `game ${i}`).toEqual(ts.after);
      expect([out.result.baseDelta, out.result.appliedDelta, out.result.cappedPoints, out.result.promoted, out.result.demoted, out.result.strengthBonus, out.result.wasPromotionGame, out.result.wasDemotionGame])
        .toEqual([ts.baseDelta, ts.appliedDelta, ts.cappedPoints, ts.promoted, ts.demoted, 0, false, false]);
      expect(out.result.rulesVersion).toBe(2);
      expect(out.profile.position).toEqual(ts.after);
      if (ts.demoted) dropped++;
      pos = ts.after;
      reached = Math.max(reached, pos.divisionIndex);
    }
    expect(reached, 'the walk reached Ascendant').toBeGreaterThanOrEqual(20);
    expect(dropped).toBeGreaterThan(10);
    const again = await settle(user, 'walk-3', 1, 2, 50_003);
    expect(again.status).toBe('deduped');
  });
});

describe('the MMR settle_duos_rank', () => {
  it('agrees with resolveRank(DUOS_RANK_RULES) over a random walk', async () => {
    await db.query(`insert into public.duos_teams (id, name, user_lo, user_hi) values ($1, 'W', $2, $3)`, [U(901), U(3), U(4)]);
    let pos: RankPosition = positionFromMmr(0);
    const next = lcg(5);
    for (let i = 0; i < 200; i++) {
      const placement = i < 120 ? [1, 1, 2, 4][next() % 4]! : [4, 4, 3, 1][next() % 4]!;
      const out = (await db.query<{ j: any }>('select public.settle_duos_rank($1, $2, $3) as j', [U(901), U(7000 + i), placement])).rows[0]!.j;
      const ts = resolveRank(pos, placement, DUOS_RANK_RULES);
      expect(out.result.after, `game ${i}`).toEqual(ts.after);
      expect([out.result.baseDelta, out.result.appliedDelta, out.result.promoted, out.result.demoted]).toEqual([ts.baseDelta, ts.appliedDelta, ts.promoted, ts.demoted]);
      pos = ts.after;
    }
    expect(pos.divisionIndex).toBeGreaterThanOrEqual(0);
  });
});
