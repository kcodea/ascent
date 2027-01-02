import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RUNE_INDEX } from '@game/content';
import { DEFAULT_HERO_ID, getHero, parseMatchAncient, runeLiveStateOfSnapshot, strengthText } from '@game/sim';
import { SHOW_LOBBY_STRENGTH } from './lobbyStrengthDisplay';
import type { BoardSnapshot, MatchDetails } from '@game/sim';
import { finalBoardBuffs } from './runBuffs';
import { bandOf, placeText } from './GameCard';
import { TrendsDashboard } from './careerTrendsDash';
import { avatarSrc, heroThumb } from './art';
import { headerStrengthFacts } from './matchDetails/matchDetailsText';
import { heroPortrait, opponentSkins } from './skins/skins';
import type { RunCosmeticSnapshot } from '@game/progression';
import { TribeMedal, hasTribeMedal } from './menuIcons';
import { recordText } from './leaderboardData';
import { EVERY, EVERY_GAME, boardSetId, currentScope, inScope, pickSeason, scopeOptions, scopeRuns, seasonLabel, windowFor, type CareerScope } from './careerScope';
import { sfx } from './sfx';
import { refuseInGame } from './gameMenuParts';
import { PhAddFriend } from './partyHome/pages/career/PhAddFriend';
import { PhReportPlayer } from './report/ReportPlayerDialog';
import { PhBlockPlayer } from './block/BlockPlayerDialog';
import { loadSocial, peekSocial, putSocial, useSocial } from './socialCache';
import { useGame, syncProfileFromServer, tempHandle, type CareerFocus } from './store';
import { fetchMyPracticeGames, fetchPracticeReplay, fetchPlayerById, fetchReplayPayload, fetchRunBoards, fetchRunDetails, remoteEnabled, type PracticeGameConfig, type PracticeGameRow } from './remoteBoards';
import { startReplay } from './replay/replayPlayer';
import type { RunHistoryRowLike } from './careerData';
import type { PhCareerTab, PhState } from './partyHome/pages/career/PhCareer';
import type { GameDetailProps, GameFact, GameSplitView } from './partyHome/pages/gameView';
import { endHealthFacts } from './matchDetails/endHealth';
import { useShowOpponentCosmetics } from './cosmetics/opponentCosmetics';
/** The page itself; this file holds its reads and state. */
const PhCareer = lazy(() => import('./partyHome/pages/career/PhCareer').then((m) => ({ default: m.PhCareer })));
import { careerFresh, careerKeyUser, carryTelemetry, loadCareer } from './careerLoad';
import { levelProgress, titleName } from '@game/progression';
import { TitleBadge } from './titles/TitleBadge';
import { useCareerProgression } from './progression/AccountLevel';
import { AchievementsTab, achievementsSeen, warmAchievements } from './progression/AchievementsTab';
import { achievementsVisible, useProgression } from './progression/progressionStore';
import { rankLabel, rankScalar } from './rank/rankFormat';
import { rankPositionOf, type RankedProfile } from './rank/types';
import {
  TRIBE_LABEL, careerAggregates, heroCareers, playedOnText, runLengthText,
  runsOfHero, sortHeroCareers, trendSeries, withRunDetails, type CareerRun, type HeroSort, type TrendWindow,
} from './careerData';

/**
 * CAREER: the page's reads, state and handlers; `partyHome/pages/career/PhCareer.tsx` draws it (Match History, Heroes,
 * Practice, Achievements and Trends tabs beside the profile and the medal rank).
 *
 * - Match History is the account's finished lobby runs FROM THE SERVER (`careerLoad.ts`; never local-only runs). Heroes
 *   and Trends fold over ALL the fetched runs, not just the newest 50 listed. Clicking a hero filters Match History to it.
 * - Practice reads the career owner's own `practice_games` rows the first time the tab is shown, never mixed into the runs.
 * - A MATCH WIN IS BY PLACEMENT (owner ruling 2026-09-20): top 4 = W, 5th to 8th = L (`isMatchWin`).
 *
 * Every number comes from `careerData.ts` (pure, tested). The fetch is cached on the store, so reopening paints at once and
 * refreshes behind; a finished run or a career reset bumps `careerVersion` and refetches.
 */

/** A ONE-SHOT "open on this tab" intent (the New Rewards popup's "See all in Career"). Every other arrival opens on Match
 *  History, the leftmost tab (owner 2026-11-08, R-PH-TAB-DEFAULT-01: "the left most option should be the default"). */
export const CAREER_OPEN_TAB_KEY = 'ascent.career.openTab';
type CenterTab = 'history' | 'heroes' | 'practice' | 'achievements' | 'trends';
function loadTab(): CenterTab {
  try {
    const t = localStorage.getItem(CAREER_OPEN_TAB_KEY);
    localStorage.removeItem(CAREER_OPEN_TAB_KEY);
    return t === 'heroes' || t === 'practice' || t === 'achievements' || t === 'trends' ? t : 'history';
  } catch { return 'history'; }
}
/** Banners in Match History (and the Practice tab): the newest 50 server runs (owner 2026-10-16 "career to 50 too"; was 25,
 *  and 10 before 2026-09-20). Matches `CAREER_DETAIL_ROWS`, the rows fetched WITH their boards. */
const MATCH_ROWS = 50;
/** How long the shell layout waits on a cold career read before offering Retry. */
const CAREER_STALL_MS = 3000;

/** Which match row a Recent-Games click meant: the same-hero run nearest in time to the game's `createdAt`
 *  (run_history and run_telemetry stamp the same end time within seconds). -1 = no focus / no match. */
function focusIndexOf(runs: readonly CareerRun[], f: CareerFocus | undefined): number {
  if (!f) return -1;
  const ft = f.createdAt ? Date.parse(f.createdAt) : NaN;
  let best = -1, bestScore = Infinity;
  runs.forEach((r, i) => {
    if (i >= MATCH_ROWS || r.heroId !== f.heroId) return;
    const score = Number.isFinite(ft) && Number.isFinite(r.atMs) ? Math.abs(r.atMs - ft) : (r.wins === f.wins ? 0.5 : 1) * 1e15;
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return best;
}

/** "Bots · Level 5" / "Players": the practice row's opponents pill. */
export function practiceOpponentsPill(cfg: PracticeGameConfig): string {
  return cfg.opponents === 'bots' ? `Bots · Level ${cfg.botDifficulty}` : 'Players';
}

/** "Unlimited HP" / "Normal HP": the practice row's health pill. */
export function practiceHealthPill(cfg: PracticeGameConfig): string {
  return cfg.health === 'normal' ? 'Normal HP' : 'Unlimited HP';
}

/** The Heroes grid's order, persisted per browser (owner 2026-10-23); games played when nothing is stored. */
const HERO_SORT_KEY = 'ascent.career.heroSort';

function loadHeroSort(): HeroSort {
  try {
    const v = localStorage.getItem(HERO_SORT_KEY);
    return v === 'avg' || v === 'mmr' ? v : 'games';
  } catch { return 'games'; }
}

function saveHeroSort(v: HeroSort): void {
  try { localStorage.setItem(HERO_SORT_KEY, v); } catch { /* storage unavailable: the choice just doesn't persist */ }
}

export function Career() {
  const show = useGame((s) => s.showCareer);
  const playerName = useGame((s) => s.playerName);
  const playerAvatar = useGame((s) => s.playerAvatar);
  const profile = useGame((s) => s.profile);
  const careerOf = useGame((s) => s.careerOf); // null = your own career
  const myId = useGame((s) => s.account.userId);
  const careerVersion = useGame((s) => s.careerVersion);
  const openAccountPanel = useGame((s) => s.openAccountPanel);
  const closeCareer = useGame((s) => s.closeCareer);
  const cache = useGame((s) => s.careerCache);
  const accountAnonymous = useGame((s) => s.account.anonymous);
  const showOppSkins = useShowOpponentCosmetics(); // the shell layout's portraits (the same rule as useCareerSkins)

  const viewing = careerOf;
  const userId = viewing?.userId ?? myId;
  const cacheKey = `${userId ?? ''}|${careerVersion}`;
  // `undefined` = loading; `null` = couldn't ask (no session / server unreachable); [] = no runs yet.
  const [loadedRuns, setRuns] = useState<CareerRun[] | null | undefined>(undefined);
  // The FIRST render of an open already shows the cached rows (this key's, else the same player's older answer), not
  // a loading frame waiting on the effect below to copy them in (perf 2026-10-09). `loadedRuns` is cleared on close.
  const seenRuns = userId ? peekSocial<CareerRun[]>(`career:runs:${userId}`)?.data : undefined; // the shell's per-player memory
  const cachedRuns = (cache && userId && careerKeyUser(cache.key) === userId ? cache.runs : undefined) ?? seenRuns;
  const allRuns = loadedRuns !== undefined ? loadedRuns : cachedRuns;
  // SEASON + LOCATION (R-SEASON-06): the page counts only the games the picks leave; everything below reads `runs`.
  // It opens on the season being played, until a pick. A game opened from Recent Games that the season does not hold opens
  // Lifetime, so the game that was asked for is there.
  const [pickedScope, setScope] = useState<CareerScope | null>(null);
  const scope = useMemo((): CareerScope => {
    if (pickedScope) return pickedScope;
    const now = currentScope();
    const asked = allRuns && viewing?.focus ? allRuns[focusIndexOf(allRuns, viewing.focus)] : undefined;
    return asked && !inScope(asked.setId, now) ? EVERY_GAME : now;
  }, [pickedScope, allRuns, viewing?.focus]);
  const runs = useMemo(() => (allRuns ? scopeRuns(allRuns, scope) : allRuns), [allRuns, scope]);
  const scopeChoices = useMemo(() => (allRuns ? scopeOptions(allRuns, scope) : null), [allRuns, scope]);
  const [fetchTick, setFetchTick] = useState(0); // the Retry button
  // The shell layout's read timeout: still nothing after this long reads as "not available" with Retry, never an endless
  // loading state (a late answer simply replaces it). A cached list paints at once, so this only meets a cold read.
  const [loadStalled, setLoadStalled] = useState(false);
  const [window_, setWindow] = useState<TrendWindow>(30);
  const [tabPicked, setTab] = useState<CenterTab>(loadTab);
  // Every arrival opens on the leftmost tab (or the one-shot intent); the host stays mounted, so reset on each open.
  const wasShown = useRef(show);
  useLayoutEffect(() => {
    if (show && !wasShown.current) { setTab(loadTab()); setScope(null); setWindow(30); }
    wasShown.current = show;
  }, [show]);
  // ACHIEVEMENTS (2026-09-28): the tab exists only once the owner has switched achievements on; a remembered
  // Achievements tab reads as Match History until then.
  const achievementsOn = useProgression(achievementsVisible);
  // On the shell someone else's Career opens on the tab that fits how it was reached, never your last one; a pick there
  // lasts for this visit and is not remembered.
  const [viewTab, setViewTab] = useState<{ userId: string; tab: CenterTab } | null>(null);
  const isVisit = !!careerOf;
  const shownTab: CenterTab = isVisit ? (viewTab?.userId === careerOf!.userId ? viewTab.tab : careerOf!.tab ?? 'history') : tabPicked;
  const tab: CenterTab = shownTab === 'achievements' && !achievementsOn ? 'history' : shownTab;
  const progressionOn = useProgression((s) => s.capability === 'on');
  // HEROES -> MATCH HISTORY (owner 2026-10-23: "show the games of that hero if i clicked on the hero so i could go
  // rewatch them"): the hero Match History is filtered to (null = every run), the Heroes grid's sort, and the detailed
  // rows read for a filtered hero's light runs (one read per hero pick, per career owner).
  const [heroSort, setHeroSort] = useState<HeroSort>(loadHeroSort);
  const [heroFilter, setHeroFilter] = useState<string | null>(null);
  const [heroDetail, setHeroDetail] = useState<Record<string, RunHistoryRowLike[]>>({}); // per career owner
  const [detailMiss, setDetailMiss] = useState<ReadonlySet<number>>(() => new Set()); // runs whose full read came back with nothing
  const namedMatches = useRef(new WeakMap<MatchDetails, { name: string; match: MatchDetails }>()); // stable, for the memoised lobby
  const runReads = useRef(new Map<string, Promise<unknown>>()); // a game's full read, once, whoever asks first
  const heroAsked = useRef(new Set<string>());
  const [watching, setWatching] = useState<number | null>(null); // run id whose replay is loading
  const [noReplay, setNoReplay] = useState<number | null>(null); // run id whose payload came back unplayable
  const [watchingPractice, setWatchingPractice] = useState<number | null>(null); // practice row id whose replay is loading
  const [noPracticeReplay, setNoPracticeReplay] = useState<number | null>(null); // practice row id whose payload came back unplayable

  useEffect(() => {
    setLoadStalled(false);
    if (!show || runs !== undefined) return undefined;
    const t = window.setTimeout(() => setLoadStalled(true), CAREER_STALL_MS);
    return () => window.clearTimeout(t);
  }, [show, runs === undefined, fetchTick]);

  // The shell reads the achievements with the page, so the tab has them when it is opened.
  useEffect(() => {
    if (show && achievementsOn && userId && remoteEnabled()) warmAchievements(userId, !viewing);
  }, [show, achievementsOn, userId, viewing]);

  const lastTick = useRef(fetchTick);
  useEffect(() => {
    if (!show) { setRuns(undefined); return; }
    let live = true;
    // STALE-WHILE-REVALIDATE (perf 2026-10-09): paint the cached list at once, the exact answer for this key or the
    // same player's previous-version answer (a run finished since), and refresh behind it. A fresh exact answer
    // (read under `CAREER_FRESH_MS` ago) asks nothing. The refresh paints its run_history rows as soon as they land
    // and the telemetry join (Watch, length, APM) after, carrying the older answer's Watch handles meanwhile.
    const exact = cache && cache.key === cacheKey ? cache.runs : undefined;
    const sameUser = cache && userId && careerKeyUser(cache.key) === userId ? cache.runs : undefined;
    const shown = exact ?? sameUser ?? seenRuns;
    setRuns(shown);
    setWatching(null);
    setNoReplay(null);
    if (!userId || !remoteEnabled()) { setRuns(null); return; }
    // Re-read YOUR OWN rating from the server on every open — the profile is a local mirror of the `profiles` row and
    // this is the number the Seasonal Ranked card prints (the same one the leaderboard shows). One small read, even
    // when the runs below are fresh enough to skip.
    if (!viewing) syncProfileFromServer(playerName);
    const retry = lastTick.current !== fetchTick;
    lastTick.current = fetchTick;
    if (!retry && exact && careerFresh(cacheKey)) return () => { live = false; };
    void loadCareer(cacheKey, {
      ...(viewing ? { userId: viewing.userId } : {}),
      onHistory: (partial) => { if (live) setRuns(carryTelemetry(partial, shown)); },
    }).then((rows) => {
      if (rows && userId) putSocial(`career:runs:${userId}`, rows);
      if (!live) return;
      setRuns(rows ?? (shown ?? null));
    });
    return () => { live = false; };
    // `cache` is deliberately NOT a dep: the load writes it, and re-running on that write would refetch forever.
  }, [show, cacheKey, userId, viewing, playerName, fetchTick]);

  // MEDAL RANK for a VIEWED player (owner 2026-09-21). The entry point hands the rank over when it already
  // holds it (`careerOf.rank`: a Rankings row, Recent Games' profile fetch); otherwise (the Hall, a stale link)
  // the profile's rank columns are read ONCE by user id — one request, remembered per user id while the page
  // is open — so the Seasonal Ranked card paints the same crest + bar your own page shows, not a bare number.
  // `null` = asked, no rank (a pre-migration backend / no row) → the bare MMR stays.
  // The same one read also brings the player's CHOSEN profile picture when the entry point did not carry it (owner
  // 2026-10-16: "i really want the player's selected portrait to be here").
  const [viewedRank, setViewedRank] = useState<{ userId: string; rank: RankedProfile | null; avatar?: string | null } | null>(null);
  useEffect(() => {
    if (!show) { setViewedRank(null); return; }
    if (!viewing || (viewing.rank && viewing.avatar) || !remoteEnabled()) return;
    if (viewedRank?.userId === viewing.userId) return;
    let live = true;
    const who = viewing.userId;
    void fetchPlayerById(who).then((row) => { if (live) setViewedRank({ userId: who, rank: row?.rank ?? null, avatar: row?.avatar ?? null }); });
    return () => { live = false; };
  }, [show, viewing, viewedRank]);

  // The Practice tab reads the career owner's practice games the first time it is shown for them (never on
  // open: most visits never look), then keeps them while the page stays open. Closing forgets them, so the
  // next open (a practice game may have finished since) reads fresh.
  const practiceKey = show && tab === 'practice' && userId && remoteEnabled() ? `career:practice:${userId}` : null;
  const readPractice = (): Promise<PracticeGameRow[] | null> => fetchMyPracticeGames(userId, MATCH_ROWS).then((rows) => rows ?? peekSocial<PracticeGameRow[] | null>(practiceKey ?? '')?.data ?? null);
  const allPractice = useSocial<PracticeGameRow[] | null>(practiceKey, readPractice);
  const scoped = scope.season !== EVERY || scope.place !== EVERY;
  const practiceRows = useMemo(() => (allPractice && scoped ? allPractice.filter((g) => inScope(boardSetId(g.board), scope)) : allPractice), [allPractice, scoped, scope]);

  const aggregates = useMemo(() => careerAggregates(runs ?? []), [runs]);
  const mmr = viewing ? viewing.rating : profile.rating;
  // MEDAL RANK (2026-09-20): the Seasonal Ranked card shows the crest + division bar once a rank exists on the
  // profile (or, for a viewed player, on the hand-over / the fetch above); the scalar stays as a small caption.
  // No rank → the bare number.
  const rank = rankPositionOf(
    viewing ? (viewing.rank ?? (viewedRank?.userId === viewing.userId ? viewedRank.rank : null)) : profile.rank,
  );
  // The viewed player's rank is still IN FLIGHT (no hand-over, the fetch above unanswered): the card holds a
  // quiet empty ring in the crest's slot rather than flashing the bare number the crest is about to replace
  // (review 2026-09-21). Offline / no backend never fetches, so it never holds: the bare number, at once.
  const rankPending = !!viewing && !viewing.rank && remoteEnabled() && viewedRank?.userId !== viewing.userId;
  // The MMR line ENDS on the number the Seasonal Ranked crest prints (owner 2026-10-03): the crest's rank
  // scalar when a rank exists, else the bare live rating; while a viewed player's rank is in flight, none yet.
  // Only while the newest game is in the picked season and location: another season's line ends where that season did.
  const liveMmr = runs?.[0] !== allRuns?.[0] ? null : rank ? rankScalar(rank) : rankPending ? null : mmr;
  const trends = useMemo(() => trendSeries(runs ?? [], window_, Date.now(), liveMmr), [runs, window_, liveMmr]);
  // The clock is read once per data / window change, on purpose (a stable `nowMs` keeps the charts' memos stable).
  const trendNow = useMemo(() => Date.now(), [runs, window_]);
  const heroes = useMemo(() => heroCareers(runs ?? []), [runs]);
  const sortedHeroes = useMemo(() => sortHeroCareers(heroes, heroSort), [heroes, heroSort]);
  // The filtered hero's newest games, read from the runs already loaded (no list fetch), their light rows upgraded
  // with the detailed rows read below once they land.
  const heroDetailRows = userId ? heroDetail[userId] ?? null : null;
  const heroRuns = useMemo(
    () => (heroFilter && runs ? runsOfHero(runs, heroFilter, MATCH_ROWS) : null),
    [heroFilter, runs],
  );
  // The Match History list: the hero's games or the newest MATCH_ROWS, upgraded with every row read on demand (the hero
  // filter's boards, the opened games in full).
  const matchRows = useMemo(
    () => withRunDetails(heroRuns ?? (runs ?? []).slice(0, MATCH_ROWS), heroDetailRows ?? []),
    [heroRuns, runs, heroDetailRows],
  );
  // A hero's games older than the newest `CAREER_DETAIL_ROWS` were fetched light (no final team): read their final
  // BOARDS ONCE per hero pick so the list portraits wear the recorded skins (the opened game is read in full below).
  // Replay never waits on this (the telemetry join already gave every row its handle).
  useEffect(() => {
    // The page keeps what it has read: a game opened before paints in full on a return visit.
    if (!show) { setHeroFilter(null); return; }
    if (tab !== 'history' || !heroFilter || !userId || !runs || !remoteEnabled()) return;
    const ask = `${userId}|${heroFilter}`;
    if (heroAsked.current.has(ask)) return;
    const ids = runsOfHero(runs, heroFilter, MATCH_ROWS).filter((r) => !r.detailed && !r.board && r.id !== null).map((r) => r.id!);
    if (ids.length === 0) return;
    heroAsked.current.add(ask);
    let live = true;
    const who = userId;
    void fetchRunBoards(who, ids).then((rows) => {
      if (!live || !rows) return;
      setHeroDetail((prev) => ({ ...prev, [who]: [...(prev[who] ?? []), ...rows] }));
    });
    return () => { live = false; };
  }, [show, tab, heroFilter, userId, runs]);
  const focusIndex = useMemo(() => (runs ? focusIndexOf(runs, viewing?.focus) : -1), [runs, viewing?.focus]);
  // ACCOUNT LEVEL (2026-09-27): your own mirror, or the viewed player's public row. Null until the feature is on.
  const accountProgression = useCareerProgression(show ? userId : null, !viewing);
  // The equipped title for the name header, with its rarity for the colour.
  const headerTitle = titleName(accountProgression?.equippedTitleId ?? null);
  // A hero title's master version wears the master look (owner pick 2026-10-28), a themed (secret) title its theme (2026-11-20).

  // SKINS: whose page this is, and the page owner's CURRENT loadout (public, read with their progression). Memoised
  // (perf 2026-10-09) so the context value is stable and the memoised banners below skip unrelated re-renders.
  const pageLoadout = accountProgression?.loadout ?? null;
  // The game open in each tab's detail panel (GameSplit). Null = the focused run (a Recent Games open) or the newest;
  // a different player's page starts over.
  const [pickedRun, setPickedRun] = useState<string | null>(null);
  const [pickedPractice, setPickedPractice] = useState<string | null>(null);
  useEffect(() => { setPickedRun(null); setPickedPractice(null); setHeroFilter(null); setScope(null); }, [viewing?.userId, viewing?.focus]);
  // DETAIL ON DEMAND (Supabase cleanup P1.3, 2026-10-28): the list rows carry their board, never the match details;
  // the game open in the detail panel is read in full, once per game per page (the same pick the panel renders).
  const openRun = useMemo(() => {
    if (matchRows.length === 0) return null;
    const focusAt = heroFilter ? -1 : focusIndex;
    return matchRows.find((r, i) => `r${r.id ?? i}` === pickedRun) ?? matchRows[focusAt >= 0 ? focusAt : 0] ?? null;
  }, [matchRows, pickedRun, heroFilter, focusIndex]);
  const openRunId = openRun && !openRun.detailed ? openRun.id : null;
  // One read per game, shared by the open game, the shell's read-ahead and a hover. Kept even if the player has moved on:
  // a quick flick back must not ask twice.
  const readRun = (who: string, id: number): Promise<unknown> => {
    const ask = `${who}|#${id}`;
    const running = runReads.current.get(ask);
    if (running) return running;
    const p = fetchRunDetails(who, [id]).then((rows) => {
      if (!rows || rows.length === 0) setDetailMiss((prev) => new Set(prev).add(id)); // no answer: stop holding the lobby's place
      if (!rows) { runReads.current.delete(ask); return; } // couldn't ask: the next open tries again
      setHeroDetail((prev) => ({ ...prev, [who]: [...(prev[who] ?? []), ...rows] }));
    });
    runReads.current.set(ask, p);
    return p;
  };
  useEffect(() => {
    if (!show || tab !== 'history' || openRunId === null || !userId || !remoteEnabled()) return;
    void readRun(userId, openRunId);
  }, [show, tab, openRunId, userId]);
  // Stable Watch callbacks for the memoised banners; the ref always holds this render's handler.
  const watchRunRef = useRef<(run: CareerRun) => void>(() => {});
  const onWatchRun = useCallback((run: CareerRun) => watchRunRef.current(run), []);
  // A hero card's click: Match History, filtered to that hero, its newest game selected.
  const onPickHero = useCallback((id: string) => {
    sfx.pulse();
    setHeroFilter(id);
    setPickedRun(null);
    if (isVisit) setViewTab({ userId: careerOf!.userId, tab: 'history' });
    else setTab('history');
  }, [isVisit, careerOf]);

  if (!show) return null;

  const shownName = viewing ? (viewing.author || tempHandle(viewing.userId)) : (playerName || tempHandle(myId));

  // Watch a listed run back: the join already resolved the telemetry row id, so this is the same one-row
  // payload fetch Recent Games makes, handed to the same viewer. `startReplay` closes this overlay itself and
  // restores it on exit. An unplayable payload degrades the button to "No replay", never a broken viewer.
  const watchRun = (run: CareerRun): void => {
    if (run.replayRowId === null || run.id === null || watching !== null) return;
    if (refuseInGame()) return; // never from inside a game (R-ESC-SIDEBAR-01)
    sfx.pulse();
    setNoReplay(null);
    setWatching(run.id);
    void fetchReplayPayload(run.replayRowId)
      .then((rep) => {
        if (rep) startReplay(rep, { authorName: shownName || undefined, authorId: viewing ? viewing.userId : myId });
        else setNoReplay(run.id);
      })
      .finally(() => setWatching(null));
  };

  watchRunRef.current = watchRun;

  // Watch a practice game back: the twin of `watchRun`, reading the practice row's own `replay->v2` by id.
  const watchPractice = (game: PracticeGameRow): void => {
    if (!game.hasReplay || game.rowId === null || watchingPractice !== null) return;
    if (refuseInGame()) return;
    const id = game.rowId;
    sfx.pulse();
    setNoPracticeReplay(null);
    setWatchingPractice(id);
    void fetchPracticeReplay(id)
      .then((rep) => {
        if (rep) startReplay(rep, { authorName: shownName || undefined, authorId: viewing ? viewing.userId : myId });
        else setNoPracticeReplay(id);
      })
      .finally(() => setWatchingPractice(null));
  };

  const heroId = aggregates.mostPlayedHero ?? viewing?.favoriteHero ?? allRuns?.[0]?.heroId ?? '';
  const heroName = heroId ? getHero(heroId).name : '—';
  const filterName = heroFilter ? getHero(heroFilter).name : '';
  // Leaving Match History drops the hero filter: it only ever comes from a hero card's click.
  const pickTab = (t: CenterTab): void => { if (t === tab) return; if (t !== 'history') setHeroFilter(null); if (isVisit) setViewTab({ userId: careerOf!.userId, tab: t }); else setTab(t); };
  const clearHeroFilter = (): void => { sfx.pulse(); setHeroFilter(null); setPickedRun(null); };

  // THE SHELL's MATCH HISTORY (owner 2026-11-03: "make them match and use the recent games look"): the runs as the props of
  // the list + detail Recent Games wears (partyHome/pages/gameView.tsx). A row wears the skins RECORDED on its board.
  const gameSkins = (snap: RunCosmeticSnapshot | null | undefined): RunCosmeticSnapshot | null => (!viewing ? snap ?? null : opponentSkins(showOppSkins, snap));
  const gameBits = (heroId: string, rec: { wins: number; losses: number; draws: number } | null | undefined, board: BoardSnapshot | null | undefined, runes: readonly string[]): Pick<GameDetailProps, 'who' | 'heroName' | 'heroId' | 'ancient' | 'art' | 'record' | 'recordTone' | 'own' | 'minions' | 'skins' | 'runes' | 'runeLive' | 'buffs'> => {
    const skins = gameSkins(board?.cosmetics);
    const fought = !!rec && rec.wins + rec.losses + rec.draws > 0;
    return {
      who: shownName, heroName: heroId ? getHero(heroId).name : 'Unknown hero', heroId: heroId || undefined, ancient: parseMatchAncient(board?.ancient), art: heroThumb(heroPortrait(heroId, skins)),
      record: fought ? recordText(rec!) : '', recordTone: fought ? (rec!.wins >= rec!.losses ? 'up' : 'down') : '',
      own: !viewing, minions: board?.minions, skins, runes: runes.filter((id) => RUNE_INDEX[id]), runeLive: runeLiveStateOfSnapshot(board), buffs: finalBoardBuffs(board),
    };
  };
  // One name per page: a recorded lobby keeps the name its player had that day, so the page's owner wears the current name.
  const ownerNamed = (m: MatchDetails | null | undefined): MatchDetails | null | undefined => {
    if (!m || !m.seats.some((x) => x.self && x.name !== shownName)) return m;
    const hit = namedMatches.current.get(m);
    if (hit?.name === shownName) return hit.match;
    const match = { ...m, seats: m.seats.map((x) => (x.self ? { ...x, name: shownName } : x)) };
    namedMatches.current.set(m, { name: shownName, match });
    return match;
  };
  const historyView = (): GameSplitView => {
    const keyed = matchRows.map((run, i) => ({ run, i, key: `r${run.id ?? i}` }));
    const focusAt = heroFilter ? -1 : focusIndex;
    const sel = keyed.find((k) => k.key === pickedRun) ?? keyed[focusAt >= 0 ? focusAt : 0]!;
    const runOf = (key: string): CareerRun | undefined => keyed.find((k) => k.key === key)?.run;
    const inHand = (run: CareerRun): boolean => run.detailed || run.id === null || detailMiss.has(run.id);
    const detailOf = (key: string): GameDetailProps | null => {
      const run = runOf(key);
      if (!run) return null;
      const bits = gameBits(run.heroId, run, run.board, run.runes);
      const facts: GameFact[] = [
        { label: 'Played', value: playedOnText(run.atMs) || '-' },
        { label: 'Length', value: runLengthText(run.durationMs, run.lengthOverCap) },
        ...(run.wave > 0 ? [{ label: 'Rounds', value: run.wave }] : []),
        { label: 'Gold spent', value: run.goldSpent === null ? '-' : run.goldSpent },
        ...(run.ratingDelta != null && run.ratingDelta !== 0 ? [{ label: 'Rating', value: run.ratingDelta > 0 ? `+${run.ratingDelta}` : `${run.ratingDelta}` }] : []),
        ...(SHOW_LOBBY_STRENGTH && run.lobbyStrength ? [{ label: 'Lobby', value: strengthText(run.lobbyStrength) }] : []),
        ...endHealthFacts(run.match),
        ...headerStrengthFacts(run.match),
      ];
      const watchable = run.replayRowId !== null;
      return {
        ...bits, place: run.placement, rank: run.rank ?? null, facts, match: ownerNamed(run.match), matchPending: !inHand(run),
        replay: {
          watchable, busy: watching !== null && watching === run.id, unplayable: noReplay !== null && noReplay === run.id, onWatch: () => onWatchRun(run),
          label: watchable ? 'Watch this run’s replay' : 'No replay stored for this run',
        },
      };
    };
    return {
      label: 'Match history', selected: sel.key, onPick: setPickedRun,
      items: keyed.map(({ run: r, key }) => {
        const name = r.heroId ? getHero(r.heroId).name : 'Unknown hero';
        const fights = r.wins + r.losses + r.draws;
        return {
          key, place: r.placement, band: bandOf(r.placement), title: name, sub: fights > 0 ? recordText(r) : undefined, // the hero leads a career row, not your own name (owner 2026-11-06)
          when: playedOnText(r.atMs) || undefined, rank: r.rank, art: heroThumb(heroPortrait(r.heroId, gameSkins(r.board?.cosmetics))),
          label: `${placeText(r.placement)}, ${name}${r.rank != null ? `, played at ${rankLabel(r.rank)}` : ''}`,
        };
      }),
      detailOf,
      ready: (key) => { const run = runOf(key); return !run || inHand(run); },
      load: (key) => { const run = runOf(key); return run && !inHand(run) && userId && remoteEnabled() ? readRun(userId, run.id!) : Promise.resolve(); },
    };
  };
  const practiceView = (rows: PracticeGameRow[]): GameSplitView => {
    const keyed = rows.map((g, i) => ({ g, key: `p${g.rowId ?? `${g.createdAt ?? ''}-${i}`}` }));
    const sel = keyed.find((k) => k.key === pickedPractice) ?? keyed[0]!;
    const detailOf = (key: string): GameDetailProps | null => {
      const g = keyed.find((k) => k.key === key)?.g;
      if (!g) return null;
      const cfg = g.practice;
      const facts: GameFact[] = [
        { label: 'Played', value: playedOnText(g.createdAt ? Date.parse(g.createdAt) : NaN) || '-' },
        { label: 'Length', value: runLengthText(g.durationMs, g.lengthOverCap) },
        { label: 'Rounds', value: g.wave ?? '-' },
        ...(cfg ? [{ label: 'Opponents', value: practiceOpponentsPill(cfg) }, { label: 'Health', value: practiceHealthPill(cfg) }] : []),
      ];
      return {
        ...gameBits(g.heroId ?? '', g.record, g.board, g.runes), place: g.placement, rank: null, facts, match: ownerNamed(g.match),
        replay: g.hasReplay ? {
          watchable: true, busy: watchingPractice !== null && watchingPractice === g.rowId, unplayable: noPracticeReplay !== null && noPracticeReplay === g.rowId,
          onWatch: () => watchPractice(g), label: 'Watch this practice game’s replay',
        } : null,
      };
    };
    return {
      label: 'Practice games', selected: sel.key, onPick: setPickedPractice,
      items: keyed.map(({ g: r, key }) => {
        const name = r.heroId ? getHero(r.heroId).name : 'Unknown hero';
        const rec = r.record && r.record.wins + r.record.losses + r.record.draws > 0 ? recordText(r.record) : null;
        return {
          key, place: r.placement, band: bandOf(r.placement), title: name, sub: rec ?? undefined, // the hero leads a career row (owner 2026-11-06)
          when: playedOnText(r.createdAt ? Date.parse(r.createdAt) : NaN) || undefined, art: heroThumb(heroPortrait(r.heroId, gameSkins(r.board?.cosmetics))),
          label: `${placeText(r.placement)}, ${name}`,
        };
      }),
      detailOf, ready: () => true, load: () => Promise.resolve(), // a practice row carries its lobby
    };
  };

  const own = !viewing;
  const shownLoadout = own ? pageLoadout : opponentSkins(showOppSkins, pageLoadout);
  const avatar = viewing ? (viewing.avatar ?? (viewedRank?.userId === viewing.userId ? viewedRank.avatar : null)) : playerAvatar;
  // Never an empty art window: a new account with no picture and no games wears the default hero (as the party card does).
  const profileArt = (avatar && (own || showOppSkins) ? avatarSrc(avatar) : undefined) ?? heroPortrait(heroId, shownLoadout) ?? heroPortrait(DEFAULT_HERO_ID, null);
  const st = (title: string, b: string, action?: PhState['action'], busy?: boolean): PhState => ({ title, body: b, ...(action ? { action } : {}), ...(busy ? { busy } : {}) });
  let pageState: PhState | null = null;
  if (!remoteEnabled()) pageState = st('Career unavailable', 'This build has no backend configured, so there is no server record to show.');
  else if (!userId) pageState = st('Sign in to see your career', 'Your runs, placements and Rating live on your account, so they follow you between devices.', { label: 'Sign in', onClick: () => { sfx.pulse(); openAccountPanel(); } });
  else if (runs === undefined && loadStalled) pageState = st('Your career is not available right now', 'Check your connection and try again.', { label: 'Retry', onClick: () => { sfx.pulse(); setFetchTick((t) => t + 1); } });
  else if (runs === null) pageState = st('Couldn’t reach the server', 'Your career is stored on your account. Check your connection and try again.', { label: 'Retry', onClick: () => { sfx.pulse(); setFetchTick((t) => t + 1); } });
  // A player the ladder knows (games, a rating) whose history comes back empty: the read was refused or failed, so it says
  // so and offers Retry, never a false "no runs yet" beside their MMR (`fetchMyRuns` answers [] when row access refuses).
  if (!pageState && viewing && allRuns && allRuns.length === 0 && (viewing.gamesPlayed > 0 || viewing.rating > 0)) {
    pageState = st(`${shownName}’s games are not available right now`, 'Their history could not be read. Check your connection and try again.', { label: 'Retry', onClick: () => { sfx.pulse(); setFetchTick((t) => t + 1); } });
  }
  const lvp = accountProgression ? levelProgress(accountProgression.accountXp) : null;
  const tabSub = tab === 'heroes'
    ? (heroes.length ? `${heroes.length} hero${heroes.length === 1 ? '' : 'es'} played` : '')
    : tab === 'practice'
    ? (practiceRows?.length ? `Last ${practiceRows.length} practice game${practiceRows.length === 1 ? '' : 's'}` : '')
    : heroFilter
    ? `${matchRows.length} ${filterName} game${matchRows.length === 1 ? '' : 's'}`
    : (matchRows.length ? `Last ${matchRows.length} run${matchRows.length === 1 ? '' : 's'}` : '');
  // Games exist, just none in the picks: say so, with the way to all of them.
  const noneHere = scoped && !!allRuns?.length && !runs?.length;
  const noneHereState = (): PhState => st(`No games in ${scope.place === EVERY ? seasonLabel(scope.season) : scope.place} yet`, 'Lifetime shows every game played.',
    { label: 'Show Lifetime', onClick: () => { sfx.pulse(); setScope(EVERY_GAME); setWindow(windowFor(EVERY)); } });
  const loading = runs === undefined && !pageState; // a cold read: the final layout, its contents held by ghosts
  const historyState = loading ? null : noneHere ? noneHereState() : heroFilter && matchRows.length === 0
    ? st(`No ${filterName} games yet`, viewing ? `${shownName} hasn’t finished a lobby run with ${filterName} yet.` : `Finish a lobby run with ${filterName} and it will appear here.`)
    : matchRows.length === 0
    ? st('No runs yet', viewing ? `${shownName} hasn’t finished a lobby run yet.` : 'Finish a lobby run and it will appear here, final team and all.')
    : null;
  const practiceState = practiceRows === undefined
    ? null
    : practiceRows === null
    ? st('Couldn’t reach the server', 'Check your connection and try again.', { label: 'Retry', onClick: () => { sfx.pulse(); if (practiceKey) void loadSocial(practiceKey, readPractice, { force: true }); } })
    : practiceRows.length === 0 && scoped && allPractice?.length
    ? st('No practice games here', 'Pick another season or location to see more.')
    : practiceRows.length === 0
    ? st('No practice games yet', viewing ? `${shownName} hasn’t finished a practice game yet.` : 'Finish a practice game to see it here.')
    : null;
  return (
    <Suspense fallback={null}>
      <PhCareer
        key={userId ?? ''}
        ready={!!pageState || (!loading && (tab !== 'history' || !openRun || openRun.detailed || openRun.id === null || detailMiss.has(openRun.id)) && (tab !== 'practice' || practiceRows !== undefined) && (tab !== 'achievements' || !userId || achievementsSeen(userId, own)) && (!progressionOn || !!accountProgression))}
        back={viewing?.from ? { label: viewing.from === 'recent' ? 'Back to Recent Games' : 'Back to Leaderboard', onClick: () => { sfx.pulse(); closeCareer(); } } : null}
        own={own}
        name={shownName}
        loading={loading}
        title={headerTitle ? <TitleBadge id={accountProgression?.equippedTitleId ?? null} className="phc-nametitle" /> : null}
        addFriend={viewing ? <><PhBlockPlayer userId={viewing.userId} name={shownName} source="career" /><PhReportPlayer userId={viewing.userId} name={shownName} source="career" /><PhAddFriend userId={viewing.userId} /></> : null}
        pageState={pageState}
        profileArt={profileArt}
        favoriteHero={heroId ? heroName : 'None yet'}
        level={lvp ? { level: lvp.level, into: lvp.xpIntoLevel, next: lvp.xpForNextLevel, fraction: lvp.fraction } : null}
        onCreateAccount={own && accountAnonymous ? () => { sfx.pulse(); openAccountPanel(); } : null}
        stats={{ games: (runs ?? []).length, firsts: aggregates.firsts, top4Pct: aggregates.top4Pct, losses: aggregates.losses, avgPlacement: aggregates.avgPlacement, tribe: aggregates.favoriteTribe ? TRIBE_LABEL[aggregates.favoriteTribe] : null, tribeMedal: hasTribeMedal(aggregates.favoriteTribe) ? <TribeMedal tribe={aggregates.favoriteTribe} /> : null }}
        rank={rank ?? null} mmr={mmr} rankPending={rankPending} userId={userId ?? null}
        tab={tab as PhCareerTab}
        onTab={(t) => { sfx.pulse(); pickTab(t); }}
        achievementsOn={achievementsOn}
        tabSub={tabSub}
        scope={scopeChoices ? {
          season: scope.season, place: scope.place, ...scopeChoices,
          onSeason: (v) => { if (v !== scope.season) { sfx.pulse(); setScope(pickSeason(allRuns ?? [], scope, v)); setWindow(windowFor(v)); setPickedRun(null); setPickedPractice(null); } },
          onPlace: (v) => { if (v !== scope.place) { sfx.pulse(); setScope({ ...scope, place: v }); setPickedRun(null); setPickedPractice(null); } },
        } : null}
        history={{
          filter: heroFilter ? { name: filterName, clear: clearHeroFilter, back: () => { sfx.pulse(); pickTab('heroes'); } } : null,
          state: historyState,
          view: loading || historyState || tab !== 'history' ? null : historyView(),
        }}
        heroes={{
          list: sortedHeroes, sort: heroSort,
          onSort: (k) => { if (heroSort !== k) { sfx.pulse(); setHeroSort(k); saveHeroSort(k); } },
          onPick: onPickHero,
          art: (id) => heroThumb(heroPortrait(id, shownLoadout)),
          state: !loading && noneHere ? noneHereState() : !loading && heroes.length === 0 ? st('No games played yet', viewing ? `${shownName} hasn’t finished a lobby run yet.` : 'Every hero you finish a lobby run with is tallied here.') : null,
        }}
        trends={{
          window: window_,
          onWindow: (d) => { if (window_ !== d) { sfx.pulse(); setWindow(d); } },
          body: tab === 'trends' && !loading ? (
            <TrendsDashboard
              runs={runs ?? []} window_={window_} nowMs={trendNow} live={trends.mmr.avg} own={own}
              art={(id) => heroThumb(heroPortrait(id, shownLoadout))}
              // A recent game opens in Match History, selected (every hero shown).
              onOpenRun={(id) => { sfx.pulse(); setHeroFilter(null); setPickedRun(`r${id}`); pickTab('history'); }}
              onWindow={(d) => { if (window_ !== d) { sfx.pulse(); setWindow(d); } }}
            />
          ) : null,
        }}
        practice={{ state: practiceState, view: practiceState || tab !== 'practice' || practiceRows === undefined ? null : practiceView(practiceRows!) }}
        achievements={tab === 'achievements' && userId ? <AchievementsTab userId={userId} own={own} ownerName={shownName} /> : null}
      />
    </Suspense>
  );
}
