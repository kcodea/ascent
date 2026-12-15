import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RANK_SEASON } from '@game/sim';

/**
 * VIEWING ANOTHER PLAYER'S CAREER from the leaderboard (owner ask 2026-08-04).
 *
 * The whole feature turns on ONE thing: fetching a career by a `user_id` that is not yours. Two rules make
 * that safe to get wrong, and both are pinned here:
 *
 *  1. **Look up by `user_id`, never by `author`.** The display name is mutable and not unique — the exact
 *     mistake the C1 accounts work existed to fix, where renaming yourself to someone else's name inherited
 *     their leaderboard slot. So `fetchTopPlayers` must carry `user_id` through, and the Career must key on it.
 *  2. **Your OWN fetch still requires a session.** A foreign fetch only needs the id it was handed, but an
 *     un-identified client asking for "my career" must get null (couldn't ask), not [] (no runs) — the caller
 *     distinguishes those, and conflating them once clobbered a profile's games-played with a zero.
 */

interface Query { table: string; select?: string; eqs: [string, unknown][] }

const queries: Query[] = [];
let rows: unknown[] = [];
let userId: string | null = 'me-1';
/** What `rank_season_games` answers: rows, 'missing' (a backend without the function), or undefined (no rpc at all). */
let seasonGames: { user_id: string; games: number }[] | 'missing' | undefined;
const rpcCalls: { fn: string; args: unknown }[] = [];

vi.stubEnv('VITE_SUPABASE_URL', 'http://test.local');
vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-key');

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    rpc: (fn: string, args: unknown) => {
      rpcCalls.push({ fn, args });
      if (seasonGames === undefined) throw new Error('no rpc');
      return Promise.resolve(seasonGames === 'missing' ? { data: null, error: { message: 'function not found' } } : { data: seasonGames, error: null });
    },
    from: (table: string) => {
      const q: Query = { table, eqs: [] };
      queries.push(q);
      const chain = {
        select: (sel: string) => { q.select = sel; return chain; },
        eq: (col: string, val: unknown) => { q.eqs.push([col, val]); return chain; },
        gt: () => chain, // fetchTopPlayers filters `games_played > 0` (leaderboard omits 0-game rows)
        order: () => chain,
        limit: () => Promise.resolve({ data: rows, error: null }),
        then: (res: (v: unknown) => unknown) => res({ data: rows, error: null }),
      };
      return chain;
    },
  }),
}));

vi.mock('./identity', () => ({
  currentUserId: () => userId,
  currentIdentity: () => (userId ? { userId, displayName: '', anonymous: true } : null),
  setIdentity: () => {},
}));

const load = async () => await import('./remoteBoards');

beforeEach(() => { queries.length = 0; rows = []; userId = 'me-1'; seasonGames = undefined; rpcCalls.length = 0; vi.resetModules(); });

describe('the leaderboard carries the id a career is fetched by', () => {
  it('selects user_id, and surfaces it on the row', async () => {
    rows = [{ user_id: 'them-9', author: 'LazerLemon', rating: 455, games_played: 3, favorite_hero: 'gildmaster' }];
    const players = await (await load()).fetchTopPlayers(10);
    const profileQuery = queries.find((q) => q.table === 'profiles');
    expect(profileQuery?.select, 'without user_id in the SELECT the row cannot open a career').toContain('user_id');
    expect(players[0]).toMatchObject({ userId: 'them-9', author: 'LazerLemon', rating: 455, gamesPlayed: 3 });
    // R-RANK-SEASON-01: the board lists only profiles stamped with the LIVE season, so a player who has not played
    // since a reset is not shown at Bronze I, 0 MMR.
    expect(profileQuery?.eqs).toContainEqual(['rank_season', RANK_SEASON]);
    expect((await load()).topPlayersReadAnswered(), 'the read answered: an empty board would be a real empty season').toBe(true);
  });
});

describe('the leaderboard shows THIS SEASON\'s Ranked games, not the lifetime count (R-RANK-SEASON-02)', () => {
  const board = [
    { user_id: 'vet-1', author: 'Veteran', rating: 100, games_played: 412, favorite_hero: 'gildmaster' },
    { user_id: 'new-2', author: 'Newcomer', rating: 50, games_played: 2, favorite_hero: 'gildmaster' },
  ];
  it('each row carries the season count the server answers for it', async () => {
    rows = board;
    seasonGames = [{ user_id: 'vet-1', games: 3 }, { user_id: 'new-2', games: 2 }];
    const players = await (await load()).fetchTopPlayers(10);
    expect(rpcCalls).toEqual([{ fn: 'rank_season_games', args: { p_users: ['vet-1', 'new-2'] } }]);
    expect(players.map((p) => [p.userId, p.gamesPlayed])).toEqual([['vet-1', 3], ['new-2', 2]]);
  });
  it('a listed player the server does not name has none counted, never the lifetime number', async () => {
    rows = board;
    seasonGames = [{ user_id: 'new-2', games: 2 }];
    const players = await (await load()).fetchTopPlayers(10);
    expect(players.map((p) => p.gamesPlayed)).toEqual([0, 2]);
  });
  it('a backend without the function (or one that errors) keeps the number it had', async () => {
    rows = board;
    for (const answer of ['missing', undefined] as const) {
      seasonGames = answer;
      const players = await (await load()).fetchTopPlayers(10);
      expect(players.map((p) => p.gamesPlayed), String(answer)).toEqual([412, 2]);
    }
  });
});

describe('fetching a career', () => {
  it('reads MY rows when no target is given', async () => {
    await (await load()).fetchRunHistory(50);
    const q = queries.find((x) => x.table === 'run_history');
    expect(q?.eqs).toContainEqual(['user_id', 'me-1']);
  });

  it('reads THEIR rows when a target is given — by user_id, never by name', async () => {
    await (await load()).fetchRunHistory(50, 'them-9');
    const q = queries.find((x) => x.table === 'run_history');
    expect(q?.eqs).toContainEqual(['user_id', 'them-9']);
    expect(q?.eqs.some(([col]) => col === 'author'), 'author is a mutable display name — never a lookup key')
      .toBe(false);
  });

  it('a foreign career is still fetchable with no session of my own', async () => {
    // Opening a leaderboard career must not depend on being signed in — only on the id we were handed.
    userId = null;
    await (await load()).fetchRunHistory(50, 'them-9');
    expect(queries.find((x) => x.table === 'run_history')?.eqs).toContainEqual(['user_id', 'them-9']);
  });

  it('MY career with no session returns null (could not ask), not [] (no runs)', async () => {
    userId = null;
    await expect((await load()).fetchRunHistory(50)).resolves.toBeNull();
    expect(queries.some((x) => x.table === 'run_history'), 'it should not even ask').toBe(false);
  });
});
