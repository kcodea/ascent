import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { STUB, STUB_V2, STUB_V3, readMigration, readMigrationV2, readMigrationV3 } from './analyticsDb';

/**
 * ROUND THREE, EXECUTED (supabase/migrations/2026-12-01-analytics-players-fun.sql): live players by name, the players
 * table, one player, and the fun stats. All three migrations applied twice (idempotent). Proves the grants are locked to
 * service_role, test accounts never show, no email is read, odd client values never break a read, and the numbers come
 * out right on a small known seed.
 */
const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const C = '00000000-0000-0000-0000-00000000000c';
const BOT = '00000000-0000-0000-0000-0000000000ff';
const CLAUDE = '00000000-0000-0000-0000-0000000000ee';
const NONAME = '00000000-0000-0000-0000-0000000000dd'; // an anonymous test guest with no handle: excluded

const SEED = `
  insert into auth.users (id, created_at, is_anonymous) values ('${A}', now() - interval '40 days', false), ('${B}', now(), true),
    ('${C}', now(), false), ('${BOT}', now(), true), ('${CLAUDE}', now(), true), ('${NONAME}', now(), true);
  insert into public.profiles (user_id, author, discriminator, rank_season, rank_division, account_xp, account_level) values
    ('${A}', 'LEMON', '9459', 3, 7, 500, 5), ('${B}', 'Bee', '2222', 2, 2, 100, 2), ('${C}', 'Cee', '3333', 3, 10, 0, 1),
    ('${CLAUDE}', 'Claudebot3', '0001', 3, 16, 900, 9);
  insert into public.versus_test_bots values ('${BOT}');
  insert into public.rank_results (user_id, run_id, seed, division_before, season, created_at) values ('${A}', 'r1', 1, 6, 3, now());

  insert into public.run_history (user_id, patch, hero_id, placement, mode, entry, created_at) values
    ('${A}', 'p', 'warden', 2, 'lobby', '{"seed": 1, "activeMs": 600000, "wave": 12, "dominantTribe": "kobold",
      "mvp": {"name": "Big Kobold", "damage": 340},
      "peak": {"cardId": "m9", "attack": 90, "health": 80, "golden": true, "wave": 11},
      "board": {"minions": [{"cardId": "m1", "attack": 40, "health": 50, "golden": true}, {"cardId": "m2", "attack": 3, "health": 3}]}}', now() - interval '2 days'),
    ('${A}', 'p', 'indy', 1, 'lobby', '{"seed": 2, "activeMs": "1200000", "wave": 15, "unrated": "all-generated", "dominantTribe": "dragon",
      "board": {"minions": [{"cardId": "m3", "attack": "x", "health": 7}]}}', now() - interval '1 day'),
    ('${A}', 'p', 'indy', 6, 'lobby', '{"seed": 3, "activeMs": 999999999, "board": "not a board"}', now()),
    ('${A}', 'p', 'indy', 4, 'lobby', '[1, 2, 3]', now()),
    ('${CLAUDE}', 'p', 'warden', 8, 'lobby', '{"seed": 9, "activeMs": 3000000, "board": {"minions": [{"cardId": "huge", "attack": 9999, "health": 9999}]}}', now()),
    ('${NONAME}', 'p', 'warden', 8, 'lobby', '{"seed": 8, "activeMs": 3000000}', now());
  insert into public.practice_games (user_id, patch, hero_id, placement, tp_active_ms, wave, final_board, created_at) values
    ('${B}', 'p', 'coran', 3, '1800000', 9, '{"minions": [{"cardId": "m4", "attack": 60, "health": 60}]}', now() - interval '3 days'),
    ('${C}', 'p', 'coran', 4, null, 5, null, now());
  insert into public.versus_matches (phase, p1_user, p2_user, p1_hero, p2_hero, winner_seat, completed_at) values
    ('complete', '${A}', '${B}', 'warden', 'fi', 'p2', now());

  insert into public.progression_results (user_id, run_id, mode, placement, facts_version, facts, settled_at) values
    ('${A}', 'g1', 'ranked', 2, 2, '{"metrics": {"alesCast": 30, "rubyPlays": 5, "goldSpentTurnMax": 41, "consumes": 2}}', now() - interval '2 days'),
    ('${A}', 'g2', 'ranked', 1, 2, '{"metrics": {"alesCast": 12, "rubyPlays": "lots", "goldSpentTurnMax": 55}}', now() - interval '1 day'),
    ('${B}', 'g3', 'practice', 3, 2, '{"metrics": {"alesCast": 35, "consumes": 9}}', now() - interval '3 days'),
    ('${B}', 'g4', 'tutorial', null, 2, '{"metrics": {"alesCast": 500}}', now()),
    ('${C}', 'g5', 'ranked', 4, 2, '{"metrics": {"alesCast": 77}}', now()),
    ('${C}', 'g7', 'ranked', 4, 1, '{"metrics": {"alesCast": 1000}}', now()),
    ('${C}', 'g6', 'versus', null, 2, '{"metrics": []}', now()),
    ('${CLAUDE}', 'g9', 'ranked', 8, 2, '{"metrics": {"alesCast": 9000}}', now());

  insert into public.player_presence (user_id, status, mode, game, updated_at) values
    ('${A}', 'in_game', 'ranked', '{"v": 1, "mode": "ranked", "hero": "warden", "round": 7, "phase": "shop", "place": {"rank": 3, "left": 5}}', now()),
    ('${B}', 'online', null, '{"v": 1, "act": "career"}', now()),
    ('${C}', 'offline', null, null, now()),
    ('${BOT}', 'in_game', 'versus', null, now()),
    ('${CLAUDE}', 'online', null, null, now());
  insert into public.player_presence (user_id, status, updated_at) select md5('stale')::uuid, 'online', now() - interval '10 minutes';
  insert into public.packs (user_id, source, state, price_paid, created_at, opened_at) values
    ('${A}', 'shop:1', 'opened', 300, now() - interval '1 day', now() - interval '1 day'),
    ('${A}', 'shop:2', 'opened', 100, now() - interval '2 days', now() - interval '2 days'),
    ('${A}', 'level:5', 'opened', 0, now() - interval '3 days', now() - interval '3 days'),
    ('${A}', 'shop:3', 'sealed', 200, now(), null),
    ('${A}', 'shop:old', 'opened', 999, now() - interval '90 days', now() - interval '90 days'),
    ('${B}', 'shop:9', 'opened', 500, now(), now());
  insert into public.spectate_presence values ('${B}', 'run', now()), ('${C}', 'run', now() - interval '20 minutes');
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
const one = async (sql: string): Promise<Json> => (await as<{ j: Json }>('service_role', `select ${sql} as j`))[0]!.j;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(STUB_V2);
  await db.exec(STUB_V3);
  await db.exec(SEED);
  for (let i = 0; i < 2; i++) { await db.exec(readMigration()); await db.exec(readMigrationV2()); await db.exec(readMigrationV3()); }
}, 60_000);
afterAll(async () => { await db.close(); });

const FNS = ['analytics_live', 'analytics_roster', 'analytics_player', 'analytics_fun'];

describe('round-three grants', () => {
  for (const role of ['anon', 'authenticated'] as const) {
    it(`${role} cannot execute any of them or the private functions behind them`, async () => {
      await expect(as(role, "select public.analytics_live('UTC')")).rejects.toThrow(/permission denied/);
      await expect(as(role, "select public.analytics_roster(null, null, 'UTC')")).rejects.toThrow(/permission denied/);
      await expect(as(role, `select public.analytics_player('${A}', null, null, 'UTC')`)).rejects.toThrow(/permission denied/);
      await expect(as(role, "select public.analytics_fun(null, null, 'UTC')")).rejects.toThrow(/permission denied/);
      await expect(as(role, "select analytics.fun(null, null, 'UTC')")).rejects.toThrow(/permission denied/);
      await expect(as(role, 'select * from analytics.timed_games(now() - interval \'1 day\', now())')).rejects.toThrow(/permission denied/);
    });
  }
  it('only service_role (and the owner) hold EXECUTE, and each is SECURITY DEFINER with a pinned search_path', async () => {
    const grants = (await db.query<{ grantee: string }>(`select distinct grantee from information_schema.routine_privileges
      where routine_name = any ($1) and privilege_type = 'EXECUTE'`, [FNS])).rows;
    expect(new Set(grants.map((g) => g.grantee))).toEqual(new Set(['service_role', 'postgres']));
    const procs = (await db.query<{ prosecdef: boolean; proconfig: string[] | null }>('select prosecdef, proconfig from pg_proc where proname = any ($1)', [FNS])).rows;
    expect(procs).toHaveLength(4);
    for (const p of procs) { expect(p.prosecdef).toBe(true); expect(p.proconfig?.some((c) => c.startsWith('search_path='))).toBe(true); }
  });
  it('never reads an email or the auth table', async () => {
    const code = readMigrationV3().replace(/--.*$/gm, '');
    expect(code).not.toMatch(/email/i);
    expect(code).not.toMatch(/auth\.users/i);
  });
});

describe('analytics_live', () => {
  it('names everyone the hub saw in the last 5 minutes, in-game first, never a test account', async () => {
    const l = await one("public.analytics_live('UTC')");
    expect(l.counts).toEqual({ online: 2, inGame: 1, watching: 1 });
    expect(l.players.map((p: Json) => p.name)).toEqual(['LEMON', 'Bee']);
    const lemon = l.players[0];
    expect(lemon).toMatchObject({ id: A, tag: '9459', status: 'in_game', mode: 'ranked', division: 7, level: 5, watching: false });
    expect(lemon.game).toMatchObject({ round: 7, phase: 'shop', place: { rank: 3, left: 5 } });
    expect(l.players[1]).toMatchObject({ name: 'Bee', status: 'online', game: { act: 'career' }, watching: true, division: null });
    expect(l.watchers.map((w: Json) => w.name)).toEqual(['Bee']);
  });
});

describe('analytics_roster', () => {
  it('one row per account with games, play time, places and modes (clocks over 4 hours left out)', async () => {
    const r = await one("public.analytics_roster(current_date - 29, null, 'UTC')");
    const by = Object.fromEntries(r.players.map((p: Json) => [p.name ?? p.id, p]));
    expect(Object.keys(by).sort()).toEqual(['Bee', 'Cee', 'LEMON']); // never the Claudebot, the bot or the nameless guest
    const a = by.LEMON;
    expect(a.games).toBe(5); // 4 Career rows + the 1v1
    expect(a.timed).toBe(2); // 600000 + 1200000; the 999999999 clock is an error; the array entry has none
    expect(Number(a.ms)).toBe(1_800_000);
    expect(a.best).toBe(1);
    expect(Number(a.avgPlace)).toBeCloseTo((2 + 1 + 6 + 4) / 4, 2); // the 1v1 loss is not a lobby place
    expect(a.modes.ranked[0]).toBe(3);
    expect(a.modes.unrated_lobby).toEqual([1, 1, 1200000, 1, 1, 1]);
    expect(a.modes.versus_duel[0]).toBe(1);
    expect(a).toMatchObject({ tag: '9459', division: 7, online: true });
    expect(by.Bee).toMatchObject({ games: 3, timed: 1, division: null, online: true });
    expect(Number(by.Bee.ms)).toBe(1_800_000);
    expect(r.totals.players).toBe(3);
    expect(r.totals.games).toBe(9); // Bee's tutorial counts as a game, never as time
  });
});

describe('analytics_player', () => {
  it('one player: totals, modes, heroes, tribes, fun stats, records and recent games', async () => {
    const p = await one(`public.analytics_player('${A}', current_date - 29, null, 'UTC')`);
    expect(p).toMatchObject({ found: true, name: 'LEMON', tag: '9459', division: 7 });
    expect(p.totals).toMatchObject({ games: 5, timed: 2, best: 1, firsts: 1 });
    expect(p.presence).toMatchObject({ status: 'in_game', game: { round: 7 } });
    expect(p.heroes[0]).toMatchObject({ heroId: 'indy', games: 3 });
    expect(p.tribes.map((t: Json) => t.tribe).sort()).toEqual(['dragon', 'kobold']);
    expect(p.fun.alesCast).toMatchObject({ agg: 'sum', total: 42, best: 30 });
    expect(new Date(p.fun.alesCast.bestAt).getTime()).toBeLessThan(Date.now() - 86_400_000); // the 30 was two days ago
    expect(p.fun.goldSpentTurnMax).toMatchObject({ agg: 'max', best: 55 });
    expect(p.fun.rubyPlays.total).toBe(5); // "lots" is not a number: skipped, never an error
    expect(p.records.biggest).toMatchObject({ cardId: 'm1', attack: 40, health: 50, golden: true });
    expect(p.records.peak).toMatchObject({ cardId: 'm9', attack: 90, health: 80, wave: 11 });
    expect(p.records.longest).toMatchObject({ ms: 1200000 });
    expect(p.records.rounds).toMatchObject({ wave: 15 });
    expect(p.records.mvp).toMatchObject({ name: 'Big Kobold', damage: 340 });
    expect(p.recent).toHaveLength(5);
    // the placement chart + net MMR (2026-12-03): 8-seat games only, oldest first; MMR is the sum of rank_results in the range
    expect(p.games.length).toBeGreaterThan(0);
    expect(p.games.every((g: Json) => g.placement >= 1 && g.placement <= 8)).toBe(true);
    expect(p.games.map((g: Json) => g.at)).toEqual([...p.games.map((g: Json) => g.at)].sort());
    expect(p.games.length).toBeLessThanOrEqual(p.totals.games);
    expect(p.mmr).toEqual({ games: 1, net: 0 });
    expect(p.series.reduce((a: number, s: Json) => a + s.games, 0)).toBe(5);
    expect(new Date(p.firstAt).getTime()).toBeLessThan(Date.now());
    // packs (2026-12-07): ripped in the range, and the Aether paid for packs received in the range; older and other players' packs never count
    expect(p.packs).toEqual({ opened: 3, made: 4, bought: 3, spent: 600 });
  });
  it('a test account or an unknown id is "not found"', async () => {
    expect(await one(`public.analytics_player('${CLAUDE}', null, null, 'UTC')`)).toEqual({ found: false });
    expect(await one(`public.analytics_player(null, null, null, 'UTC')`)).toEqual({ found: false });
  });
});

describe('analytics_fun', () => {
  it('sums each counter lobby-wide, ranks the players and keeps the best game (tutorial and test accounts left out)', async () => {
    const f = await one("public.analytics_fun(current_date - 29, null, 'UTC')");
    const ales = f.stats.alesCast;
    expect(ales).toMatchObject({ agg: 'sum', total: 42 + 35 + 77, players: 3 }); // facts version 1 (1000) is left out
    expect(ales.top.map((t: Json) => [t.name, t.total])).toEqual([['Cee', 77], ['LEMON', 42], ['Bee', 35]]);
    expect(ales.best).toMatchObject({ name: 'Cee', value: 77 });
    const gold = f.stats.goldSpentTurnMax;
    expect(gold.top.map((t: Json) => [t.name, t.best])).toEqual([['LEMON', 55]]);
    expect(gold.best).toMatchObject({ name: 'LEMON', value: 55, tag: '9459' });
    expect(f.stats.consumes).toMatchObject({ total: 11, players: 2 });
    expect(f.stats.consumes.best.name).toBe('Bee');
  });
  it('Career records: the biggest final minion, the peak, the longest game, rounds, MVP and play time', async () => {
    const f = await one("public.analytics_fun(current_date - 29, null, 'UTC')");
    expect(f.records.biggest.map((b: Json) => [b.cardId, b.name])).toEqual([['m4', 'Bee'], ['m1', 'LEMON'], ['m3', 'LEMON']]);
    expect(f.records.biggest[0]).toMatchObject({ attack: 60, health: 60, mode: 'practice' });
    expect(f.records.biggest[2]).toMatchObject({ attack: null, health: 7 }); // "x" Attack is not a number
    expect(f.records.peak).toHaveLength(1);
    expect(f.records.peakGames).toBe(1);
    expect(f.records.longest.map((l: Json) => [l.name, l.ms])).toEqual([['Bee', 1800000], ['LEMON', 1200000], ['LEMON', 600000]]);
    expect(f.records.rounds[0]).toMatchObject({ name: 'LEMON', wave: 15 });
    expect(f.records.mvp[0]).toMatchObject({ card: 'Big Kobold', damage: 340 });
    expect(new Set(f.records.playtime.map((p: Json) => `${p.name}:${Number(p.ms)}`))).toEqual(new Set(['LEMON:1800000', 'Bee:1800000']));
    expect(f.players).toBe(3);
    expect(f.games).toBe(6);
  });
});
