import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARD_INDEX } from '@game/content';
import { sfx } from './sfx';
import { MenuSidebar, SidebarHost } from './MenuSidebar';
import { refuseInGame } from './gameMenuParts';
import { useGame } from './store';
import { loadSocial, useSocial } from './socialCache';
import { type GameListItem } from './GameSplit';
import { rankLabel } from './rank/types';
import { fetchPracticeGames, fetchPracticeReplay, fetchRecentGames, fetchPlayerById, fetchReplayPayload, remoteEnabled, type PracticeGameConfig, type PracticeGameRow, type RecentGameRow } from './remoteBoards';
import { startReplay } from './replay/replayPlayer';
import { bandOf, type GameBand } from './GameCard';
import { playedAtText } from './leaderboardData';
import { opponentSkins } from './skins/skins';
import { heroFilterCounts } from './heroFilter';
import { duosBand, duosGameView, duosHeroIds, duosModeLabel, duosRowText, fetchMyDuosGames, fetchRecentDuosGames, duosSummaryOf, teamPlaceText, type DuosFeed, type DuosGameRow } from './duosHistory/duosHistoryData';
import { type GamesSummary } from './gamesSummary';
import { useShowOpponentCosmetics } from './cosmetics/opponentCosmetics';

const RecentGamesPh = lazy(() => import('./partyHome/pages/RecentGamesPh').then((m) => ({ default: m.RecentGamesPh })));

/**
 * Recent Games (owner ask 2026-08-11; polished 2026-09-20) — the last 100 finished games across ALL players (20, then 50, on 2026-10-16),
 * each as a chunky banner in the Career page's match-banner language: the circular hero frame + hero name +
 * player handle, the final board as 7 real card tiles, the run's runes as emblems + names, and the outcome
 * block — VICTORY / placement, date + time, the W–L record, the run length, a "Partial recording" caption
 * when the replay doesn't start at round 1 — with ONE button, WATCH REPLAY. A full-page overlay (sibling of
 * the Leaderboard / Hall of Champions), read from the public `run_telemetry` table (`fetchRecentGames`): the
 * list pulls light JSON-path facts only; the Watch click fetches THAT row's full payload
 * (`fetchReplayPayload`) and hands it to the viewer — `startReplay` closes this overlay, and exiting the
 * replay restores it. Clicking the banner itself opens that player's Career.
 *
 * TWO TABS (owner ask 2026-09-24: "can we add a practice tab to recent games, which shows the latest practice
 * mode games played?"), in the Career page's tab style: RANKED (the feed above, unchanged) and PRACTICE, the
 * last 20 finished practice games, read from their own `practice_games` table (`fetchPracticeGames`) so a
 * practice row can never reach the ladder's tables. A practice row is the same banner with the practice options
 * as facts (opponents with the bot level, health) and a Watch only when the row carries a replay (owner
 * 2026-09-27: practice games record replays from then on; older rows show no button); its banner opens the player's
 * Career on its default view (practice runs are not in the Career's match history, so there is no run to focus).
 * Each tab fetches when it is first shown and keeps its rows while the page stays open.
 *
 * DUOS (owner 2026-10-29: "we're going to want to start capturing duo's match history as well", R-DUOS-HISTORY-01): a
 * third tab, YOUR finished Duos games (Ranked Duos and Versus Duos), read from `duos_match_history` (one row per game,
 * written by the game's server when it ended; a player reads only the games they were in, so this tab is personal, not
 * the whole feed). Each row is the same list row (your team's placement, your hero, the team name, the rank it was played
 * at and the points it moved) and the same detail card, with your board AND your teammate's and the lobby grouped by team
 * (`duosHistory/DuosGameCard.tsx`). No replay, no summary (a team placement is not a lobby placement).
 *
 * DUOS FOR EVERYONE (owner 2026-12-03: "ranked duos should definitely be captured and shown as ranked solos are";
 * R-DUOS-RECENT-FEED-01): the tab now opens on EVERYONE's latest Ranked Duos games (`duos_recent_feed`, a public read of
 * Ranked Duos only; Versus Duos stays private), each featuring the team that played it. MINE brings back your own Duos
 * games, Versus Duos included. The hero chips filter by the featured team's heroes. When the public read is not on the
 * backend yet (or fails), the tab quietly shows your own games, as before.
 */
/** How many games the feed lists (owner 2026-10-16: "allow up to 50 games", then "can recent games show last 100 games", then 200 on 2026-11-22). A plain
 *  PostgREST `.limit`, well under the 1000-row cap (R-NET-01); no RPC caps it. */
const FEED_ROWS = 200;

export type RecentGamesTab = 'ranked' | 'practice' | 'duos';

/** "Bots Lv 5" / "Players": the practice row's Opponents fact. */
export function practiceOpponentsText(cfg: PracticeGameConfig): string {
  return cfg.opponents === 'bots' ? `Bots Lv ${cfg.botDifficulty}` : 'Players';
}

/** The two feeds' cache keys + loaders (shared with the title's idle prefetch). */
export const RECENT_RANKED_KEY = 'recent:ranked';
export const RECENT_PRACTICE_KEY = 'recent:practice';
export const loadRecentRanked = (): Promise<RecentGameRow[]> => fetchRecentGames(FEED_ROWS);
export const loadRecentPractice = (): Promise<PracticeGameRow[]> => fetchPracticeGames(FEED_ROWS);

/** The Duos tab's Everyone view: the public Ranked Duos feed, or quietly the viewer's own games when it cannot be read
 *  (the read is not on this backend yet, or it failed): today's behaviour, never an error. */
export async function loadDuosEveryone(myId: string | null | undefined): Promise<DuosFeed> {
  const rows = await fetchRecentDuosGames();
  if (rows !== null) return { rows, everyone: true };
  return { rows: (await fetchMyDuosGames(myId)) ?? [], everyone: false };
}

/** A feed row (ranked or practice). */
export type FeedRow = RecentGameRow | PracticeGameRow;

/** The SUMMARY over the games shown (Valorant / League put this over their history): count, average placement, top-4
 *  rate, wins, the most-played hero and the most common tribe on the final boards, plus a placement sparkline. */
export function summaryOf(rows: readonly FeedRow[]): {
  games: number; avgPlace: number | null; top4: number | null; wins: number;
  hero: { id: string; n: number } | null; tribe: { id: string; n: number } | null; places: number[];
} {
  const placed = rows.filter((r) => r.placement !== null && r.placement > 0).map((r) => r.placement!);
  const heroN = new Map<string, number>();
  const tribeN = new Map<string, number>();
  for (const r of rows) {
    if (r.heroId) heroN.set(r.heroId, (heroN.get(r.heroId) ?? 0) + 1);
    for (const m of r.board?.minions ?? []) {
      const t = CARD_INDEX[m.cardId]?.tribe;
      if (t && t !== 'neutral') tribeN.set(t, (tribeN.get(t) ?? 0) + 1);
    }
  }
  const top = (m: Map<string, number>): { id: string; n: number } | null => {
    let best: { id: string; n: number } | null = null;
    for (const [id, n] of m) if (!best || n > best.n) best = { id, n };
    return best;
  };
  return {
    games: rows.length,
    avgPlace: placed.length ? placed.reduce((a, b) => a + b, 0) / placed.length : null,
    top4: placed.length ? placed.filter((p) => p <= 4).length / placed.length : null,
    wins: placed.filter((p) => p === 1).length,
    hero: top(heroN),
    tribe: top(tribeN),
    // Oldest first, so the line reads left to right in time (the feed is newest first).
    places: [...rows].reverse().map((r) => r.placement).filter((p): p is number => p !== null && p > 0),
  };
}

/** The lobby feeds' summary in the bar's shape (`gamesSummary.ts`): a lobby of 8, top 4 a good finish. */
export function lobbySummary(rows: readonly FeedRow[]): GamesSummary {
  const s = summaryOf(rows);
  return {
    games: s.games, avgPlace: s.avgPlace, top: s.top4, topLabel: 'Top 4', wins: s.wins, hero: s.hero, tribe: s.tribe,
    marks: s.places.map((place) => ({ place, band: bandOf(place) })), scale: 8, cut: 4,
  };
}

export function RecentGames(): JSX.Element | null {
  const show = useGame((s) => s.showRecentGames);
  const openCareer = useGame((s) => s.openCareer);
  const myId = useGame((s) => s.account.userId);
  const showOppCosmetics = useShowOpponentCosmetics();
  const [tab, setTab] = useState<RecentGamesTab>('ranked');
  // Each tab's list is cached across opens (socialCache.ts): it reads the first time the tab is shown, a revisit paints
  // the last list at once and refreshes behind it when stale, and switching back and forth never flashes a spinner.
  const rows = useSocial<RecentGameRow[]>(show && tab === 'ranked' ? RECENT_RANKED_KEY : null, loadRecentRanked) ?? null;
  const practiceRows = useSocial<PracticeGameRow[]>(show && tab === 'practice' ? RECENT_PRACTICE_KEY : null, loadRecentPractice) ?? null;
  // DUOS: everyone's Ranked Duos games (the public feed; your own games when it cannot be read), or with MINE the signed-in
  // player's own Duos games (cached per player; a failed read shows the empty state, never a spinner).
  const [duosMine, setDuosMine] = useState(false);
  const duosEveryone = useSocial<DuosFeed>(show && tab === 'duos' && !duosMine ? `recent:duos:all:${myId ?? ''}` : null, () => loadDuosEveryone(myId)) ?? null;
  const duosOwn = useSocial<DuosGameRow[]>(show && tab === 'duos' && duosMine && myId ? `recent:duos:${myId}` : null, async () => (await fetchMyDuosGames(myId)) ?? []) ?? null;
  const duosAll: DuosGameRow[] | null = duosMine ? (myId ? duosOwn : []) : duosEveryone?.rows ?? null;
  /** The public feed is showing (not Mine, and not the fallback to your own games). */
  const duosPublic = !duosMine && duosEveryone?.everyone === true;
  /** The Everyone / Mine switch: hidden once the public read has failed (both would list the same games). */
  const duosToggle = duosMine || duosEveryone?.everyone !== false;
  const [opening, setOpening] = useState<string | null>(null); // row key currently being opened
  const [watching, setWatching] = useState<string | null>(null); // row key whose replay payload is loading
  const [noReplay, setNoReplay] = useState<string | null>(null); // row key whose payload came back unplayable
  const [heroFilter, setHeroFilter] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null); // the game open in the detail panel (null = the newest)

  // Every open starts on RANKED (reset on close, so a reopen never reads the practice feed for a frame first).
  useEffect(() => {
    if (!show) { setTab('ranked'); setHeroFilter(null); setPicked(null); setDuosMine(false); }
  }, [show]);

  const practice = tab === 'practice';
  const duos = tab === 'duos';
  const all: FeedRow[] | null = duos ? [] : practice ? practiceRows : rows;
  const shown = useMemo(() => (all && heroFilter ? all.filter((r) => r.heroId === heroFilter) : all), [all, heroFilter]);
  const keyOf = useCallback((r: FeedRow, i: number): string => `${tab}-${r.rowId ?? r.author ?? '?'}-${r.createdAt ?? ''}-${i}`, [tab]);
  // The hero filter: every hero in this feed with its game count, most played first (HeroFilterChips shows as many as
  // fit on one line as chips, the rest behind "More"). Memoised on the feed, so a pick or a hover never recounts.
  // The Duos tab counts and filters by the featured team's heroes (yours and your teammate's, or the team that played it).
  const duosHeroes = useMemo(() => (duos ? (duosAll ?? []).map((r) => duosHeroIds(r, myId)) : []), [duos, duosAll, myId]);
  const heroCounts = useMemo(() => (duos ? heroFilterCounts(duosHeroes.flat().map((heroId) => ({ heroId }))) : heroFilterCounts(all)), [duos, duosHeroes, all]);
  const duosShown = useMemo(() => (duosAll && heroFilter ? duosAll.filter((_, i) => duosHeroes[i]!.includes(heroFilter)) : duosAll), [duosAll, duosHeroes, heroFilter]);
  const pickHero = useCallback((id: string | null): void => { setHeroFilter(id); setPicked(null); }, []);
  // THE SUMMARY BAR, over the games shown (both pages draw it from these): the lobby's on the Ranked / Practice tabs, the
  // Duos table's on the Duos tab (owner 2026-12-03: "give duos recent games this same appearance with the top bar thing").
  const duosSummary = useMemo(() => (duos && duosShown && duosShown.length > 0 ? duosSummaryOf(duosShown, myId) : null), [duos, duosShown, myId]);
  const pickDuosMine = useCallback((mine: boolean): void => { setDuosMine(mine); setHeroFilter(null); setPicked(null); }, []);

  // Open the clicked game inside the player's Career, expanded to that run. The Career header wants a
  // rating / games-played that the feed row doesn't carry, so pull the player's profile first (best-effort —
  // an absent profile just opens with the name we have). The same fetch brings their medal rank, so the
  // Seasonal Ranked card paints the crest + bar at once. `focus` pins WHICH run to expand + scroll to.
  // Stable (refs to the latest state): the memoised cards never re-render because a callback changed identity.
  const live = useRef({ opening, watching, practice, openCareer });
  live.current = { opening, watching, practice, openCareer };
  const onOpen = useCallback((r: FeedRow, key: string): void => {
    const L = live.current;
    if (!r.userId || L.opening) return;
    sfx.pulse();
    setOpening(key);
    void fetchPlayerById(r.userId).catch(() => null).then((p) => {
      L.openCareer({
        userId: r.userId!,
        author: p?.author || r.author || '',
        rating: p?.rating ?? 0,
        gamesPlayed: p?.gamesPlayed ?? 0,
        favoriteHero: p?.favoriteHero,
        ...(p?.rank ? { rank: p.rank } : {}),
        ...(p?.avatar ? { avatar: p.avatar } : {}),
        ...(!L.practice ? { focus: { heroId: r.heroId, wins: r.wins, placement: r.placement, createdAt: r.createdAt } } : { tab: 'practice' as const }),
        from: 'recent',
      });
      setOpening(null);
    });
  }, []);

  // Watch the row's recorded run — fetch its full v2 payload (only now: the list stayed light) and hand it to
  // the viewer. The click is stopped from bubbling to the banner (which opens the Career). If the payload turns
  // out unplayable (deleted / malformed), the button degrades to "No replay" instead of a broken viewer.
  const onWatch = useCallback((e: React.MouseEvent, r: FeedRow, key: string): void => {
    e.stopPropagation();
    if (r.rowId == null || live.current.watching) return;
    if (refuseInGame()) return; // never from inside a game (R-ESC-SIDEBAR-01)
    sfx.pulse();
    setNoReplay(null);
    setWatching(key);
    // A practice row's replay lives on its own table (`practice_games.replay`), a ranked row's on run_telemetry.
    void ('practice' in r ? fetchPracticeReplay(r.rowId) : fetchReplayPayload(r.rowId))
      .then((rep) => {
        if (rep) startReplay(rep, { authorName: r.author || undefined, authorId: r.userId ?? null });
        else setNoReplay(key);
      })
      .finally(() => setWatching(null));
  }, []);

  // The page's rows, with the skin + portrait frame RECORDED with each game's final board (owner 2026-10-16): your own game
  // always, everyone else's through "Show opponent cosmetics". One stable array per feed, so the page's memoised list and strip are not rebuilt on every render.
  const shellRows = useMemo(() => (duos ? [] : (shown ?? []).map((r, i) => {
    const mine = !!myId && r.userId === myId;
    return { r, key: keyOf(r, i), mine, skins: mine ? (r.board?.cosmetics ?? null) : opponentSkins(showOppCosmetics, r.board?.cosmetics) };
  })), [duos, shown, keyOf, myId, showOppCosmetics]);
  // Both feeds are warm while the page is open, so a tab switch swaps at once.
  useEffect(() => { if (show && remoteEnabled()) void loadSocial(RECENT_PRACTICE_KEY, loadRecentPractice); }, [show]);

  if (!show) return null;
  const pickTab = (t: RecentGamesTab): void => { if (t === tab) return; setTab(t); setHeroFilter(null); setPicked(null); };
  const state = !remoteEnabled() ? 'offline' : duos ? (duosMine && !myId ? 'signedout' : duosShown === null ? 'loading' : 'ready')
    : shown === null ? 'loading' : (all ?? []).length === 0 ? 'empty' : 'ready';
  return (
    <SidebarHost className="lbpage rgp-page">
      <MenuSidebar current="recent" />
      <Suspense fallback={null}>
        <RecentGamesPh
          tab={tab} onTab={pickTab} state={state}
          rows={shellRows}
          duosRows={duosShown ?? []} duosTotal={(duosAll ?? []).length} myId={myId}
          duosMine={duosMine} duosPublic={duosPublic} duosToggle={duosToggle} onDuosMine={pickDuosMine} duosSummary={duosSummary}
          heroCounts={heroCounts} heroFilter={heroFilter} onHero={pickHero}
          picked={picked} onPick={setPicked}
          watching={watching} noReplay={noReplay} opening={opening} onOpen={onOpen} onWatch={onWatch}
          onRetry={() => { sfx.pulse(); void (practice ? loadSocial(RECENT_PRACTICE_KEY, loadRecentPractice, { force: true }) : loadSocial(RECENT_RANKED_KEY, loadRecentRanked, { force: true })); }}
        />
      </Suspense>
    </SidebarHost>
  );
}

/** One Duos game as a list row (both pages' lists): the featured team's placement, name, players and rank. Pure. */
export function duosListItem(r: DuosGameRow, myId: string | null): {
  item: Omit<GameListItem, 'portrait' | 'band'> & { band: GameBand }; heroId: string | undefined; mateHeroId: string | undefined; spectator: boolean;
} {
  const v = duosGameView(r.record, myId);
  const { title, sub } = duosRowText(r, v);
  const rank = r.mode === 'ranked_duos' && r.rank ? r.rank.divisionBefore : null;
  return {
    heroId: v.me?.heroId, mateHeroId: v.mate?.heroId || undefined, spectator: v.spectator,
    item: {
      key: r.matchId, place: v.place, band: duosBand(v.place, v.teamCount), title, sub, when: playedAtText(r.completedAt) || undefined, rank,
      label: `${teamPlaceText(v.place, v.teamCount)}, ${duosModeLabel(r.mode)}, ${title}, ${sub}${rank != null ? `, played at ${rankLabel(rank)}` : ''}`,
    },
  };
}
