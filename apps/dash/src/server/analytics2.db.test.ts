import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { STUB, STUB_V2, readMigration, readMigrationV2 } from './analyticsDb';

/**
 * THE ROUND-TWO ANALYTICS RPCs, EXECUTED (supabase/migrations/2026-11-29-analytics-v2.sql): players (retention +
 * engagement), social (live now + social), progression (ladder + levels + achievements + cosmetics), health (crashes,
 * bugs, ops checks, database size, retention runs, balance trends). Both migrations applied twice (idempotent).
 * Proves the grants are locked to service_role and the numbers come out right on a small known seed.
 */
const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const C = '00000000-0000-0000-0000-00000000000c';
const BOT = '00000000-0000-0000-0000-0000000000ff';
const CLAUDE = '00000000-0000-0000-0000-0000000000ee';

const SEED = `
  insert into auth.users (id, created_at, is_anonymous) values ('${A}', now() - interval '40 days', false), ('${B}', now(), true),
    ('${C}', now(), false), ('${BOT}', now(), true), ('${CLAUDE}', now(), true);
  insert into public.profiles (user_id, author, rank_season, rank_division, account_xp, account_level, equipped_title_id) values
    ('${A}', 'Kevin', 3, 7, 500, 5, 't1'), ('${B}', 'Guest', 3, 2, 100, 2, 't1'), ('${C}', 'Cee', 2, 10, 0, 1, null),
    ('${CLAUDE}', 'Claudebot3', 3, 16, 900, 9, 't9');
  insert into public.versus_test_bots values ('${BOT}');

  -- A: first game 10 days ago, back 9 days ago, again today. B: first game 3 days ago (practice), never back. C: first today.
  insert into public.run_history (user_id, patch, hero_id, placement, mode, entry, created_at) values
    ('${A}', 'p', 'warden', 2, 'lobby', '{"seed": 1, "activeMs": 600000, "dominantTribe": "kobold", "board": {"runes": ["r1", "r2"], "ancient": {"id": "death"}, "minions": [{"cardId": "m1", "golden": true}, {"cardId": "m2"}]}}', now() - interval '10 days'),
    ('${A}', 'p', 'warden', 5, 'lobby', '{"seed": 2, "dominantTribe": "kobold", "board": {"runes": ["r1"]}}', now() - interval '9 days'),
    ('${A}', 'p', 'indy', 1, 'lobby', '{"seed": 3, "unrated": "all-generated", "board": {"runes": ["r9"]}}', now()),
    ('${CLAUDE}', 'p', 'warden', 8, 'lobby', '{"seed": 9, "activeMs": 999999999}', now());
  insert into public.practice_games (user_id, patch, hero_id, placement, tp_active_ms, created_at) values
    ('${B}', 'p', 'coran', 3, '1200000', now() - interval '3 days'), ('${C}', 'p', 'coran', 4, null, now());
  insert into public.rank_results (user_id, run_id, seed, division_before, season, applied_delta, promoted, demoted, created_at) values
    ('${A}', 'r1', 1, 6, 3, 40, true, false, now() - interval '10 days'), ('${A}', 'r2', 2, 7, 3, -10, false, false, now() - interval '9 days'),
    ('${B}', 'r3', 5, 2, 3, 20, false, false, now() - interval '3 days'), ('${CLAUDE}', 'r9', 9, 16, 3, 99, true, false, now());

  insert into public.player_presence values ('${A}', 'in_game', 'lobby', now()), ('${B}', 'online', null, now()),
    ('${C}', 'offline', null, now()), ('${BOT}', 'in_game', 'versus', now());
  insert into public.player_presence (user_id, status, updated_at) select md5('stale')::uuid, 'online', now() - interval '10 minutes';
  insert into public.spectate_presence values ('${C}', 'run', now()), ('${B}', 'run', now() - interval '20 minutes');
  insert into public.versus_matches (phase, p1_user, p2_user, p1_hero, p2_hero, winner_seat, completed_at) values
    ('complete', '${A}', '${B}', 'warden', 'fi', 'p1', now()), ('complete', '${A}', '${BOT}', 'warden', 'fi', 'p1', now());
  insert into public.versus_group_matches (phase, seat_count, options, dev_forced, completed_at) values
    ('complete', 4, '{"mode": "duos"}', false, now()), ('complete', 4, '{"mode": "group"}', true, now());
  insert into public.duos_teams (user_lo, user_hi, created_at) values ('${A}', '${B}', now() - interval '1 day');
  insert into public.friendships (user_a, user_b, requester, status, created_at, accepted_at) values
    ('${A}', '${B}', '${A}', 'accepted', now() - interval '2 days', now()), ('${A}', '${C}', '${A}', 'pending', now(), null);
  insert into public.friend_invites (from_user, to_user, kind, status) values ('${A}', '${B}', 'versus_room', 'accepted'), ('${A}', '${C}', 'duos_party', 'pending');
  insert into public.direct_messages (sender, recipient, body) values ('${A}', '${B}', 'secret one'), ('${B}', '${A}', 'secret two'), ('${BOT}', '${A}', 'bot');

  insert into public.achievement_catalog values ('a1', 'career'), ('a2', 'career'), ('a3', 'ranked');
  insert into public.achievement_completions values ('${A}', 'a1', now()), ('${B}', 'a1', now() - interval '3 days'), ('${A}', 'a2', now() - interval '60 days');
  insert into public.cosmetic_catalog values ('skin1', 'hero_skin'), ('frame1', 'portrait_frame');
  insert into public.cosmetic_loadouts values ('${A}', 'skin', 'warden', 'skin1'), ('${B}', 'skin', 'warden', 'skin1'), ('${BOT}', 'skin', 'warden', 'skin1'),
    ('${A}', 'frame', '', 'frame1');

  -- telemetry for the card + rune view: A ranked 2nd and 5th, B ranked 3rd, A unrated 1st, C ranked 7th on another set, the Claudebot
  insert into public.run_telemetry (user_id, hero_id, hero_offer, source, placement, unrated, set_id, offered_cards, bought_cards, discover_offered_cards, discover_bought_cards, offered_runes, picked_runes, created_at) values
    ('${A}', 'warden', '{mode:lobby}', 'ladder', 2, false, 'set2', '{m1,m2,s1}', '{m1}', '{}', '{}', '{r1,r2}', '{r1}', now() - interval '10 days'),
    ('${A}', 'warden', '{mode:lobby}', 'ladder', 5, false, 'set2', '{m1,m2}', '{m2}', '{}', '{}', '{r1,r3}', '{r3}', now() - interval '9 days'),
    ('${B}', 'indy', '{mode:lobby}', 'ladder', 3, false, 'set2', '{m1,m2}', '{m1}', '{s1}', '{s1}', '{r1}', '{r1}', now() - interval '3 days'),
    ('${A}', 'indy', '{mode:lobby}', 'ladder', 1, true, 'set2', '{m1}', '{m1}', '{}', '{}', '{}', '{}', now()),
    ('${C}', 'indy', '{mode:lobby}', 'ladder', 7, false, 'set3', '{m1}', '{m1}', '{}', '{}', '{}', '{}', now()),
    ('${CLAUDE}', 'indy', '{mode:lobby}', 'ladder', 8, false, 'set2', '{m1}', '{m1}', '{}', '{}', '{r1}', '{r1}', now());
  insert into public.client_crash_reports (build, last_step) values ('b1', 'boot'), ('b1', 'shop');
  insert into public.bug_reports (status, severity) values ('open', 'high');
  insert into ops.health_checks (run_id, source, check_name, status, detail) values ('x', 'cron', 'pool', 'ok', '{}'), ('x', 'cron', 'writes', 'fail', '{"why": "none"}');
  insert into ops.retention_rules (rule, keep_days, batch_limit, last_deleted, total_deleted) values ('perf_runs', 60, 5000, 3, 9);
  insert into ops.events (source, kind, detail) values ('retention', 'run', '{"deleted": 3, "failed": 0}'), ('health', 'x', '{}');
`;

let db: PGlite;
async function as<T>(role: 'anon' | 'authenticated' | 'service_role', sql: string): Promise<T[]> {
  await db.exec('begin');
  try {
    await db.exec(`set local role ${role}`);
    const r = await db.query<T>(sql);
    await db.exec('commit');
    return r.rows;
  } catch (e) {
    await db.exec('rollback');
    throw e;
  }
}
type Json = Record<string, any>;
const call = async (fn: string, from = 'current_date - 29'): Promise<Json> =>
  (await as<{ j: Json }>('service_role', `select public.${fn}(${from}, null, 'UTC') as j`))[0]!.j;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(STUB_V2);
  await db.exec(SEED);
  for (let i = 0; i < 2; i++) { await db.exec(readMigration()); await db.exec(readMigrationV2()); }
}, 60_000);
afterAll(async () => { await db.close(); });

const FNS = ['analytics_players', 'analytics_social', 'analytics_progression', 'analytics_health', 'analytics_balance'];

describe('round-two grants', () => {
  for (const role of ['anon', 'authenticated'] as const) {
    it(`${role} cannot execute any of the four or the private functions behind them`, async () => {
      for (const fn of FNS) await expect(as(role, `select public.${fn}(null, null, 'UTC')`)).rejects.toThrow(/permission denied/);
      await expect(as(role, "select analytics.players(null, null, 'UTC')")).rejects.toThrow(/permission denied/);
    });
  }
  it('only service_role (and the owner) hold EXECUTE, and each is SECURITY DEFINER with a pinned search_path', async () => {
    const grants = (await db.query<{ grantee: string }>(`select distinct grantee from information_schema.routine_privileges
      where routine_name = any ($1) and privilege_type = 'EXECUTE'`, [FNS])).rows;
    expect(new Set(grants.map((g) => g.grantee))).toEqual(new Set(['service_role', 'postgres']));
    const procs = (await db.query<{ prosecdef: boolean; proconfig: string[] | null }>('select prosecdef, proconfig from pg_proc where proname = any ($1)', [FNS])).rows;
    expect(procs).toHaveLength(5);
    for (const p of procs) { expect(p.prosecdef).toBe(true); expect(p.proconfig?.some((c) => c.startsWith('search_path='))).toBe(true); }
  });
});

describe('analytics_players', () => {
  it('retention: cohort by first finished game, only counted once the window has passed', async () => {
    const p = await call('analytics_players');
    expect(p.retention.cohort).toBe(3); // A, B, C (never the Claudebot)
    expect(p.retention.d1).toEqual({ eligible: 2, returned: 1 }); // A came back the next day; B did not; C's day 1 is not over
    expect(p.retention.d7).toEqual({ eligible: 1, returned: 1 });
    expect(p.retention.d30).toEqual({ eligible: 0, returned: 0 });
    expect(p.cohorts.reduce((a: number, c: Json) => a + c.players, 0)).toBe(3);
  });
  it('DAU / WAU / MAU, games per player, hours played and the heatmap', async () => {
    const p = await call('analytics_players');
    expect(p.active).toMatchObject({ dau: 3, wau: 3, mau: 3 }); // B played the 1v1 against A today
    expect(Number(p.active.stickiness)).toBeGreaterThan(0);
    expect(p.gamesPerPlayer.players).toBe(3);
    // A: 3 lobby + the 1v1 + Duos = 5; B: practice + the 1v1 = 2; C: 1
    expect(p.gamesPerPlayer.buckets.find((b: Json) => b.label === '1').players).toBe(1);
    expect(p.gamesPerPlayer.buckets.find((b: Json) => b.label === '4-7').players).toBe(1);
    expect(p.gamesPerPlayer.buckets.find((b: Json) => b.label === '2-3').players).toBe(1);
    // 600 000 ms (A's Career entry) + 1 200 000 ms (B's practice) = 0.5 h; the Claudebot's huge value is excluded
    expect(p.playTime).toMatchObject({ hours: 0.5, timedGames: 2, games: 5 });
    expect(p.heatmap.reduce((a: number, h: Json) => a + h.games, 0)).toBe(7); // 3 lobby + 2 practice + duel + duos
  });
});

describe('analytics_social', () => {
  it('now: online in the last 5 minutes, in a game by mode, watching in the last 3; never the bot', async () => {
    const s = await call('analytics_social');
    expect(s.now).toMatchObject({ online: 2, inGame: 1, byMode: { lobby: 1 }, watching: 1 });
  });
  it('per-bucket social counts, DMs counted but never read', async () => {
    const s = await call('analytics_social');
    expect(s.totals).toMatchObject({ versus_duel: 1, versus_duos: 1, duos_team: 1, friend_request: 2, friend_accept: 1, invite_versus: 1, invite_duos: 1, dm: 2 });
    expect(s.totals.versus_group).toBeUndefined(); // the dev-forced match
    expect(s.invites).toEqual({ sent: 2, accepted: 1 });
    expect(s.friendships).toEqual({ accepted: 1, pending: 1 });
    expect(JSON.stringify(s)).not.toContain('secret');
  });
});

describe('analytics_progression', () => {
  it('divisions this season, points movement, levels, achievements and cosmetics', async () => {
    const p = await call('analytics_progression');
    expect(p.season).toBe(3);
    expect(p.divisions).toEqual([{ division: 2, medal: 'Bronze', players: 1 }, { division: 7, medal: 'Gold', players: 1 }]);
    expect(p.movement).toMatchObject({ games: 3, players: 2, netPoints: 50, promotions: 1, demotions: 0 });
    expect(p.levels).toMatchObject({ players: 2, max: 5 });
    expect(p.achievements.inRange).toBe(2);
    expect(p.achievements.most[0]).toEqual({ id: 'a1', players: 2 });
    expect(p.achievements.least[0]).toEqual({ id: 'a3', players: 0 });
    expect(p.equipped[0]).toEqual({ id: 'skin1', category: 'hero_skin', players: 2 });
    expect(p.titles).toEqual([{ id: 't1', players: 2 }]);
  });
});

describe('analytics_health', () => {
  it('crashes, bugs, ops checks, retention, database size', async () => {
    const h = await call('analytics_health');
    expect(h.crashes.total).toBe(2);
    expect(h.crashes.byBuild).toEqual([{ build: 'b1', n: 2 }]);
    expect(h.bugs).toMatchObject({ total: 1, byStatus: { open: 1 }, bySeverity: { high: 1 } });
    expect(h.ops.latest.map((l: Json) => `${l.check}:${l.status}`).sort()).toEqual(['pool:ok', 'writes:fail']);
    expect(h.ops.retentionRules[0]).toMatchObject({ rule: 'perf_runs', lastDeleted: 3, totalDeleted: 9 });
    expect(h.ops.retentionRuns).toHaveLength(1);
    expect(h.database.bytes).toBeGreaterThan(0);
    expect(h.database.limitBytes).toBe(524288000);
    expect(h.database.tables.length).toBeGreaterThan(0);
  });
  it('carries no balance data (its own call)', async () => {
    const h = await call('analytics_health');
    expect(h.trends).toBeUndefined();
  });
});

const balance = async (from = 'current_date - 29', mode = 'ranked', set: string | null = null): Promise<Json> =>
  (await as<{ j: Json }>('service_role', `select public.analytics_balance(${from}, null, 'UTC', '${mode}', ${set ? `'${set}'` : 'null'}) as j`))[0]!.j;
const row = (b: Json, kind: string, id: string) => {
  const r = (b.items[kind] ?? []).find((x: unknown[]) => x[0] === id);
  return r && { seen: r[1], taken: r[2], takenPlayers: r[3], takenAvg: Number(r[4]), passed: r[7], passedAvg: r[9] == null ? null : Number(r[9]), finalN: r[11], finalGolden: r[13] };
};

describe('analytics_balance', () => {
  it('the migration rolls up nothing; the catch-up fills one day at a time, at most n days a call, oldest first', async () => {
    const q = async <T>(sql: string) => (await db.query<T>(sql)).rows[0]!;
    expect((await q<{ n: number }>('select count(*)::int as n from analytics.balance_daily')).n).toBe(0);
    // before any catch-up only today is read live: the unrated + set3 + Claudebot runs are today, so ranked sees just C (set3)
    const before = await balance();
    expect(before.rolledThrough).toBeNull();
    expect(row(before, 'card', 'm1')).toMatchObject({ taken: 1, takenAvg: 7 });
    // the oldest telemetry is 10 days ago (UTC): 3 days a call
    const s1 = await q<{ j: Json }>('select analytics.balance_backfill_step(3) as j');
    const tenAgo = (await q<{ d: string }>("select ((now() at time zone 'UTC')::date - 10)::text as d")).d;
    expect(s1.j).toMatchObject({ from: tenAgo, days: 3, remaining: 7 });
    expect(s1.j.rows).toBeGreaterThan(0);
    const s2 = await q<{ j: Json }>('select analytics.balance_rollup_catchup(5) as j');
    expect(s2.j).toMatchObject({ days: 5, remaining: 2 });
    const s3 = await q<{ j: Json }>('select analytics.balance_rollup_catchup(14) as j');
    expect(s3.j).toMatchObject({ days: 2, remaining: 0 });
    const s4 = await q<{ j: Json }>('select analytics.balance_rollup_catchup(14) as j');
    expect(s4.j).toMatchObject({ days: 0, remaining: 0 }); // nothing left: a no-op
    // a day rolled again gives the same rows (idempotent)
    const sig = "select string_agg(day || kind || item || taken || n || sum_place || sumsq || top4 || array_to_string(players, ','), '|' order by day, kind, item, taken) as s from analytics.balance_daily";
    const a = (await q<{ s: string }>(sig)).s;
    await db.query("select analytics.balance_rollup_day((now() at time zone 'UTC')::date - 10)");
    expect((await q<{ s: string }>(sig)).s).toBe(a);
  });

  it('heroes, tribes and Ancients from ranked Career rows', async () => {
    const b = await balance();
    expect(b.trendBucket).toBe('week');
    expect(b.trends.hero.find((x: Json) => x.id === 'warden')).toMatchObject({ games: 2, avgPlacement: 3.5, top4Rate: 0.5 });
    expect(b.trends.hero.find((x: Json) => x.id === 'indy')).toBeUndefined(); // that game was unrated
    expect(b.trends.tribe[0]).toMatchObject({ id: 'kobold', games: 2 });
    expect(b.trends.ancient).toEqual([expect.objectContaining({ id: 'death', games: 1, avgPlacement: 2 })]);
  });
  it('every hero, tribe and Ancient with a game comes back: no top-12 / top-8 cut (owner 2026-11-30)', async () => {
    await db.exec('begin');
    try {
      const vals = Array.from({ length: 15 }, (_, i) =>
        `('${A}', 'p', 'h${i}', ${(i % 8) + 1}, 'lobby', '{"seed": ${100 + i}, "dominantTribe": "t${i}", "board": {"ancient": {"id": "a${i % 11}"}}}', now() - interval '1 day')`).join(', ');
      await db.exec(`insert into public.run_history (user_id, patch, hero_id, placement, mode, entry, created_at) values ${vals}`);
      const b = (await db.query<{ j: Json }>("select analytics.balance(current_date - 29, null, 'UTC', 'ranked', null) as j")).rows[0]!.j;
      expect(b.trends.hero).toHaveLength(16); // warden + 15 new (was cut to 12)
      expect(b.trends.tribe).toHaveLength(16); // kobold + 15 new (was cut to 12)
      expect(b.trends.ancient).toHaveLength(12); // death + a0..a10 (was cut to 8)
      expect(b.trends.hero[0]).toMatchObject({ id: 'warden', games: 2 }); // most played first, then by id
      expect(b.trends.hero.slice(1).map((x: Json) => x.id)).toEqual([...Array.from({ length: 15 }, (_, i) => `h${i}`)].sort());
    } finally {
      await db.exec('rollback');
    }
  });
  it('cards: taken vs offered-and-passed at equal access, one observation per run, never the bot or unrated', async () => {
    const b = await balance();
    expect(b.runs).toBe(4); // A 2nd, A 5th, B 3rd, C 7th (set3); not the unrated run, not the Claudebot
    expect(row(b, 'card', 'm1')).toMatchObject({ seen: 4, taken: 3, takenPlayers: 3, takenAvg: 4, passed: 1, passedAvg: 5, finalN: 1, finalGolden: 1 });
    expect(row(b, 'card', 'm2')).toMatchObject({ taken: 1, passed: 2, passedAvg: 2.5 });
    expect(row(b, 'card', 's1')).toMatchObject({ taken: 1, takenAvg: 3, passed: 1, passedAvg: 2 }); // the spell: B took it, A passed it
    expect(b.field).toMatchObject({ n: 4, avg: 4.25 });
  });
  it('runes: picked vs offered-and-skipped (equal forge access)', async () => {
    const b = await balance();
    expect(row(b, 'rune', 'r1')).toMatchObject({ taken: 2, takenAvg: 2.5, passed: 1, passedAvg: 5 });
    expect(row(b, 'rune', 'r2')).toMatchObject({ taken: 0, passed: 1 });
    expect(row(b, 'rune', 'r3')).toMatchObject({ taken: 1, passed: 0 });
  });
  it('cards + runes come from the daily rollup (finished UTC days) plus today live; the rollup is locked from clients', async () => {
    const rows = (await db.query<{ n: number; today: number }>("select count(*)::int as n, count(*) filter (where day >= (now() at time zone 'UTC')::date)::int as today from analytics.balance_daily")).rows[0]!;
    expect(rows.n).toBeGreaterThan(0);
    expect(rows.today).toBe(0); // today is never rolled up; it is read live
    await expect(as('authenticated', 'select * from analytics.balance_daily')).rejects.toThrow(/permission denied/);
    await expect(as('anon', 'select analytics.balance_rollup_catchup()')).rejects.toThrow(/permission denied/);
    // re-running the nightly job changes nothing
    const before = JSON.stringify(await balance());
    await db.query('select analytics.balance_rollup_catchup()');
    expect(JSON.stringify(await balance())).toBe(before);
  });

  it('filters: set and mode', async () => {
    expect(row(await balance(undefined, 'ranked', 'set2'), 'card', 'm1')).toMatchObject({ taken: 2, takenAvg: 2.5 });
    expect(row(await balance(undefined, 'unrated'), 'card', 'm1')).toMatchObject({ taken: 1, takenAvg: 1 });
    expect((await balance(undefined, 'all')).runs).toBe(5);
    expect((await balance(undefined, 'junk')).mode).toBe('ranked');
  });
});
