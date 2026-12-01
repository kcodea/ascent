import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_AETHER_ECONOMY, aetherForSettlement } from './aether';
import { parseProgressionResult, spectateRunId, type ProgressionResult, type SpectateKind } from './rules';
import { settlementParity } from './server';

/**
 * SPECTATOR AETHER, EXECUTED (owner 2026-12-01: "lets make spectating a game award the spectator with 100 aether. 100
 * aether bonus if the player comes in first"; asked what a watched Versus match pays: "Ranked only";
 * R-PROG-SPECTATE-AETHER-01). PGlite runs the progression chain in production order through the newest
 * settle_progression (2026-12-03-mmr-ladder-achievements.sql) and the x5 retune, then
 * 2026-12-10-spectate-aether.sql (twice: idempotent), and settles real watch records: a watched ranked game pays 100,
 * 200 when the player finished 1st, once; a watched Versus match pays none; the amounts follow the economy row.
 */
const root = join(__dirname, '../../..');
const read = (f: string): string => readFileSync(join(root, 'supabase/migrations', f), 'utf8');
const FILES = [
  '2026-09-27-account-progression.sql', '2026-09-28-progression-crates.sql', '2026-09-28-progression-skins.sql', '2026-09-28-achievements.sql',
  '2026-09-29-crate-fixed-rarity-odds.sql', '2026-09-29-crate-uniform-within-rarity.sql', '2026-09-29-gauntlet-progress.sql', '2026-10-02-ancient-rarity.sql',
  '2026-10-03-placement-xp.sql', '2026-10-13-versus.sql', '2026-10-14-versus-shop-start.sql', '2026-10-14-versus-scout.sql', '2026-10-14-versus-ready-pause.sql',
  '2026-10-14-versus-progression.sql', '2026-10-15-versus-hero-reroll.sql', '2026-10-16-versus-clock-grace.sql', '2026-10-17-versus-open-rooms.sql',
];
const STARTER_CHECK = ((t: string): string => t.slice(0, t.indexOf('-- ── 2. equip_cosmetic')))(read('2026-10-13-emotes.sql'));
const LATER = ['2026-10-18-aether.sql', '2026-10-19-aether-launch-grant.sql', '2026-10-20-milestone-chests-epic.sql', '2026-10-20-announcers-not-focusable.sql',
  '2026-10-15-lobby-live.sql', '2026-10-15-lobby-live-watcher-identity.sql', '2026-10-24-versus-group.sql', '2026-10-24-versus-spectator-xp.sql',
  '2026-10-25-versus-duos.sql', '2026-10-25-versus-duos-xp.sql', '2026-11-03-secret-plushie-plate.sql', '2026-12-01-packs.sql',
  '2026-12-02-aether-play-5x.sql', '2026-12-03-mmr-ladder-achievements.sql'];
const MINE = read('2026-12-10-spectate-aether.sql');

const STUB = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, is_anonymous boolean not null default false);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table public.profiles (user_id uuid primary key references auth.users(id), rating int not null default 0,
    rank_highest_division int not null default 0, updated_at timestamptz not null default now());
  alter table public.profiles enable row level security;
  create table public.rank_results (user_id uuid, run_id text, placement int, seed bigint, created_at timestamptz default now(),
    promoted boolean not null default false, division_before int not null default 0, was_demotion_game boolean not null default false,
    demoted boolean not null default false, lobby_strength int, primary key (user_id, run_id));
  create table public.run_history (user_id uuid, mode text, entry jsonb, wins int, created_at timestamptz default now());
  create table public.practice_games (id bigserial primary key, user_id uuid, hero_id text, placement int, config jsonb, record jsonb, created_at timestamptz default now());
  grant usage on schema public to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;
const API_GRANTS = `grant select, insert, update, delete on all tables in schema public to anon, authenticated;`;

let db: PGlite;
let seq = 0;
const uuid = (): string => `33333333-0000-4000-8000-${String(++seq).padStart(12, '0')}`;

async function newUser(): Promise<string> {
  const u = uuid();
  await db.query('insert into auth.users (id) values ($1)', [u]);
  await db.query('insert into public.profiles (user_id, rating) values ($1, 1234)', [u]);
  return u;
}
async function balance(user: string): Promise<number> {
  return Number((await db.query<{ b: number | null }>('select (select balance from public.aether_wallets where user_id = $1) as b', [user])).rows[0]!.b ?? 0);
}
async function settle(user: string, runId: string): Promise<{ status: string; result: ProgressionResult }> {
  const r = await db.query<{ j: { status: string; result: unknown } }>(`select public.settle_progression($1, 'spectate', $2, null, false, 1, null) as j`, [user, runId]);
  return { status: r.rows[0]!.j.status, result: parseProgressionResult(r.rows[0]!.j.result)! };
}
async function settleFails(user: string, runId: string): Promise<string> {
  try { await db.query(`select public.settle_progression($1, 'spectate', $2, null, false, 1, null)`, [user, runId]); } catch (e) { return (e as Error).message; }
  return 'no error';
}
async function beat(user: string, kind: SpectateKind, target: string): Promise<void> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [user]);
  try { await db.query('select public.spectate_beat($1, $2)', [kind, target]); } finally { await db.query(`select set_config('request.jwt.claim.sub', '', false)`); }
}
/** Watch for `seconds`: beats 30 s apart (the presence row is wound back between them; real time does not pass). */
async function watch(user: string, kind: SpectateKind, target: string, seconds: number): Promise<void> {
  await beat(user, kind, target);
  for (let s = 0; s < seconds; s += 30) {
    await db.query(`update public.spectate_presence set at = at - interval '30 seconds' where user_id = $1`, [user]);
    await beat(user, kind, target);
  }
}
/** A live ranked game by a fresh player, 20 minutes in, with `fans` in its stands. */
async function liveGame(fans: string[]): Promise<{ game: string; player: string }> {
  const game = `run-${++seq}`;
  const player = await newUser();
  await db.query(`insert into public.lobby_live_games (game_id, user_id, display_name, hero_id, started_at, phase) values ($1, $2, 'Pro', 'warden', now() - interval '20 minutes', 'combat')`, [game, player]);
  for (const f of fans) await db.query('insert into public.lobby_live_watchers (game_id, user_id) values ($1, $2)', [game, f]);
  return { game, player };
}
/** The game ends with the player in `placement`: every fan beats once more (sees the end), then the rank row lands. */
async function finish(g: { game: string; player: string }, placement: number, fans: string[]): Promise<void> {
  await db.query(`update public.lobby_live_games set phase = 'end', placement = $2, last_seen_at = now() where game_id = $1`, [g.game, placement]);
  for (const f of fans) await beat(f, 'lobby', g.game);
  await db.query('insert into public.rank_results (user_id, run_id, placement, seed) values ($1, $2, $3, 1)', [g.player, g.game, placement]);
}
/** A fan watches a ranked game to its end; the player finishes in `placement`. Returns the fan and the run id. */
async function watchedGame(placement: number, seconds = 6 * 60): Promise<{ fan: string; runId: string }> {
  const fan = await newUser();
  const g = await liveGame([fan]);
  await watch(fan, 'lobby', g.game, seconds);
  await finish(g, placement, [fan]);
  return { fan, runId: spectateRunId('lobby', g.game) };
}
const setEconomy = (eco: unknown): Promise<unknown> => db.query('update public.aether_config set economy = $1::jsonb where id = 1', [JSON.stringify(eco)]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  for (const f of FILES) { await db.exec(read(f)); await db.exec(API_GRANTS); }
  await db.exec(STARTER_CHECK);
  for (const f of LATER) { await db.exec(read(f)); await db.exec(API_GRANTS); }
  await db.exec(MINE);
  await db.exec(MINE); // idempotent
  await db.exec(API_GRANTS);
  await db.exec("update public.progression_config set epoch = now() - interval '2 days', aether_enabled = true where id = 1;");
}, 240_000);
afterAll(async () => { await db?.close(); });

describe('Spectator Aether: a watched ranked game pays 100, +100 for a 1st (R-PROG-SPECTATE-AETHER-01)', () => {
  it('the economy row is DEFAULT_AETHER_ECONOMY: version 3 with the two watching amounts, the play payouts untouched', async () => {
    const row = (await db.query<{ economy: unknown }>('select economy from public.aether_config where id = 1')).rows[0]!;
    expect(row.economy).toEqual(JSON.parse(JSON.stringify(DEFAULT_AETHER_ECONOMY)));
    expect([DEFAULT_AETHER_ECONOMY.spectateWatch, DEFAULT_AETHER_ECONOMY.spectateFirst, DEFAULT_AETHER_ECONOMY.version]).toEqual([100, 100, 3]);
  });

  it('the watched player finished 2nd: 100 Aether on top of the 50 XP, once per game', async () => {
    const { fan, runId } = await watchedGame(2);
    const before = await balance(fan);
    const s = await settle(fan, runId);
    expect(s.status).toBe('ok');
    expect(s.result.xp.total).toBe(50);
    expect(s.result.aether).toEqual({ base: 100, placement: 0, total: 100 });
    expect(s.result.aether).toEqual(aetherForSettlement({ mode: 'spectate', placement: null, watched: { kind: 'lobby', placement: 2 } }));
    expect(s.result.aetherBalance).toBe(before + 100);
    expect([s.result.placement, s.result.achievements, s.result.mode]).toEqual([null, [], 'spectate']);
    expect(settlementParity(s.result)).toBe(true);
    const ledger = (await db.query<{ delta: number; reason: string; source_id: string }>(`select delta, reason, source_id from public.aether_ledger where user_id = $1 and reason = 'spectate'`, [fan])).rows;
    expect(ledger).toEqual([{ delta: 100, reason: 'spectate', source_id: runId }]);
    // A second settlement of the same game pays nothing more.
    expect((await settle(fan, runId)).status).toBe('deduped');
    expect(await balance(fan)).toBe(before + 100);
  });

  it('the watched player finished 1st: 100 + 100', async () => {
    const { fan, runId } = await watchedGame(1);
    const before = await balance(fan);
    const s = await settle(fan, runId);
    expect(s.result.aether).toEqual({ base: 100, placement: 100, total: 200 });
    expect(s.result.aether).toEqual(aetherForSettlement({ mode: 'spectate', placement: null, watched: { kind: 'lobby', placement: 1 } }));
    expect(s.result.aetherBalance).toBe(before + 200);
    expect(await balance(fan)).toBe(before + 200);
    expect(settlementParity(s.result)).toBe(true);
  });

  it('every other place pays the flat 100', async () => {
    for (const placement of [4, 8]) {
      const { fan, runId } = await watchedGame(placement);
      expect((await settle(fan, runId)).result.aether, `place ${placement}`).toEqual({ base: 100, placement: 0, total: 100 });
    }
  });

  it('two spectators of the same game are each paid', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const g = await liveGame([a, b]);
    await watch(a, 'lobby', g.game, 6 * 60);
    await watch(b, 'lobby', g.game, 6 * 60);
    await finish(g, 1, [a, b]);
    for (const fan of [a, b]) expect((await settle(fan, spectateRunId('lobby', g.game))).result.aether?.total).toBe(200);
  });

  it('no Aether without the watch XP: too little watched, or the player themself', async () => {
    const { fan, runId } = await watchedGame(1, 60);
    const before = await balance(fan);
    expect(await settleFails(fan, runId)).toMatch(/not_enough/);
    expect(await balance(fan)).toBe(before);
    // The player never has a watch record of their own game (the beat refuses it), so there is nothing to settle.
    const mine = await watchedGame(1);
    const player = (await db.query<{ user_id: string }>('select user_id from public.rank_results where run_id = $1', [mine.runId.slice('watch:lobby:'.length)])).rows[0]!.user_id;
    const playerBefore = await balance(player);
    expect(await settleFails(player, mine.runId)).toMatch(/source_not_found/);
    expect(await balance(player)).toBe(playerBefore);
  });

  it('watching a Versus match to its end still pays 50 XP and no Aether, whoever won (Ranked only)', async () => {
    const [p1, p2, fan] = [await newUser(), await newUser(), await newUser()];
    const room = uuid();
    await db.query(`insert into public.versus_rooms (id, name, host_user_id, status, set_id, content_revision, protocol) values ($1, 'Room', $2, 'in_game', 'set3', 'x', 1)`, [room, p1]);
    for (const [u, role] of [[p1, 'p1'], [p2, 'p2'], [fan, 'spectator']] as const) {
      await db.query(`insert into public.versus_members (room_id, user_id, role, display_name) values ($1, $2, $3, 'N')`, [room, u, role]);
    }
    const m = uuid();
    await db.query(
      `insert into public.versus_matches (id, room_id, seed, set_id, content_revision, protocol, phase, round, p1_user, p2_user, p1_name, p2_name, p1_hero, p2_hero, created_at)
       values ($1, $2, 1, 'set3', 'x', 1, 'combat', 7, $3, $4, 'A', 'B', 'warden', 'indy', now() - interval '10 minutes')`, [m, room, p1, p2]);
    for (let r = 1; r <= 7; r++) {
      await db.query(`insert into public.versus_rounds (match_id, round, chair, outcome, heart_lost_by, p1_result, p2_result, digest, p1_hearts, p2_hearts)
        values ($1, $2, 'p1', 'p1', 'p2', '{}', '{}', 'd', 7, 7)`, [m, r]);
    }
    await watch(fan, 'versus', m, 6 * 60);
    await db.query(`update public.versus_matches set phase = 'complete', winner_seat = 'p1', end_reason = 'hearts', completed_at = now() where id = $1`, [m]);
    await beat(fan, 'versus', m);
    const before = await balance(fan);
    const s = await settle(fan, spectateRunId('versus', m));
    expect(s.result.xp.total).toBe(50);
    expect(s.result.aether).toEqual({ base: 0, placement: 0, total: 0 });
    expect(s.result.aether).toEqual(aetherForSettlement({ mode: 'spectate', placement: null, watched: { kind: 'versus', placement: 1 } }));
    expect(await balance(fan)).toBe(before);
    expect(settlementParity(s.result)).toBe(true);
    expect((await db.query(`select 1 from public.aether_ledger where user_id = $1 and reason = 'spectate'`, [fan])).rows).toHaveLength(0);
  });

  it('the amounts are the economy row: a retune pays the new numbers, an unreadable one pays no Aether and keeps the XP', async () => {
    try {
      await setEconomy({ ...DEFAULT_AETHER_ECONOMY, spectateWatch: 40, spectateFirst: 15 });
      const tuned = await watchedGame(1);
      expect((await settle(tuned.fan, tuned.runId)).result.aether).toEqual({ base: 40, placement: 15, total: 55 });

      const { spectateWatch: _w, ...noWatch } = DEFAULT_AETHER_ECONOMY;
      await setEconomy(noWatch);
      const broken = await watchedGame(1);
      const before = await balance(broken.fan);
      const s = await settle(broken.fan, broken.runId);
      expect(s.result.xp.total).toBe(50);
      expect(s.result.aether).toBeNull();
      expect(await balance(broken.fan)).toBe(before);
    } finally {
      await setEconomy(DEFAULT_AETHER_ECONOMY);
    }
  });

  it('with the Aether switch off a watched game pays XP only', async () => {
    await db.exec('update public.progression_config set aether_enabled = false where id = 1;');
    try {
      const { fan, runId } = await watchedGame(1);
      const before = await balance(fan);
      const s = await settle(fan, runId);
      expect(s.result.xp.total).toBe(50);
      expect(s.result.aether).toBeNull();
      expect(await balance(fan)).toBe(before);
    } finally {
      await db.exec('update public.progression_config set aether_enabled = true where id = 1;');
    }
  });
});
