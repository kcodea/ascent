import { createContext, lazy, memo, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { GameSplit, type GameListItem } from './GameSplit';
import { GameRank } from './gameRank';
import { SeatBoard, SeatRuneRow, useLobbyParts } from './matchDetails/LobbyPicker';
import { RUNE_INDEX } from '@game/content';
import { DEFAULT_HERO_ID, RANK_SEASON_NAME, getHero, parseMatchAncient, runeLiveStateOfSnapshot, strengthText } from '@game/sim';
import { SHOW_LOBBY_STRENGTH } from './lobbyStrengthDisplay';
import type { BoardSnapshot, MatchDetails } from '@game/sim';
import { finalBoardBuffs } from './runBuffs';
import { StoredTeam } from './StoredTeam';
import { bandOf, GameCard, placeText } from './GameCard';
import { TrendsBody } from './careerTrends';
import { avatarSrc, heroThumb } from './art';
import { GAME_STRENGTH_LABEL, GAME_STRENGTH_TIP, NO_DETAILS_TEXT, headerStrengthFacts } from './matchDetails/matchDetailsText';
import { RuneEmblem } from './RuneEmblem';
import { heroPortrait, opponentSkins } from './skins/skins';
import type { RunCosmeticSnapshot } from '@game/progression';
import { Icon } from './Icon';
import { GildedCrown, MenuMedal, ReplayEye, TribeMedal, hasTribeMedal } from './menuIcons';
import { HeroPortraitRing } from './portraitFrame/HeroPortraitRing';
import { frameIdOf } from './portraitFrame/PortraitFrame';
import { recordText } from './leaderboardData';
import { EVERY, EVERY_GAME, boardSetId, currentScope, inScope, pickSeason, scopeOptions, scopeRuns, seasonLabel, windowFor, type CareerScope } from './careerScope';
import { sfx } from './sfx';
import { MenuSidebar, SidebarHost } from './MenuSidebar';
import { refuseInGame } from './gameMenuParts';
import { AddFriendButton } from './friends/AddFriendButton';
import { PhAddFriend } from './partyHome/pages/career/PhAddFriend';
import { PhReportPlayer } from './report/ReportPlayerDialog';
import { PhBlockPlayer } from './block/BlockPlayerDialog';
import { loadSocial, peekSocial, putSocial, useSocial } from './socialCache';
import { useGame, syncProfileFromServer, tempHandle, type CareerFocus } from './store';
import { CareerDuosTeams } from './versus/DuosBoards';
import { fetchMyPracticeGames, fetchPracticeReplay, fetchPlayerById, fetchReplayPayload, fetchRunBoards, fetchRunDetails, remoteEnabled, type PracticeGameConfig, type PracticeGameRow } from './remoteBoards';
import { startReplay } from './replay/replayPlayer';
import type { RunHistoryRowLike } from './careerData';
import { usePartyHome } from './partyHome/partyHomeFlag';
import type { PhCareerTab, PhState } from './partyHome/pages/career/PhCareer';
import type { GameDetailProps, GameFact, GameSplitView } from './partyHome/pages/gameView';
import { endHealthFacts } from './matchDetails/endHealth';
import { useShowOpponentCosmetics } from './cosmetics/opponentCosmetics';
/** The Career on the party home's app shell (DEV switch; lazy and null in production, so the shipped bundle never carries it). */
const PhCareer = lazy(() => import('./partyHome/pages/career/PhCareer').then((m) => ({ default: m.PhCareer })));
import { careerFresh, careerKeyUser, carryTelemetry, loadCareer } from './careerLoad';
import { RankCard } from './rank/RankCard';
import { cosmeticOf, levelProgress, titleName } from '@game/progression';
import { TitleBadge } from './titles/TitleBadge';
import { hasTitlePlate } from './titles/titleStyle';
import { AccountLevelCard, useCareerProgression } from './progression/AccountLevel';
import { AchievementsTab, achievementsSeen, warmAchievements } from './progression/AchievementsTab';
import { achievementsVisible, useProgression } from './progression/progressionStore';
import { rankLabel, rankScalar } from './rank/rankFormat';
import { rankPositionOf, type RankedProfile } from './rank/types';
import {
  HERO_SORTS, HERO_SORT_LABEL, TREND_WINDOWS, TRIBE_LABEL, careerAggregates, heroCareers, matchResultOf, outcomeOf, playedOnText, runLengthText,
  runsOfHero, sortHeroCareers, trendSeries, trendWindowLabel, withRunDetails, type CareerRun, type HeroCareer, type HeroSort, type TrendWindow,
} from './careerData';

/**
 * CAREER (owner rebuild 2026-09-19/20) — three columns on the game's page backdrop, after the Battlegrounds-style
 * mockup:
 *
 *  LEFT    the most-played hero in the SAME circular frame the recruit screen wears (the `.hero > .f >
 *          .heroimg` markup + rules from StatusBar, re-seated here without the tray transforms), its name
 *          plate, and five stat tiles — 1st Place Wins · Top 4 Finish · Losses · Avg Placement · Favorite Tribe
 *          (Losses = bottom-4 finishes, the count of match losses; owner ask 2026-09-21).
 *  CENTRE  three tabs in the column header (MATCH HISTORY | HEROES | PRACTICE, the choice persisted per browser):
 *          Match History — the account's last 50 runs FROM THE SERVER (`fetchMyRuns`; never local-only runs),
 *          each a TALL BANNER that reads top to bottom (owner 2026-09-20: "chunky and fully readable"):
 *            head   hero portrait + name + the MATCH result (WIN / LOSS — by placement, see below; the fight
 *                   record only as a small caption) ‖ the outcome block (VICTORY / placement, date · length · Gold)
 *            team   the final team as 7 full-size card tiles (the real `Card`, sized like the leaderboard's; no
 *                   label — it collided with the gilded crown / tier stars, owner 2026-09-20)
 *            foot   the run's rune selections as emblems + names (hover = the rune's text) ‖ ONE button,
 *                   WATCH REPLAY, live only when a telemetry replay exists.
 *          Heroes — every hero the account has played (folded over ALL the fetched runs, not just the 25
 *          banners) as a PORTRAIT GRID (owner 2026-09-20): each hero in the game's circular frame with its name
 *          and "N games played", Top 4 %, average placement and Net MMR on the card, sortable by games played /
 *          average placement / Net MMR. No hover panel (owner 2026-10-23); CLICKING a hero opens Match History
 *          filtered to that hero's games (a removable hero chip + Back to Heroes). No per-hero rows.
 *          Practice (owner ask 2026-09-27: "add practice games as a tab in the career as well so players can see
 *          practice games they played ... the practice bot games should include the bot level"): the career
 *          owner's finished practice games from their own `practice_games` table (`fetchMyPracticeGames`, by
 *          user id; never mixed into the runs above, which stay ladder-only), each the SAME banner as Match
 *          History with the practice options as pills ("Bots · Level N" / "Players", "Unlimited HP" / "Normal
 *          HP") beside the Watch button. WATCH REPLAY (owner 2026-09-27, "okay go ahead and do it") only on a
 *          row that carries a replay (`hasReplay`: games finished after the `replay` column landed); an older
 *          row shows the pills alone, never a dead button. Read the first time the tab is shown for that
 *          player, then kept while the page stays open.
 *          Only this column scrolls; the side columns stay put. All three columns share one header row
 *          (`.cv2-colhead`), so their panels start level.
 *  RIGHT   Seasonal Ranked — the MEDAL RANK as the shared `RankBar` (crest, bar, points, name; the scalar as a
 *          caption), for your own profile AND for a viewed player (their rank rides in on `careerOf.rank` from
 *          the entry point, or is fetched here by user id; owner 2026-09-21) — the bare number only when no
 *          rank can be sourced — and Performance Trends: MMR · Avg Placement · Win Rate · Avg APM as inline-SVG
 *          lines over a 7 / 30 / 90-day or All-time window (owner ask 2026-09-22). MMR comes FIRST: it sits
 *          right under the crest whose caption prints the same scalar, so the eye reads crest → number → line,
 *          and the three rates that explain it follow.
 *
 * A MATCH WIN IS BY PLACEMENT (owner ruling 2026-09-20): top 4 = W, 5th–8th = L (`isMatchWin`). Fights are no
 * longer the unit anywhere on this page — the banner's result, the Heroes grid's record + win rate and the Win
 * Rate trend (the share of placed runs finishing top 4) all read this way.
 *
 * Every number comes from `careerData.ts` (pure, tested). The fetch is cached on the store so reopening
 * paints at once and refreshes behind; a finished run or a career reset bumps `careerVersion` and refetches.
 * Read-only; opened by the title's Career button (and by the leaderboard / Recent Games for another player).
 */

/** A ONE-SHOT "open on this tab" intent (the New Rewards popup's "See all in Career"). Every other arrival opens on Match
 *  History, the leftmost tab (owner 2026-11-08, R-PH-TAB-DEFAULT-01: "the left most option should be the default"). */
export const CAREER_OPEN_TAB_KEY = 'ascent.career.openTab';
/** `trends` is a tab only on the party home shell (the old page keeps Performance Trends in its right column). */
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

/**
 * SKINS on a Career page (2026-09-28). Whose page it is decides the toggle: YOUR page shows your skins as recorded
 * (never filtered: "this is an opponent toggle only"); SOMEONE ELSE's shows theirs through "Show opponent skins".
 * `loadout` is the page owner's CURRENT loadout (the favourite-hero portrait + the hero tiles); a match row always
 * shows the skins RECORDED on that run's board, never the current loadout.
 */
const CareerSkinContext = createContext<{ own: boolean; loadout: RunCosmeticSnapshot | null }>({ own: true, loadout: null });
function useCareerSkins(snapshot: RunCosmeticSnapshot | null | undefined): RunCosmeticSnapshot | null {
  const { own } = useContext(CareerSkinContext);
  const show = useShowOpponentCosmetics();
  return own ? snapshot ?? null : opponentSkins(show, snapshot);
}

/** The in-run hero frame, re-seated: the same `.hero > .f > img.heroimg` markup StatusBar renders (so the
 *  ring, disc and portrait rules are shared), scoped under `.cv2-heroframe` which only undoes the tray's
 *  transforms. `small` is the match-row portrait. `skins` = the skins to paint it with (see CareerSkinContext). */
function HeroFrame({ heroId, small, skins }: { heroId: string; small?: boolean; skins?: RunCosmeticSnapshot | null }) {
  const shown = useCareerSkins(skins);
  const art = heroPortrait(heroId, shown);
  const name = heroId ? getHero(heroId).name : '';
  // The portrait frame in the same snapshot (owner 2026-10-01: a match row the frame RECORDED on that run, the page
  // portrait the owner's current one), through the page's own/opponent rule; none = the tuner's ring, where your own
  // Career wears YOUR frame and someone else's Career wears the opponents' frame.
  return <HeroPortraitRing art={art} alt={name} small={small} side={useContext(CareerSkinContext).own ? 'self' : 'opp'} frameId={frameIdOf(shown)} />;
}

/** THE PLAYER'S PORTRAIT on their Career (owner 2026-10-16: "the chosen profile art should be displayed"): their
 *  CHOSEN profile picture in their frame, your own always, someone else's through "Show opponent cosmetics". With no
 *  chosen picture (or before the profiles.avatar migration) the favourite hero stands in, as before. */
function ProfilePortrait({ avatar, heroId, loadout }: { avatar: string | null | undefined; heroId: string; loadout: RunCosmeticSnapshot | null | undefined }) {
  const { own } = useContext(CareerSkinContext);
  const showOpp = useShowOpponentCosmetics();
  const shown = useCareerSkins(loadout);
  const pic = avatar && (own || showOpp) ? avatarSrc(avatar) : undefined;
  if (!pic) return <HeroFrame heroId={heroId} skins={loadout} />;
  return <HeroPortraitRing art={pic} alt="Profile picture" side={own ? 'self' : 'opp'} frameId={own ? undefined : frameIdOf(shown)} />;
}

/** The final team: the shared stored-board renderer, wearing the skins RECORDED on this board (an old board has
 *  none: default art), through the page's own/opponent rule. */
function FinalTeam({ board }: { board: BoardSnapshot }) {
  const skins = useCareerSkins(board.cosmetics);
  return <StoredTeam minions={board.minions} skins={skins} />;
}

/** A labelled small-caps stat with a big value — the left column's tiles. */
function StatTile({ label, value, icon, art }: { label: string; value: string; icon?: string; art?: ReactNode }) {
  return (
    <div className="cv2-stat">
      {(art || icon) && <span className="cv2-stat-ico">{art ?? (icon === 'crown' ? <GildedCrown /> : <Icon name={icon!} />)}</span>}
      <span className="cv2-stat-v">{value}</span>
      <span className="cv2-stat-l">{label}</span>
    </div>
  );
}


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

/** A designed whole-page state (loading / offline / signed-out / no backend): an icon, a headline, a line of
 *  help and at most one action — never a bare string. */
function PageState({ icon, title, body, action, busy, className }: {
  icon: string; title: string; body: string; action?: { label: string; onClick: () => void }; busy?: boolean; className?: string;
}) {
  return (
    <div className={`cv2-state${className ? ` ${className}` : ''}`} role={busy ? 'status' : undefined} aria-busy={busy || undefined}>
      <div className={`cv2-state-ico${busy ? ' spin' : ''}`}><Icon name={icon} /></div>
      <div className="cv2-state-title">{title}</div>
      <div className="cv2-state-body">{body}</div>
      {action && <button type="button" className="cv2-btn pressable" onClick={action.onClick}>{action.label}</button>}
    </div>
  );
}

/** One match banner. Memoised (perf 2026-10-09): a trend-window click or a Watch press re-renders the page, never the
 *  25 banners' 175 cards; `onWatch` is the page's stable callback and gets the run back. */
const MatchRow = memo(function MatchRow({ run, focus, busy, unplayable, onWatch }: {
  run: CareerRun; focus: boolean; busy: boolean; unplayable: boolean; onWatch: (run: CareerRun) => void;
}) {
  const o = outcomeOf(run.placement);
  const result = matchResultOf(run.placement);
  const when = playedOnText(run.atMs);
  const length = runLengthText(run.durationMs, run.lengthOverCap);
  const watchable = run.replayRowId !== null;
  const hasBoard = !!run.board && run.board.minions.length > 0;
  const runes = run.runes.filter((id) => RUNE_INDEX[id]);
  const runeLive = runeLiveStateOfSnapshot(run.board); // the run's FINAL value of its self-improving runes (R-RUNE-LIVE-TEXT-01)
  const fights = run.wins + run.losses + run.draws;
  // THE LOBBY PICKER (owner 2026-10-16): whose board the big board shows; yours by default.
  const { own } = useContext(CareerSkinContext);
  // A run not read in full yet (P1.3: the match details arrive when the game is opened) holds an empty slot, never
  // "no details", which would be wrong for a second.
  const lp = useLobbyParts(run.match, own, run.detailed ? <div className="cv2-lobby-none">{NO_DETAILS_TEXT}</div> : <div className="cv2-lobby-none" aria-busy="true" />);
  // THE GAME CARD (GameCard.tsx, 2026-10-16): the placement once, the hero + record, the board strip, runes and actions
  // at the side, and one quiet meta line. The match WIN / LOSS (top 4 or not) is the card's band colour now.
  return (
    <GameCard
      place={run.placement}
      label={result.cls === 'none' ? 'No placement recorded' : `${o.label === 'VICTORY' ? 'Victory' : o.label.toLowerCase()}, match ${result.label.toLowerCase()}`}
      resultClass={`cv2-verdict ${o.cls}`}
      className={`cv2-row gc-detail ${o.cls}${focus ? ' focus' : ''}`}
      rootProps={{ 'aria-label': `${run.heroId ? getHero(run.heroId).name : 'Run'}: ${o.label}` }}
      hero={<HeroFrame heroId={run.heroId} small skins={run.board?.cosmetics} />}
      title={<span className="cv2-row-heroname">{run.heroId ? getHero(run.heroId).name : '-'}</span>}
      record={fights > 0 ? (
        <span className="cv2-row-fights" aria-label={`Fights: ${run.wins} won, ${run.losses} lost${run.draws ? `, ${run.draws} drawn` : ''}`}>{recordText(run)}</span>
      ) : undefined}
      rank={run.rank != null ? <GameRank divisionIndex={run.rank} /> : undefined}
      lobby={lp.lobby}
      boardKey={lp.boardKey}
      board={lp.seat ? <SeatBoard seat={lp.seat} own={own} /> : <div className="cv2-row-team">{hasBoard ? <FinalTeam board={run.board!} /> : <div className="cv2-row-none">No final team recorded for this run.</div>}</div>}
      runes={lp.seat ? <SeatRuneRow seat={lp.seat} /> : runes.length > 0
        ? <div className="cv2-runes" aria-label="Runes picked this run">{runes.map((id, i) => <RuneEmblem runeId={id} live={runeLive} key={`${id}#${i}`} />)}</div>
        : <div className="cv2-row-none cv2-norunes">No runes recorded</div>}
      actions={<>
        <button
          type="button"
          className="cv2-btn cv2-watch pressable"
          disabled={!watchable || busy || unplayable}
          onClick={() => onWatch(run)}
          aria-label={watchable ? 'Watch this run’s replay' : 'No replay stored for this run'}
        >
          <ReplayEye />{busy ? 'Loading…' : unplayable ? 'No replay' : 'Replay'}
        </button>
      </>}
      meta={<div className="cv2-row-meta">
        <span className="cv2-meta"><span className="cv2-meta-l">Played</span><span className="cv2-meta-v cv2-row-when">{when || '-'}</span></span>
        <span className="cv2-meta"><span className="cv2-meta-l">Length</span><span className="cv2-meta-v cv2-row-length">{length}</span></span>
        {run.wave > 0 && <span className="cv2-meta"><span className="cv2-meta-l">Rounds</span><span className="cv2-meta-v cv2-row-rounds">{run.wave}</span></span>}
        <span className="cv2-meta"><span className="cv2-meta-l">Gold spent</span><span className="cv2-meta-v cv2-row-gold-v">{run.goldSpent === null ? '-' : run.goldSpent}</span></span>
        {/* The RATING CHANGE the run settled (green up, red down); nothing when it carries none. */}
        {run.ratingDelta != null && run.ratingDelta !== 0 && (
          <span className="cv2-meta"><span className="cv2-meta-l">Rating</span><span className={`cv2-meta-v cv2-row-delta ${run.ratingDelta > 0 ? 'up' : 'down'}`}>{run.ratingDelta > 0 ? `+${run.ratingDelta}` : `${run.ratingDelta}`}</span></span>
        )}
        {/* LOBBY STRENGTH (owner 2026-09-22), hidden for now behind SHOW_LOBBY_STRENGTH (owner 2026-09-30). */}
        {SHOW_LOBBY_STRENGTH && run.lobbyStrength && (
          <span className="cv2-meta"><span className="cv2-meta-l">Lobby</span><span className="cv2-meta-v cv2-row-lobby" aria-label={`Lobby strength ${run.lobbyStrength.value} percent`}>{strengthText(run.lobbyStrength)}</span></span>
        )}
        {/* BOARD STRENGTH (R-LOBBY-09): the run's percentile, frozen when it ended; nothing when it was not scored. */}
        {run.boardStrength != null && (
          <span className="cv2-meta gtip" data-tip={GAME_STRENGTH_TIP}><span className="cv2-meta-l">{GAME_STRENGTH_LABEL}</span><span className="cv2-meta-v cv2-row-bstrength" aria-label={`${GAME_STRENGTH_LABEL} ${run.boardStrength} out of 100`}>{run.boardStrength}</span></span>
        )}
      </div>}
      extra={lp.extra}
    />
  );
});

/** "Bots · Level 5" / "Players": the practice row's opponents pill. */
export function practiceOpponentsPill(cfg: PracticeGameConfig): string {
  return cfg.opponents === 'bots' ? `Bots · Level ${cfg.botDifficulty}` : 'Players';
}
/** "Unlimited HP" / "Normal HP": the practice row's health pill. */
export function practiceHealthPill(cfg: PracticeGameConfig): string {
  return cfg.health === 'normal' ? 'Normal HP' : 'Unlimited HP';
}

/** One practice banner (owner ask 2026-09-27): Match History's banner (hero + match result by placement + the
 *  fight record, the outcome block with date / length / rounds, the final team, the runes) with the practice
 *  options as pills, and WATCH REPLAY only when the row carries a replay (no disabled placeholder otherwise). */
function PracticeRow({ game, busy, unplayable, onWatch }: { game: PracticeGameRow; busy: boolean; unplayable: boolean; onWatch: () => void }) {
  const o = outcomeOf(game.placement);
  const result = matchResultOf(game.placement);
  const atMs = game.createdAt ? Date.parse(game.createdAt) : NaN;
  const when = playedOnText(atMs);
  const hasBoard = !!game.board && game.board.minions.length > 0;
  const runes = game.runes.filter((id) => RUNE_INDEX[id]);
  const runeLive = runeLiveStateOfSnapshot(game.board); // the game's FINAL value of its self-improving runes (R-RUNE-LIVE-TEXT-01)
  const rec = game.record;
  const fights = rec ? rec.wins + rec.losses + rec.draws : 0;
  const heroName = game.heroId ? getHero(game.heroId).name : '—';
  const cfg = game.practice;
  const { own } = useContext(CareerSkinContext);
  const lp = useLobbyParts(game.match, own, <div className="cv2-lobby-none">{NO_DETAILS_TEXT}</div>);
  return (
    <GameCard
      place={game.placement}
      label={result.cls === 'none' ? 'No placement recorded' : `${o.label === 'VICTORY' ? 'Victory' : o.label.toLowerCase()}, match ${result.label.toLowerCase()}`}
      resultClass={`cv2-verdict ${o.cls}`}
      className={`cv2-row cv2-prow gc-detail ${o.cls}`}
      rootProps={{ 'aria-label': `Practice, ${heroName}: ${o.label}` }}
      hero={<HeroFrame heroId={game.heroId} small skins={game.board?.cosmetics} />}
      title={<span className="cv2-row-heroname">{heroName}</span>}
      record={rec && fights > 0 ? (
        <span className="cv2-row-fights" aria-label={`Fights: ${rec.wins} won, ${rec.losses} lost${rec.draws ? `, ${rec.draws} drawn` : ''}`}>{recordText(rec)}</span>
      ) : undefined}
      lobby={lp.lobby}
      boardKey={lp.boardKey}
      board={lp.seat ? <SeatBoard seat={lp.seat} own={own} /> : <div className="cv2-row-team">{hasBoard ? <FinalTeam board={game.board!} /> : <div className="cv2-row-none">No final team recorded for this game.</div>}</div>}
      runes={lp.seat ? <SeatRuneRow seat={lp.seat} /> : runes.length > 0
        ? <div className="cv2-runes" aria-label="Runes picked this game">{runes.map((id, i) => <RuneEmblem runeId={id} live={runeLive} key={`${id}#${i}`} />)}</div>
        : <div className="cv2-row-none cv2-norunes">No runes recorded</div>}
      actions={<>
        {game.hasReplay && (
          <button
            type="button"
            className="cv2-btn cv2-watch pressable"
            disabled={busy || unplayable}
            onClick={onWatch}
            aria-label="Watch this practice game’s replay"
          >
            <ReplayEye />{busy ? 'Loading…' : unplayable ? 'No replay' : 'Replay'}
          </button>
        )}
      </>}
      meta={<div className="cv2-row-meta">
        <span className="cv2-meta"><span className="cv2-meta-l">Played</span><span className="cv2-meta-v cv2-row-when">{when || '-'}</span></span>
        <span className="cv2-meta"><span className="cv2-meta-l">Length</span><span className="cv2-meta-v cv2-row-length">{runLengthText(game.durationMs, game.lengthOverCap)}</span></span>
        <span className="cv2-meta"><span className="cv2-meta-l">Rounds</span><span className="cv2-meta-v cv2-row-rounds">{game.wave ?? '-'}</span></span>
        {cfg && <span className="cv2-meta cv2-ppills" aria-label="Practice options"><span className={`cv2-ppill${cfg.opponents === 'bots' ? ' bots' : ''}`}><Icon name={cfg.opponents === 'bots' ? 'gear' : 'taunt'} />{practiceOpponentsPill(cfg)}</span><span className="cv2-ppill"><Icon name="heart" />{practiceHealthPill(cfg)}</span></span>}
      </div>}
      extra={lp.extra}
    />
  );
}

/** One hero on the Heroes tab (owner 2026-09-20): the portrait in the game's circular frame, the name, "N games played"
 *  and the headline numbers (Top 4 %, average placement, Net MMR). No hover panel any more (owner 2026-10-23: "the
 *  mouseover tooltip here is pretty ugly and redundant info"): CLICKING (or Enter / Space, or a tap) opens Match History
 *  filtered to this hero's games so they can be watched back. Memoised: `onPick` is the page's stable callback. */
const HeroTile = memo(function HeroTile({ h, onPick }: { h: HeroCareer; onPick: (heroId: string) => void }) {
  const name = getHero(h.heroId).name;
  const careerLoadout = useContext(CareerSkinContext).loadout;
  const games = `${h.runs} game${h.runs === 1 ? '' : 's'} played`;
  const net = h.ratedGames > 0 ? h.netMmr : null;
  const netText = net === null ? '-' : net > 0 ? `+${net}` : `${net}`;
  return (
    <div
      className="cv2-hcard"
      role="button"
      tabIndex={0}
      aria-label={`${name}: ${games}. Show ${name} games`}
      onClick={() => onPick(h.heroId)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        onPick(h.heroId);
      }}
    >
      <HeroFrame heroId={h.heroId} skins={careerLoadout} />
      <div className="cv2-hcard-name">{name}</div>
      <div className="cv2-hcard-games">{games}</div>
      <div className="cv2-hcard-stats" aria-hidden="true">
        <span className="cv2-hcard-stat"><b>{h.winRate === null ? '-' : `${h.winRate}%`}</b>Top 4</span>
        <span className="cv2-hcard-stat"><b>{h.avgPlacement === null ? '-' : h.avgPlacement}</b>Avg</span>
        <span className="cv2-hcard-stat cv2-hcard-net"><b className={net === null || net === 0 ? undefined : `cv2-row-delta ${net > 0 ? 'up' : 'down'}`}>{netText}</b>Net MMR</span>
      </div>
    </div>
  );
});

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
  // It opens on the season being played, until a pick; the old layout has no picks, so it counts every game. A game opened
  // from Recent Games that the season does not hold opens Lifetime, so the game that was asked for is there.
  const shell = usePartyHome() && !!PhCareer;
  const [pickedScope, setScope] = useState<CareerScope | null>(null);
  const scope = useMemo((): CareerScope => {
    if (pickedScope) return pickedScope;
    if (!shell) return EVERY_GAME;
    const now = currentScope();
    const asked = allRuns && viewing?.focus ? allRuns[focusIndexOf(allRuns, viewing.focus)] : undefined;
    return asked && !inScope(asked.setId, now) ? EVERY_GAME : now;
  }, [pickedScope, shell, allRuns, viewing?.focus]);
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
  const shellViewing = shell && !!careerOf;
  const shownTab: CenterTab = shellViewing ? (viewTab?.userId === careerOf!.userId ? viewTab.tab : careerOf!.tab ?? 'history') : tabPicked;
  const tab: CenterTab = (shownTab === 'achievements' && !achievementsOn) || (shownTab === 'trends' && !shell) ? 'history' : shownTab;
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
  // PRACTICE tab rows, per career owner (`rows: null` = the read failed; no entry for this player = not read yet).
  const [practice, setPractice] = useState<{ userId: string; rows: PracticeGameRow[] | null } | null>(null);
  const [practiceTick, setPracticeTick] = useState(0); // the Practice tab's Retry
  const [watchingPractice, setWatchingPractice] = useState<number | null>(null); // practice row id whose replay is loading
  const [noPracticeReplay, setNoPracticeReplay] = useState<number | null>(null); // practice row id whose payload came back unplayable

  useEffect(() => {
    setLoadStalled(false);
    if (!show || !shell || runs !== undefined) return undefined;
    const t = window.setTimeout(() => setLoadStalled(true), CAREER_STALL_MS);
    return () => window.clearTimeout(t);
  }, [show, shell, runs === undefined, fetchTick]);

  // The shell reads the achievements with the page, so the tab has them when it is opened.
  useEffect(() => {
    if (show && shell && achievementsOn && userId && remoteEnabled()) warmAchievements(userId, !viewing);
  }, [show, shell, achievementsOn, userId, viewing]);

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
      if (rows && shell && userId) putSocial(`career:runs:${userId}`, rows);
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
  const practiceKey = shell && show && tab === 'practice' && userId && remoteEnabled() ? `career:practice:${userId}` : null;
  const readPractice = (): Promise<PracticeGameRow[] | null> => fetchMyPracticeGames(userId, MATCH_ROWS).then((rows) => rows ?? peekSocial<PracticeGameRow[] | null>(practiceKey ?? '')?.data ?? null);
  const practiceSeen = useSocial<PracticeGameRow[] | null>(practiceKey, readPractice);
  const allPractice = shell ? practiceSeen : practice && practice.userId === userId ? practice.rows : undefined;
  const scoped = scope.season !== EVERY || scope.place !== EVERY;
  const practiceRows = useMemo(() => (allPractice && scoped ? allPractice.filter((g) => inScope(boardSetId(g.board), scope)) : allPractice), [allPractice, scoped, scope]);
  useEffect(() => {
    if (!show) { setPractice(null); return; }
    if (shell || tab !== 'practice' || !userId || !remoteEnabled() || practiceRows !== undefined) return;
    let live = true;
    const who = userId;
    void fetchMyPracticeGames(who, MATCH_ROWS).then((rows) => { if (live) setPractice({ userId: who, rows }); });
    return () => { live = false; };
  }, [show, tab, userId, practiceRows, practiceTick]);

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
    // The shell keeps what it has read: a game opened before paints in full on a return visit.
    if (!show) { setHeroFilter(null); if (!shell) { setHeroDetail({}); heroAsked.current.clear(); runReads.current.clear(); } return; }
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
  const headerTitleRarity = cosmeticOf(accountProgression?.equippedTitleId ?? null)?.rarity ?? null;
  // A hero title's master version wears the master look (owner pick 2026-10-28), a themed (secret) title its theme (2026-11-20).
  const headerTitleMaster = hasTitlePlate(accountProgression?.equippedTitleId ?? null);

  // SKINS: whose page this is, and the page owner's CURRENT loadout (public, read with their progression). Memoised
  // (perf 2026-10-09) so the context value is stable and the memoised banners below skip unrelated re-renders.
  const pageLoadout = accountProgression?.loadout ?? null;
  const careerSkins = useMemo(() => ({ own: !viewing, loadout: pageLoadout }), [viewing, pageLoadout]);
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
    if (shellViewing) setViewTab({ userId: careerOf!.userId, tab: 'history' });
    else setTab('history');
  }, [shellViewing, careerOf]);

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
  const pickTab = (t: CenterTab): void => { if (t === tab) return; if (t !== 'history') setHeroFilter(null); if (shellViewing) setViewTab({ userId: careerOf!.userId, tab: t }); else setTab(t); };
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
          when: playedOnText(r.atMs) || undefined, rank: r.rank, delta: r.ratingDelta ?? null, art: heroThumb(heroPortrait(r.heroId, gameSkins(r.board?.cosmetics))),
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

  /** The Practice tab's list + detail (LAYOUT B, GameSplit.tsx); built once, shown by either layout. */
  const practiceSplit = (practiceRows: PracticeGameRow[]): JSX.Element => {
    // LAYOUT B (owner 2026-10-16): the compact list + the selected practice game in full (GameSplit.tsx).
    const keyed = practiceRows.map((g, i) => ({ g, key: `p${g.rowId ?? `${g.createdAt ?? ''}-${i}`}` }));
    const sel = keyed.find((k) => k.key === pickedPractice) ?? keyed[0]!;
    const items: GameListItem[] = keyed.map(({ g, key }) => {
      const name = g.heroId ? getHero(g.heroId).name : '-';
      const rec = g.record && g.record.wins + g.record.losses + g.record.draws > 0 ? recordText(g.record) : undefined;
      return {
        key, place: g.placement, title: name, sub: rec, when: playedOnText(g.createdAt ? Date.parse(g.createdAt) : NaN) || undefined,
        label: `${placeText(g.placement)}, ${name}`,
        portrait: <HeroFrame heroId={g.heroId} small skins={g.board?.cosmetics} />,
      };
    });
    return (
      <GameSplit
        className="cv2-split" items={items} selected={sel.key} onPick={setPickedPractice} label="Practice games"
        detail={(
          <PracticeRow
            game={sel.g}
            busy={watchingPractice !== null && watchingPractice === sel.g.rowId}
            unplayable={noPracticeReplay !== null && noPracticeReplay === sel.g.rowId}
            onWatch={() => watchPractice(sel.g)}
          />
        )}
      />
    );
  };

  /** Match History's list + detail (LAYOUT B, GameSplit.tsx); built once, shown by either layout. */
  const historySplit = (): JSX.Element => {
    // LAYOUT B (owner 2026-10-16: "maybe even do something like that for career"): the compact list + the
    // selected run in full (GameSplit.tsx, shared with Recent Games). A Recent Games open lands on its run.
    const keyed = matchRows.map((run, i) => ({ run, i, key: `r${run.id ?? i}` }));
    const focusAt = heroFilter ? -1 : focusIndex; // a Recent Games focus indexes the unfiltered list
    const sel = keyed.find((k) => k.key === pickedRun) ?? keyed[focusAt >= 0 ? focusAt : 0]!;
    const items: GameListItem[] = keyed.map(({ run, key }) => {
      const name = run.heroId ? getHero(run.heroId).name : '-';
      const fights = run.wins + run.losses + run.draws;
      return {
        key, place: run.placement, title: name, sub: fights > 0 ? recordText(run) : undefined, when: playedOnText(run.atMs) || undefined,
        delta: run.ratingDelta ?? null, rank: run.rank,
        label: `${placeText(run.placement)}, ${name}${run.rank != null ? `, played at ${rankLabel(run.rank)}` : ''}`,
        portrait: <HeroFrame heroId={run.heroId} small skins={run.board?.cosmetics} />,
      };
    });
    return (
      <GameSplit
        className="cv2-split" items={items} selected={sel.key} onPick={setPickedRun} label="Match history"
        detail={(
          <MatchRow
            run={sel.run}
            focus={sel.i === focusAt}
            busy={watching !== null && watching === sel.run.id}
            unplayable={noReplay !== null && noReplay === sel.run.id}
            onWatch={onWatchRun}
          />
        )}
      />
    );
  };

  // THE PARTY HOME's APP SHELL (DEV switch, off by default): the same data and handlers, laid out by PhCareer.
  if (shell && PhCareer) {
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
      <CareerSkinContext.Provider value={careerSkins}>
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
                <TrendsBody
                  runs={runs ?? []} window_={window_} nowMs={trendNow} live={trends.mmr.avg} own={own} allBig
                  art={(id) => heroThumb(heroPortrait(id, shownLoadout))}
                  // A recent game opens in Match History, selected (every hero shown).
                  onOpenRun={(id) => { sfx.pulse(); setHeroFilter(null); setPickedRun(`r${id}`); pickTab('history'); }}
                  onWindow={(d) => { if (window_ !== d) { sfx.pulse(); setWindow(d); } }}
                />
              ) : null,
            }}
            practice={{ state: practiceState, view: practiceState || tab !== 'practice' || practiceRows === undefined ? null : practiceView(practiceRows!) }}
            achievements={tab === 'achievements' && userId ? <AchievementsTab userId={userId} own={own} ownerName={shownName} shell /> : null}
          />
        </Suspense>
      </CareerSkinContext.Provider>
    );
  }

  let body: JSX.Element;
  if (!remoteEnabled()) {
    body = <PageState icon="warn" title="Career unavailable" body="This build has no backend configured, so there is no server record to show." />;
  } else if (!userId) {
    body = (
      <PageState
        icon="taunt"
        title="Sign in to see your career"
        body="Your runs, placements and Rating live on your account, so they follow you between devices."
        action={{ label: 'Sign in', onClick: () => { sfx.pulse(); openAccountPanel(); } }}
        className="cv2-signin"
      />
    );
  } else if (runs === undefined) {
    body = <PageState icon="refresh" title="Loading your career" body="Fetching your recent runs from the server…" busy />;
  } else if (runs === null) {
    body = (
      <PageState
        icon="warn"
        title="Couldn’t reach the server"
        body="Your career is stored on your account. Check your connection and try again."
        action={{ label: 'Retry', onClick: () => { sfx.pulse(); setFetchTick((t) => t + 1); } }}
        className="cv2-signin"
      />
    );
  } else {
    body = (
      <div className="cv2-cols">
        {/* LEFT — most-played hero + the five tiles */}
        <aside className="cv2-col cv2-leftcol">
          <div className="cv2-colhead"><div className="cv2-sec"><Icon name="crown" />Career Stats</div></div>
          <div className="cv2-panel cv2-left">
            {/* THE PLAYER'S PORTRAIT (owner 2026-10-16): their chosen profile picture, the favourite hero as a small
                line under it (it was the portrait before; owner 2026-09-28 asked for it to be clearly labelled). */}
            {/* WHO THIS IS (owner 2026-10-16: "the player's selected portrait ... a bit bigger so it's more obvious"): the
                chosen profile picture in its frame (the favourite hero only when none was chosen), the account level on
                the ring, the name, and the favourite hero as a small line. */}
            <div className="cv2-idport">
              <ProfilePortrait avatar={viewing ? (viewing.avatar ?? (viewedRank?.userId === viewing.userId ? viewedRank.avatar : null)) : playerAvatar} heroId={heroId} loadout={accountProgression?.loadout} />
              {accountProgression && <span className="acctxp-level cv2-idlv" aria-label={`Level ${levelProgress(accountProgression.accountXp).level}`}><span className="acctxp-level-l">Lv</span>{levelProgress(accountProgression.accountXp).level}</span>}
            </div>
            <div className="cv2-favline">
              <span className="cv2-idname">{shownName}</span>
              <span className="cv2-idfav"><span className="cv2-favlabel">Favorite hero</span> <span className="cv2-heroname">{heroName}</span></span>
            </div>
            {/* ACCOUNT LEVEL (owner ask 2026-09-28: "move the account level to under the character portrait so it's
                not on top of ranked"): under the portrait block, above the stat tiles; Seasonal Ranked leads the right. */}
            {accountProgression && <AccountLevelCard profile={accountProgression} own={!viewing} />}
            <div className="cv2-tiles">
              <StatTile icon="crown" label="1st Place Wins" value={String(aggregates.firsts)} />
              <StatTile art={<MenuMedal name="top4" />} label="Top 4 Finish" value={aggregates.top4Pct === null ? '—' : `${aggregates.top4Pct}%`} />
              {/* LOSSES (owner ask 2026-09-21): the bottom-4 finishes, as a count beside the Top 4 rate. */}
              <StatTile art={<MenuMedal name="losses" />} label="Losses" value={String(aggregates.losses)} />
              <StatTile art={<MenuMedal name="avgplacement" />} label="Avg Placement" value={aggregates.avgPlacement === null ? '—' : String(aggregates.avgPlacement)} />
              {/* The favourite tribe wears its own painted medallion (owner art 2026-11-03); no tribe / Neutral keeps the paw. */}
              <StatTile icon="paw" art={hasTribeMedal(aggregates.favoriteTribe) ? <TribeMedal tribe={aggregates.favoriteTribe} /> : undefined} label="Favorite Tribe" value={aggregates.favoriteTribe ? TRIBE_LABEL[aggregates.favoriteTribe] : '—'} />
            </div>
          </div>
        </aside>

        {/* CENTRE — Match History | Heroes (the only column that scrolls) */}
        <section className="cv2-col cv2-center" aria-label={tab === 'heroes' ? 'Heroes' : tab === 'practice' ? 'Practice' : tab === 'achievements' ? 'Achievements' : 'Match History'}>
          <div className="cv2-colhead cv2-center-head">
            <div className="cv2-tabs" role="tablist" aria-label="Career view">
              <button type="button" role="tab" className={`cv2-tab${tab === 'history' ? ' on' : ''}`} aria-selected={tab === 'history'} onClick={() => pickTab('history')}>
                <MenuMedal name="patchnotes" className="tabmedal" />Match History
              </button>
              <button type="button" role="tab" className={`cv2-tab${tab === 'heroes' ? ' on' : ''}`} aria-selected={tab === 'heroes'} onClick={() => pickTab('heroes')}>
                <MenuMedal name="heroes" className="tabmedal" />Heroes
              </button>
              <button type="button" role="tab" className={`cv2-tab${tab === 'practice' ? ' on' : ''}`} aria-selected={tab === 'practice'} onClick={() => pickTab('practice')}>
                <MenuMedal name="equip" className="tabmedal" />Practice
              </button>
              {achievementsOn && (
                <button type="button" role="tab" className={`cv2-tab${tab === 'achievements' ? ' on' : ''}`} aria-selected={tab === 'achievements'} onClick={() => pickTab('achievements')}>
                  <MenuMedal name="avenge" className="tabmedal" />Achievements
                </button>
              )}
            </div>
            <span className="cv2-sec-sub">
              {tab === 'achievements'
                ? ''
                : tab === 'heroes'
                ? (heroes.length ? `${heroes.length} hero${heroes.length === 1 ? '' : 'es'} played` : '')
                : tab === 'practice'
                ? (practiceRows?.length ? `Last ${practiceRows.length} practice game${practiceRows.length === 1 ? '' : 's'}` : '')
                : heroFilter
                ? `${matchRows.length} ${filterName} game${matchRows.length === 1 ? '' : 's'}`
                : (matchRows.length ? `Last ${matchRows.length} run${matchRows.length === 1 ? '' : 's'}` : '')}
            </span>
          </div>
          {tab === 'achievements' && userId ? (
            <div className="cv2-list cv2-achlist" role="tabpanel">
              <AchievementsTab userId={userId} own={!viewing} ownerName={shownName} />
            </div>
          ) : tab === 'practice' ? (
            <div className="cv2-list cv2-practicelist" role="tabpanel">
              {practiceRows === undefined ? (
                <div className="cv2-panel cv2-none" role="status" aria-busy="true">
                  <div className="cv2-state-ico spin"><Icon name="refresh" /></div>
                  <div className="cv2-state-title">Loading practice games</div>
                  <div className="cv2-state-body">Fetching finished practice games from the server…</div>
                </div>
              ) : practiceRows === null ? (
                <div className="cv2-panel cv2-none">
                  <div className="cv2-state-ico"><Icon name="warn" /></div>
                  <div className="cv2-state-title">Couldn’t reach the server</div>
                  <div className="cv2-state-body">Check your connection and try again.</div>
                  <button type="button" className="cv2-btn pressable" onClick={() => { sfx.pulse(); setPractice(null); setPracticeTick((t) => t + 1); }}>Retry</button>
                </div>
              ) : practiceRows.length === 0 ? (
                <div className="cv2-panel cv2-none">
                  <div className="cv2-state-ico"><Icon name="target" /></div>
                  <div className="cv2-state-title">No practice games yet</div>
                  <div className="cv2-state-body">{viewing ? `${shownName} hasn’t finished a practice game yet.` : 'Finish a practice game to see it here.'}</div>
                </div>
              ) : practiceSplit(practiceRows)}
            </div>
          ) : tab === 'heroes' ? (
            <div className="cv2-list cv2-herolist" role="tabpanel">
              {heroes.length === 0 ? (
                <div className="cv2-panel cv2-none">
                  <div className="cv2-state-ico"><Icon name="taunt" /></div>
                  <div className="cv2-state-title">No games played yet</div>
                  <div className="cv2-state-body">{viewing ? `${shownName} hasn’t finished a lobby run yet.` : 'Every hero you finish a lobby run with is tallied here.'}</div>
                </div>
              ) : (
                <>
                  <div className="cv2-herosort">
                    <span className="cv2-herosort-l">Sort by</span>
                    <div className="cv2-seg" role="group" aria-label="Sort heroes">
                      {HERO_SORTS.map((k) => (
                        <button
                          type="button"
                          key={k}
                          className={`cv2-seg-btn${heroSort === k ? ' on' : ''}`}
                          aria-pressed={heroSort === k}
                          onClick={() => { if (heroSort !== k) { setHeroSort(k); saveHeroSort(k); } }}
                        >
                          {HERO_SORT_LABEL[k]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="cv2-herogrid" aria-label="Heroes played">
                    {sortedHeroes.map((h) => <HeroTile key={h.heroId} h={h} onPick={onPickHero} />)}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="cv2-list" role="tabpanel">
              {heroFilter && (
                <div className="cv2-herofilter">
                  <span className="cv2-herofilter-l">Showing</span>
                  <button type="button" className="cv2-ppill cv2-herofilter-chip pressable" aria-label={`Show every hero, not just ${filterName}`} onClick={clearHeroFilter}>
                    {filterName}<span className="cv2-herofilter-x" aria-hidden="true">✕</span>
                  </button>
                  <button type="button" className="cv2-btn cv2-btn-sm pressable cv2-herofilter-back" onClick={() => { sfx.pulse(); pickTab('heroes'); }}>Back to Heroes</button>
                </div>
              )}
              {heroFilter && matchRows.length === 0 ? (
                <div className="cv2-panel cv2-none">
                  <div className="cv2-state-ico"><Icon name="taunt" /></div>
                  <div className="cv2-state-title">No {filterName} games yet</div>
                  <div className="cv2-state-body">{viewing ? `${shownName} hasn’t finished a lobby run with ${filterName} yet.` : `Finish a lobby run with ${filterName} and it will appear here.`}</div>
                </div>
              ) : matchRows.length === 0 ? (
                <div className="cv2-panel cv2-none">
                  <div className="cv2-state-ico"><Icon name="sword" /></div>
                  <div className="cv2-state-title">No runs yet</div>
                  <div className="cv2-state-body">{viewing ? `${shownName} hasn’t finished a lobby run yet.` : 'Finish a lobby run and it will appear here, final team and all.'}</div>
                </div>
              ) : historySplit()}
            </div>
          )}
        </section>

        {/* RIGHT — Seasonal Ranked + Performance Trends */}
        <aside className="cv2-col cv2-right">
          <div className="cv2-colhead"><div className="cv2-sec"><Icon name="star" />{RANK_SEASON_NAME}</div></div>
          <RankCard position={rank ?? null}>
            {rankPending ? (
              <div className="cv2-rank-wait" aria-busy="true" aria-label="Loading rank" />
            ) : (
              <div className="cv2-mmr">
                <span className="cv2-mmr-v">{mmr}</span>
                <span className="cv2-mmr-l">MMR</span>
              </div>
            )}
          </RankCard>
          {/* RANKED DUOS (owner 2026-10-26, Q5; 2026-10-29): the player's teams as the same rank card, one team at a
              time with arrows, best rank first, above the trends (hidden with none). */}
          <CareerDuosTeams userId={userId ?? null} />
          <div className="cv2-panel cv2-trends">
            <div className="cv2-trends-head">
              <div className="cv2-sec">Performance Trends</div>
              <div className="cv2-seg" role="group" aria-label="Trend window">
                {TREND_WINDOWS.map((d) => (
                  <button
                    type="button"
                    key={d}
                    className={`cv2-seg-btn${window_ === d ? ' on' : ''}`}
                    aria-pressed={window_ === d}
                    onClick={() => { if (window_ !== d) setWindow(d); }}
                  >
                    {trendWindowLabel(d)}
                  </button>
                ))}
              </div>
            </div>
            {/* MMR FIRST (owner ask 2026-09-22): the crest above prints "N MMR" and, with a rated run in the window,
                this headline is that same number — crest → number → line — before the three rates that explain it.
                Raw ratings on a division-snapped axis (`mmrAxisOf`); nothing here animates. */}
            {/* WITH DEPTH (owner 2026-10-16, careerTrends.tsx): one big MMR chart over the medal bands, then placement,
                top 4 rate, APM and games as small multiples with rolling averages and the change vs the period before. */}
            <TrendsBody runs={runs ?? []} window_={window_} nowMs={trendNow} live={trends.mmr.avg} own={!viewing} />
          </div>
        </aside>
      </div>
    );
  }

  return (
    <SidebarHost className="lbpage cv2-page">
      {/* The main menu lives in the left sidebar (owner ask 2026-09-21); since the WS-2 regroup its ASCENT mark
          goes home and the rail itself replaces Back (a Career opened from the Leaderboard: the Leaderboard plaque). */}
      <MenuSidebar current="career" />
      <div className="lbtopbar">
        {/* THE NAME HEADER (owner ask 2026-09-28: "the player's name and title should be at the top of the career
            page and more obvious ... dont push everything down much at all"): a small "Career" kicker, then the
            player's name large with the equipped title beside it in its rarity colour. Same for someone else's page. */}
        <div className="lbtitle cv2-namehead">
          <MenuMedal name="career" />
          <div className="cv2-namehead-body">
            <div className="cv2-kicker">{viewing ? 'Career' : 'Your Career'}</div>
            <div className="cv2-nameline">
              <span className="esch disp cv2-name">{shownName}</span>
              {headerTitle && (headerTitleMaster
                ? <TitleBadge id={accountProgression?.equippedTitleId ?? null} className="cv2-titleplate" />
                : <span className={`cv2-titlechip${headerTitleRarity ? ` r-${headerTitleRarity}` : ''}`}>{headerTitle}</span>)}
            </div>
          </div>
        </div>
        {/* ADD FRIEND (owner 2026-10-26, R-FRIENDS-01): on another player's Career, where a Leaderboard row, a Recent Games
            row and a match's players lead. Hidden on your own page, for a guest, and on a blocked player. */}
        {viewing && <AddFriendButton userId={viewing.userId} />}
      </div>
      <CareerSkinContext.Provider value={careerSkins}>
        <div className="lbscroll cv2-body">{body}</div>
      </CareerSkinContext.Provider>
    </SidebarHost>
  );
}
