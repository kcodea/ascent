/**
 * THE DUOS LEADERBOARD LISTS REAL PLAYERS, WITH THEIR PORTRAITS (R-DUOS-LEADERBOARD-REAL-01), EXECUTED: PGlite runs the
 * Versus + Ranked Duos migrations, the test-bot registry, the analytics exclusion (`analytics.excluded_users()`), then
 * `2026-12-20-duos-leaderboard-real-players.sql` (twice: idempotent), and pins:
 *
 * - a team where either player has no profile row is gone (it read "Unnamed team");
 * - a team with a Claudebot, a registered Versus test bot or a nameless anonymous guest is gone;
 * - real teams stay, in the same order (division, then points), and the page is filled before the limit;
 * - every player card carries `avatar` (the chosen profile picture) beside the old fields.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../../../..');
const mig = (f: string): string => readFileSync(join(root, 'supabase/migrations', f), 'utf8');
const FILES = [
  '2026-10-13-versus.sql', '2026-10-14-versus-shop-start.sql', '2026-10-14-versus-scout.sql', '2026-10-14-versus-ready-pause.sql',
  '2026-10-15-versus-hero-reroll.sql', '2026-10-16-versus-clock-grace.sql', '2026-10-17-versus-open-rooms.sql',
  '2026-10-24-versus-group.sql', '2026-10-24-versus-group-knockout-stands.sql',
  '2026-10-25-versus-duos.sql', '2026-10-25-versus-duos-edges.sql', '2026-10-25-versus-duos-random-order.sql',
  '2026-10-25-versus-duos-pass-back.sql', '2026-10-25-versus-test-bots.sql', '2026-10-26-versus-lock-order.sql',
  '2026-10-27-versus-egress.sql', '2026-10-28-versus-health.sql',
  '2026-10-15-lobby-live.sql', '2026-10-26-lobby-live-hero-select.sql', '2026-10-28-friends.sql',
  '2026-10-29-ranked-duos.sql', '2026-10-30-ranked-duos-client.sql', '2026-10-31-ranked-duos-live-fixes.sql',
  '2026-11-01-ranked-duos-party.sql',
];
const FIX = mig('2026-12-20-duos-leaderboard-real-players.sql');
const STUB = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create schema analytics;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, is_anonymous boolean not null default false);
  create table public.profiles (user_id uuid primary key, author text, discriminator text, avatar text, favorite_hero text);
  grant select on public.profiles to anon, authenticated;
  create table public.cosmetic_loadouts (user_id uuid, slot text, target_id text not null default '', cosmetic_id text, primary key (user_id, slot, target_id));
  grant select on public.cosmetic_loadouts to anon, authenticated;
`;
const U = (n: number): string => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`;

let db: PGlite;
const q = async <T = any>(sql: string, params: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, params)).rows;
async function board(limit = 10, offset = 0): Promise<any[]> {
  await db.exec(`select set_config('request.jwt.claim.sub', '${U(1)}', false); set role authenticated;`);
  try { return ((await q<{ b: any[] }>('select public.duos_leaderboard($1, $2) as b', [limit, offset]))[0]!.b); } finally { await db.exec('reset role'); }
}
/** An account: `profile` null = no profile row at all; `anon` = an anonymous sign-in. */
async function account(n: number, profile: { author: string | null; avatar?: string } | null, anon = false): Promise<string> {
  const id = U(n);
  await q('insert into auth.users (id, is_anonymous) values ($1, $2)', [id, anon]);
  if (profile) await q('insert into public.profiles (user_id, author, discriminator, avatar, favorite_hero) values ($1, $2, $3, $4, $5)', [id, profile.author, String(1000 + n), profile.avatar ?? null, 'warden']);
  return id;
}
/** A rated team (season 3, revision > 0) at `division` / `points`. */
async function team(a: string, b: string, name: string | null, division: number, points: number): Promise<string> {
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const [{ id }] = await q<{ id: string }>('insert into public.duos_teams (user_lo, user_hi, name) values ($1, $2, $3) returning id', [lo, hi, name]) as [{ id: string }];
  await q('insert into public.duos_team_ranks (team_id, season, division, points, revision) values ($1, 3, $2, $3, 1)', [id, division, points]);
  return id;
}

const T: Record<string, string> = {};
beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(FILES.map(mig).join('\n'));
  await db.exec(mig('2026-11-30-analytics-exclude-test-guests.sql'));
  await db.exec(FIX);
  await db.exec(FIX); // idempotent
  const kevin = await account(1, { author: 'Kevin', avatar: 'minion:emberling' });
  const lemon = await account(2, { author: 'Lemon' });
  const ion = await account(3, { author: 'IonLime', avatar: 'hero:robin' });
  const orange = await account(4, { author: 'Orangez' });
  const bot1 = await account(5, { author: 'Claudebot1' });
  const bot2 = await account(6, { author: 'Claudebot2' });
  const gone = await account(7, null);           // deleted account / never made a profile
  const gone2 = await account(8, null);
  const guest = await account(9, { author: null }, true); // a nameless anonymous guest
  const vbot = await account(10, { author: 'Rookie' }, true); // a registered Versus test bot
  await q('insert into public.versus_test_bots (bot_user, host_user, slot) values ($1, $2, 1)', [vbot, kevin]);
  T.real1 = await team(kevin, lemon, 'Lemon Squad', 9, 40);
  T.real2 = await team(ion, orange, null, 6, 10);
  T.claude = await team(bot1, bot2, null, 12, 0);       // top of the ladder, still hidden
  T.claudeMix = await team(ion, bot1, null, 11, 0);     // one Claudebot is enough
  T.noProfile = await team(gone, gone2, null, 10, 0);
  T.halfProfile = await team(orange, gone, null, 10, 5);
  T.guest = await team(lemon, guest, null, 8, 0);
  T.vbot = await team(kevin, vbot, null, 7, 0);
}, 120_000);
afterAll(async () => { await db?.close(); });

describe('duos_leaderboard: real players only, with portraits (R-DUOS-LEADERBOARD-REAL-01)', () => {
  it('drops no-profile, Claudebot, test-bot and nameless-guest teams; keeps real teams in order', async () => {
    expect((await board()).map((r) => r.teamId)).toEqual([T.real1, T.real2]);
  });
  it('fills the page from real teams (the filter runs before the limit) and pages the same way', async () => {
    expect((await board(1, 0)).map((r) => r.teamId)).toEqual([T.real1]);
    expect((await board(1, 1)).map((r) => r.teamId)).toEqual([T.real2]);
  });
  it('returns the same shape plus each player\'s chosen portrait (`avatar`, null when none)', async () => {
    const [top, next] = await board();
    expect(top).toMatchObject({ name: 'Lemon Squad', division: 9, points: 40, demotionReady: false, games: 0 });
    const byName = Object.fromEntries([...top.players, ...next.players].map((p: any) => [p.name, p]));
    expect(byName.Kevin).toEqual({ userId: U(1), name: 'Kevin', discriminator: '1001', hero: 'warden', avatar: 'minion:emberling' });
    expect(byName.IonLime.avatar).toBe('hero:robin');
    expect(byName.Lemon).toHaveProperty('avatar', null);
  });
  it('stays closed to the bare anon key', async () => {
    const [r] = await q<{ ok: boolean }>(`select has_function_privilege('anon', 'public.duos_leaderboard(int, int)', 'execute') as ok`);
    expect(r!.ok).toBe(false);
  });
});
