import { lazy, Suspense, useLayoutEffect, useState } from 'react';
import type { RunCosmeticSnapshot } from '@game/progression';
import { useGame } from './store';
import { loadSocial, peekSocial, putSocial, useSocial } from './socialCache';
import { fetchTopPlayers, remoteEnabled, topPlayersReadAnswered, type PlayerRow } from './remoteBoards';
import { compareRankDesc, rankPositionOf, type RankPosition } from './rank/types';
import { useCurrentRank } from './rank/rankSource';
import { fetchPortraitLoadouts } from './progression/progressionRemote';
import { useLiveLoadout } from './skins/skins';
import { versusEnabled } from './versus/versusFlag';
import { useShowOpponentCosmetics } from './cosmetics/opponentCosmetics';
import { takeLeaderboardBoard, type LeaderboardBoard } from './aetherCup/cupNav';
const PhLeaderboard = lazy(() => import('./partyHome/pages/leaderboard/PhLeaderboard').then((m) => ({ default: m.PhLeaderboard })));

/**
 * Rankings: the player LEADERBOARD's reads and state (the top players by rating, Ranked Duos teams, the Aether Cup),
 * drawn by `partyHome/pages/leaderboard/PhLeaderboard.tsx`. Read from the shared `profiles` table (`fetchTopPlayers`);
 * best-effort, empty until the backend is configured. Distinct from the Hall of Champions (victory runs).
 */
export const RANKED_ROWS = 10;

/** A row's medal rank, when the profile row carries one (post-migration) — else null (legacy MMR). */
const rankOfRow = (r: PlayerRow): RankPosition | null => rankPositionOf(r.rank);

/** MEDAL RANK ordering (blueprint §8): division first, then points — ranked rows ahead of legacy-only rows,
 *  which keep their server order (rating desc). A list with no ranks at all is returned untouched. */
export function sortRankAware(rows: PlayerRow[]): PlayerRow[] {
  if (!rows.some((r) => rankOfRow(r))) return rows;
  return rows
    .map((r, i) => ({ r, i, rank: rankOfRow(r) }))
    .sort((a, b) => {
      if (a.rank && b.rank) return compareRankDesc(a.rank, b.rank) || a.i - b.i;
      if (a.rank) return -1;
      if (b.rank) return 1;
      return a.i - b.i;
    })
    .map((x) => x.r);
}

/** A ladder row plus the player's equipped hero skins + portrait frame (`cosmetic_loadouts`), read after the rows land. */
export type RankedRow = PlayerRow & { skins?: RunCosmeticSnapshot };

/** The Leaderboard's cache key + loader (shared with the title's idle prefetch). The rows are published as soon as
 *  they land (keeping the skins the cached rows already had, so a refresh never flashes default art), then the
 *  equipped hero skins and portrait frames for those ten players follow in ONE read. */
export const RANKINGS_KEY = 'rankings';
export const loadRankings = async (): Promise<RankedRow[]> => {
  const rows: RankedRow[] = sortRankAware(await fetchTopPlayers(RANKED_ROWS));
  if (rows.length === 0) return rows;
  const prev = new Map((peekSocial<RankedRow[]>(RANKINGS_KEY)?.data ?? []).map((r) => [r.userId, r.skins] as const));
  putSocial(RANKINGS_KEY, rows.map((r) => (prev.get(r.userId) ? { ...r, skins: prev.get(r.userId) } : r)));
  const skins = await fetchPortraitLoadouts(rows.map((r) => r.userId));
  return rows.map((r) => {
    const s = skins.get(r.userId);
    return s ? { ...r, skins: s } : r;
  });
};

export function Rankings() {
  const show = useGame((s) => s.showRankings);
  const myId = useGame((s) => s.account.userId);
  const myName = useGame((s) => s.playerName);
  const myDisc = useGame((s) => s.account.discriminator);
  const myRank = useCurrentRank();
  const myAvatar = useGame((s) => s.playerAvatar);
  const showOppCosmetics = useShowOpponentCosmetics(); // other players' titles ride the same switch
  const openCareer = useGame((s) => s.openCareer);
  // Cached across opens (socialCache.ts): a revisit paints the last ladder at once and refreshes behind it.
  const rows = useSocial<RankedRow[]>(show ? RANKINGS_KEY : null, loadRankings) ?? null;
  // YOUR row wears your live loadout (always current, never filtered); everyone else's through "Show opponent skins".
  const myLoadout = useLiveLoadout();
  // RANKED DUOS (owner 2026-10-26, Q5): Solo players | Duos teams (the Career's tab style).
  // AETHER CUP (owner 2026-12-02): a third board, the weekly Cup, beside Ranked's Solo and Duos (the app shell only).
  const [board, setBoard] = useState<LeaderboardBoard>('solo');
  // Every open starts on Solo, the leftmost tab (R-PH-TAB-DEFAULT-01), unless a door asked for a board (the Ranked tab's
  // Aether Cup panel opens the Cup); the host stays mounted, so reset on close.
  useLayoutEffect(() => { if (!show) setBoard('solo'); else { const asked = takeLeaderboardBoard(); if (asked) setBoard(asked); } }, [show]);

  if (!show) return null;

  return (
    <Suspense fallback={null}>
        <PhLeaderboard
          rows={rows} rowsShown={RANKED_ROWS} readAnswered={topPlayersReadAnswered()} remote={remoteEnabled()} versusOn={versusEnabled()} board={board} onBoard={setBoard}
          myId={myId ?? null} myName={myName} myDisc={myDisc} myRank={myRank ?? null} myAvatar={myAvatar} myLoadout={myLoadout} showOpp={showOppCosmetics}
          onRetry={() => { void loadSocial(RANKINGS_KEY, loadRankings, { force: true }); }}
          onOpen={(r) => openCareer({ from: 'rankings', userId: r.userId, author: r.author, rating: r.rating, gamesPlayed: r.gamesPlayed, favoriteHero: r.favoriteHero, ...(r.rank ? { rank: r.rank } : {}), ...(r.avatar ? { avatar: r.avatar } : {}) })}
        />
      </Suspense>
  );
}
