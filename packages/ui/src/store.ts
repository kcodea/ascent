import { noteShopActionOrigin, shopKeywordOrigin } from './fx/keywordOrigin';
import { noteShopAction } from './fx/actionPressure';
import { KEYWORD_BEAMS } from './fx/keywordBeam';
import { clearWardSnaps } from './fx/wardSnapLive';
import { canPlayDefs } from './fx/playDef';
import { getDef } from './fx/fxDefs';
import { create } from 'zustand';
import { loadFpsCap, saveFpsCap } from './fpsCap';
import { CARD_INDEX, activeSet, gauntletStage, type SetId } from '@game/content';
import { type CombatOdds, HEROES, playableHeroes, practiceHeroChoiceIds, rollHeroReroll, applyHeroReroll, type HeroReroll, runTribesForSeed, OPPONENT_POOL, OPPONENT_POOL_DATA, registerOpponents, createRun, deserialize, initialProfile, resolveServerRank, adoptServerRank, legacyRatingChangeOf, type RankResult, type RankedProfile, isPlayerAction, missingCardIds, parseQaScenario, reconstructRunTelemetry, recordTelemetryAction, ancientTelemetryOf, offerTelemetryOf, emptyTelemetryLog, lobbyRunTelemetry, currentRegime, rankAtStartForTelemetry, telemetrySourceOf, setIdOf, type TelemetryLog, beginDerive, observeAction, finishDerive, progressionFactsOf, type DeriveState, reduce, reduceWithPresentation, serialize, snapshotBoard, type Action, type BoardSnapshot, type PlayerProfile, type RatingChange, type Replay, type RunMode, type RunState, combatFrameOf, eotRecordOf, type EotRecord, deltaShopFrameOf, shopFrameOf, runRecord, type DragPath, type ReplayFrame, type ReplayV2, type ReplayStream, type ShopView, appendInspectEvent, type InspectEvent, type InspectSnapshot, createLobbyRun, DEFAULT_HERO_ID, enableAncients, ancientsSetSupported, ancientSnapshotOf, createTutorialRun, createCourseRun, type TutorialCourse, type PracticeConfig, type BotLevel, DEFAULT_PRACTICE_CONFIG, normalizeBotDifficulty, normalizePracticeTribes, practiceRunTribes, practiceSetOf, isPracticeDevSetRun, warmLobbySeatStep, prepareActionWithPresentation, type PreparedPresentationAction, resetLobbyDrivers, lobbySeatRuns, lobbyHybridRecordings, runKeyOfRun, parseLobbySeatRecordings, restoreLobbySeatRecordings, lobbyStandIns, type LobbySeatRecordings, fightRowsOf, opponentFightKeys, type LobbyStrength, type FightRow, buildMatchDetails, type MatchDetails, lobbyPoolTelemetryOf, lobbyIsUnrated, createGauntletRun, gauntletOutcome, makeGodModeRun, godPracticeConfig, GOD_MODE_MAX_ROUNDS, GOD_MODE_GOLD, createLobbyTable, lobbyTableHeroes, rankedHeroOffer, freeRankedHeroes, type RunLobby, trialById, UNRANKED_OPEN, lobbyIsUnranked, recordsBoards, lobbyQueueOf } from '@game/sim';
import type { PresentationBatch } from '@game/core';
import { combatTimelineFrom } from './choreographer/combatTimeline';
import type { RuneLockInCard } from './RuneLockIn';
import { setCombatDraftProvider, setCombatLiveProvider } from './choreographer/combatHolds';
import type { CompiledTimeline } from './choreographer/timelineTypes';
import type { BoardMinion, Tribe } from '@game/core';
/** The sets whose Scene Builder rig offers the Ancients toggle (owner: Set 3 since 2026-09-25, Set 2 added 2026-11-16). */
export function sceneAncientsSet(setId: string | undefined): boolean {
  return ancientsSetSupported(setId); // the release switch's own set rule (R-ANCIENTS-RELEASE-01)
}

/** The player whose Career is being viewed, when it is not your own. This is the leaderboard row verbatim —
 *  `userId` is what the run history is fetched by, and `author` is display-only. */
/** When a Career is opened from a specific game (a Recent Games row), this pins WHICH run to expand + scroll to.
 *  run_telemetry and run_history are written from the same run-end flow, so `createdAt` lines up within seconds
 *  — enough to disambiguate two otherwise-identical runs by nearest time. */
export interface CareerFocus {
  heroId: string;
  wins: number;
  placement: number | null;
  createdAt: string | null;
}

export interface CareerView {
  userId: string;
  author: string;
  rating: number;
  gamesPlayed: number;
  favoriteHero?: string;
  /** MEDAL RANK (owner 2026-09-21): the viewed player's ladder state, handed over by the entry point that
   *  already holds it (a Rankings row, the Recent Games profile fetch) so the Seasonal Ranked card paints
   *  their crest + bar at once. Absent → Career fetches the profile's rank columns by `userId` itself. */
  rank?: RankedProfile;
  /** The viewed player's CHOSEN profile picture (`profiles.avatar`, 2026-10-16), handed over by the entry point. */
  avatar?: string;
  /** Set only when opened from a single game (Recent Games) — the run to auto-expand + scroll to. */
  focus?: CareerFocus;
  /** The page underneath it (still mounted, as it was): the party home shell's Back and Esc return there. */
  from?: 'recent' | 'rankings';
  /** The shell's tab for this open, when it is not Match History (a practice game opens Practice). */
  tab?: 'practice';
}

/** The title screen's view: the main menu, the MODE picker, or the LEARN hub / GAUNTLET stage select inside it. */
export type TitleView = 'menu' | 'modes' | 'learn' | 'gauntlet' | 'versus';
/** Where the menu sidebar can send the player: the title menu / mode picker, or one of the ladder pages. 'friends' is
 *  not a page any more (R-FRIENDS-DOCK-02): it opens the global Friends dock over whatever is on screen. */
export type MenuDest = 'menu' | 'modes' | 'career' | 'rankings' | 'hall' | 'recent' | 'live' | 'collection' | 'settings' | 'patchnotes' | 'friends';
/** Every ladder page closed — the set `goTo` / `openTitle` clear (and the one `startReplay` clears). Settings is a page
 *  like the others since 2026-10-29 (R-ESC-SIDEBAR-01), and so is Patch Notes (R-PATCHNOTES-PAGE-01), so both close
 *  with them. */
export const PAGES_CLOSED = { showCareer: false, careerOf: null, showRankings: false, showLeaderboard: false, showRecentGames: false, showLiveGames: false, showCollection: false, settingsOpen: false, showPatchNotes: false } as const;
/** Is any sidebar page (a ladder page, Collection, Settings or Patch Notes) open? The title skips its paint under one,
 *  and the in-game menu hides its own rail while a page (which carries the rail) is up. */
export const anyPageOpen = (s: Pick<GameStore, 'showCareer' | 'showRankings' | 'showLeaderboard' | 'showRecentGames' | 'showLiveGames' | 'showCollection' | 'settingsOpen' | 'showPatchNotes'>): boolean =>
  s.showCareer || s.showRankings || s.showLeaderboard || s.showRecentGames || s.showLiveGames || s.showCollection || s.settingsOpen || s.showPatchNotes;
/** Is the player IN a game (a run, its hero select, a replay, a watched game) rather than on the menus? This is where
 *  Escape opens the in-game menu (the sidebar over the dimmed game, R-ESC-SIDEBAR-01) instead of the Settings page. */
export const inGameScreen = (s: Pick<GameStore, 'showTitle' | 'practiceSetupOpen'>): boolean => !s.showTitle && !s.practiceSetupOpen;
/** The clock `navHopAt` is stamped with — the reader (`useMountedFromHop`) MUST use the same one. */
export const navClockNow = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

import type { CardView } from './Card';
import type { CareerRun } from './careerData';
import type { CombatBuffDelta } from './runBuffs';
import { dragTraceOf } from './replay/dragTrace';
import { closeCursorWave, resetCursorTrail, sampleCursor, shiftCursorTrail, takeCursorTrail } from './replay/cursorTrace';
import { installStreamRecorder, prependStream, resetStream, takeStream, takeStreamSegments } from './replay/streamRecorder';
import {
  DRAFT_STALE_MS, RESUME_GAP_MS, REPLAY_DRAFT_SCHEMA, draftRunId, firstRecordedWave, lastRecordedTMs,
  mergeDraftChunks, replayDrafts, runRecordsDraft, shiftFrames, shiftInspect, splitIntoChunks, trimToBaseline,
  type ReplayDraftMeta,
} from './replay/replayDraft';

/** Combat quest-objective progress landed so far in the live replay (same shape as `CombatResult.playerQuestTally`
 *  plus a Deathrattle/Echo total). Drives the quest nodes' live-tick. */
export interface CombatQuestDelta {
  attack: number; summonCombat: number; slaughter: number; slaughterKeyword: number; deathrattle: number; friendlyDeath: number; rally: number; summonImp: number;
  attackByTribe: Partial<Record<Tribe, number>>;
  summonCombatByTribe: Partial<Record<Tribe, number>>;
  slaughterByTribe: Partial<Record<Tribe, number>>;
  /** Damage LANDED so far by the player's minions (raw, before Heavy Hand): the `dmg` events whose dealer is a player
   *  body. Albus × Ancient of War prints its hero Pummel progress off it, live (R-REALTIME-01). */
  friendlyDamage?: number;
  /** Clearance stacks gained so far this fight (the player's `questTrigger` events for Frank × Ancient of War's
   *  Avenge), so the power text's banked count ticks mid-fight (R-REALTIME-01). */
  clearanceStacks?: number;
  /** Friendly deaths so far this fight (the player's `death` events, a Rise's first death excluded: the Avenge count),
   *  for Frank × Ancient of War's centre Avenge countdown, live. */
  friendlyDeaths?: number;
  /** Tradesman × Ancient of Death: free Refreshes its Avenge gained so far this fight (`questTrigger` flags), live. */
  freeRefreshes?: number;
  /** Tradesman × Ancient of War: its Rally graft's fires so far this fight (`questTrigger` flags), live. */
  rallyFires?: number;
  /** Darah × Ancient of War: Swap charges its Pummel gained so far this fight (`questTrigger` flags), live. */
  swapCharges?: number;
  /** A capped Ancient pairing's per-combat budget spent so far this fight (`ANCIENT_CAP_SPENT_FLAG`), live. */
  capSpent?: number;
  /** Drakko × Ancient of Bonds: friendly Shout fires so far this fight (`questTrigger` flags), live (R-ANCSYS-04). */
  shoutFires?: number;
  /** Emerald Warden × Ancient of Death: its once-per-turn Avenge paid so far this fight (`questTrigger` flags), live. */
  ewAvengeFired?: number;
  /** Gorun × Ancient of Death: Attack gifts made so far this fight (`questTrigger` flags), live. */
  attackGifts?: number;
  /** Rossler's Handsome: heals fired so far this fight (`questTrigger` flags), live. */
  handsomeFires?: number;
  /** Rossler's Charming: Wards granted so far this fight (`questTrigger` flags), live. */
  charmingFires?: number;
  /** The player's latest `shopSpellTally` this fight (Tobin × Ancient of Fortune); undefined before the first. */
  shopSpellTally?: number;
  /** Every friendly death so far this fight, Rise / Rebirth deaths included (the simulator's Avenge ticks), live. */
  avengeDeaths?: number;
}
import { onPlayed, onTouchdown } from './freeFall';
import { sfx } from './sfx';
import { ancientMeterOverride } from './ancients/ancientsConfig';
import { releaseAllStats } from './fx/statHold';
import { playGenericCastSound } from './fx/spellCastFx';
import { resetMilestoneLatches } from './fx/milestoneBadgeFx';
import { clearAllHandBuffs } from './handBuffFx';
import { clearSpellEdges } from './spellEdge/spellEdgeFx';
import { liveBoardView } from './instView';
import { saveCapturedBoards, saveRunBoards } from './boardLibrary';
import { flushGauntletAccount, isStagePlayable, recordClear, refreshGauntletAccount, settleGauntletClear, type GauntletReward } from './gauntlet/gauntletProgress';
import { installGauntletClearRetryTriggers, type PendingGauntletClear } from './gauntlet/gauntletClearQueue';
import type { GauntletSubmitOutcome } from './gauntlet/gauntletRemote';
import { goldClockOf, goldClockReading, pinMedalAtStart } from './goldClock';
import { type AnnouncedSlice, type AnnouncerEvent, announcedFor, emptyAnnounced, withAnnounced } from './announcerSlice';
import { perfMonitor } from './perfMonitor';
import { rankedEntryPoolGate } from './opponentPool/lobbyPoolGate';
import { finalWinsOf, forgetRoundScores, midGameRoundsOf, queueFinalBoards, queueKnockedOutFinalBoards, queueMidGameOpponents, queueOwnBoard, ownRoundWinsOf, roundScoresSettled, boardStrengthScorer, carriedUploadOf, finalBoardOf, lobbyBandFor, pendingPracticeRank, poolBandFor, seatExclusionsFor, setStrengthHold, shouldScoreRunEnd, STRENGTH_LATE_UPLOAD_WAIT_MS, STRENGTH_RUN_END_WAIT_MS } from './boardStrength';
import { roundSetsVersionOf, strengthRefVersionOf, STRENGTH_REF_LAST_ROUND, normalizePracticeRank, practiceStrengthBand, runStrengthFromScores, type LobbySeatOptions, type StrengthScore } from '@game/sim';
import { liveSetFor, playerPracticeSetOf, withRecordedEmotes } from '@game/sim';
import type { RuneCombatProgress } from '@game/sim';
import { EQUIPMENT_INDEX } from '@game/content';
import { takeShopEmotes } from './emotes/emoteRecording';
import { pushProfileAvatar, backfillProfileAvatar, fetchRankedProfile, remoteEnabled, setPoolBandFallback, setPoolBandProvider, strengthHistogram, runStrengthHistogram, refreshStrengthHistogram, fetchAndRegisterPool, ensureTrialPool, opponentPoolLoader, recordLobbyFights, fetchLobbyStrength, refreshOpponentPoolAndRecords, supabaseAuthProvider, uploadBoards, uploadPlayerProfile, uploadRunHistory, uploadRunTelemetry, uploadVictory, uploadPracticeGame, fetchCareerTotals, claimHandle, flushUploadQueue, supabaseClient } from './remoteBoards';
import { POOL_PATCH_PREFIX } from './opponentPool/poolPatch';
import { practiceGameOf } from './practiceGames';
import { initIdentity, currentIdentity, currentUserId as currentProgressionUserId, type Identity } from './identity';
import { createAccountStartupGate } from './identityGate';
import { createCloudSave, deviceId, loadLease, noteLocalClear, noteLocalSave, runKeyOf, saveProgress, type CloudRow, type CloudRowMeta } from './cloudSave';
import { reportEvent } from './errorReport';
import { supabaseCloudSaveApi } from './cloudSaveRemote';
import { createSettingsSync, installSettingsSyncTriggers } from './settingsSync/settingsSync';
import { supabaseSettingsSyncApi } from './settingsSync/settingsSyncRemote';
import { boolSetting, numberSetting, syncedSettings } from './settingsSync/syncedSettings';
import { noteSettingsApplied } from './settingsSync/settingsSyncEpoch';
import { sessionCloudSaveApi } from './session/sessionCloudSave';
import { sessionGameForRunKey } from './session/sessionRemote';
import { setSessionSeatProvider } from './session/seatProvider';
import { notifyTutorialActions } from './tutorial/actionBus';
import { gateBlocks, notifyGateNudge } from './tutorial/gateBus';
import { beginCourseFresh } from './tutorial/tutorialProfile';
import { buildRunHistoryEntry, clearRunHistory, type RunHistoryEntry } from './runHistory';
import { clearProfile, loadProfile, saveProfile } from './profileStore';
import { ABANDON_PENALTY_ENABLED, rankedAbandonOf, rankedRunIdForFinish } from './rank/ratedRun';
import { RANKED_ENTRY_PLACEMENT, clearRankedEntry, loadRankedEntry, saveRankedEntry, type RankedEntry } from './rank/rankedEntry';
import { enqueuePendingRank, flushPendingRanks, installRankRetryTriggers, rankRequestFor, type PendingRank } from './rank/rankSubmission';
import { TUTORIAL_COURSE_ID, practiceRunId, snapshotForRun, tutorialRunId, withEquippedTitle } from '@game/progression';
import { beginRunProgression, expectRunProgression, flushProgression, installProgression, markRunProgressionUnavailable, mirrorFor, probeProgression, useProgression } from './progression/progressionStore';
import type { RankSubmissionState, RankSubmitOutcome } from './rank/types';
import { loadGuides } from './guides/guidesStore';
import { turnClock } from './turnClock';
import { BUG_REPORT_TX_TOAST, bugReportAvailability, buildBugReportEnvelope, buildClientContext, captureIncidentCapsule, captureMenuCapsule, exportBugReportJson } from './bug-report/bugReportCapture';
import { recordActionEntry } from './bug-report/actionRing';
import { browserIdle, createDeferredWriter } from './idleWork';
import { ACTIVE_HEARTBEAT_MS, createActivePlayClock, documentIsActive } from './activePlayClock';
import { validateBugReportDraft } from './bug-report/bugReportValidation';
import { attemptBugReportUpload, enqueueBugReport, flushBugReportQueue, initBugReportUploads } from './bug-report/bugReportUpload';
import type { BugClientContext, BugIncidentCapsule, BugReportDraft } from './bug-report/bugReportTypes';
import { parseBugScenario } from './bug-report/bugScenario';
import { spectatorTapOn, tapAct, tapEndTurn } from './versus/spectateTap';
import { holdUntilVersusFight, versusAction, versusAfterCommit, versusFreeze, versusLand, versusRefuses } from './versus/versusHooks';
import { localMateAction, localMateAfterCommit, localMateRefuses } from './versus/localMate';
import { HALL_VISIBLE } from './hallFlag';
import { openDockOn } from './friends/dock/dockStore';
import type { CosmeticsTab } from './cosmetics/cosmeticsPending';


// Serve real, buildable boards as enemies: load the COMMITTED opponent pool (`OPPONENT_POOL_DATA`, baked by
// `npm run pool` from seeded bot runs + any imported you/friend board exports) plus this browser's own
// captured boards, once at startup while OPPONENT_POOL is still empty. The headless harnesses + tests don't
// load this module, so they keep their empty-pool procedural baseline. `registerOpponents` drops any board
// referencing a card this build no longer has, so a stale committed/stored board can never crash combat.
// LOCAL BOARDS ARE NOT OPPONENTS (owner call 2026-08-03: "I ONLY want it to be bots or online opponents").
// `loadStoredBoards()` used to be registered here, which meant this browser's own captured runs could be
// seated against you. Now the ONLY player-run source is the shared Supabase pool below; the committed
// `OPPONENT_POOL_DATA` stays as the procedural floor (every board in it is `origin: 'synthetic'`, which
// `playerRunsFrom` already excludes from lobby seats, so it never competes for a player slot).
//
// Local capture still happens — it is the buffer that feeds `uploadBoards` and the export path — it simply
// no longer feeds matchmaking. Consequence, accepted: an OFFLINE lobby has no player seats at all and fills
// entirely with bots, which is the literal shape asked for.
if (OPPONENT_POOL.length === 0) registerOpponents([...OPPONENT_POOL_DATA]);

// Additively fold in the live SHARED pool (Supabase) for this build's version — fetched ONCE at startup (now,
// on the title screen, long before any run faces combat) and kept static for the session like the committed
// pool, so replays stay faithful. Matches by version prefix (`<version>+`) so per-commit SHA churn doesn't hide
// boards. No-ops entirely when no backend is configured; the committed OPPONENT_POOL_DATA is the offline floor.
// ACCOUNTS C1: establish the player's identity FIRST — every upload path refuses to write an unowned row,
// so the session has to exist before a run can finish. Anonymous, so there is no login screen and no
// friction; it persists across reloads, and C2 upgrades it in place to a real account keeping the same
// `user_id`. Never blocks boot: a failure just means this session uploads nothing, exactly as an
// unconfigured backend already behaves.
// ACCOUNTS C1/C2: establish identity first, and seed + subscribe the account mirror. Wired at the bottom of
// this module (after `useGame` exists) — see `initAccounts()`.
// MATCHMAKING BAND (R-LOBBY-09): until the store exists, the stored profile says which band to fetch for.
setPoolBandFallback(() => lobbyBandFor(loadProfile()));
void fetchAndRegisterPool(POOL_PATCH_PREFIX);
// BOARD STRENGTH: the pool's histogram, so a game that ends can freeze its percentile (same startup moment).
void refreshStrengthHistogram();
// (The board win-rate records read that lived here is gone: `board_results` is archived and never read, owner ruling
// 2026-10-28, R-EGRESS-04.)

/** How many heroes the pre-run picker offers (or all of them, if fewer exist). */
const HERO_SELECT_COUNT = 3;

/** A fresh shuffle of hero ids for the picker. UI-level randomness — the hero *choice* is a
 *  meta decision, not part of the seeded run, so Math.random is fine here (and not in the sim). */
function rollHeroChoices(tribes?: readonly Tribe[]): string[] {
  // PLAY mode only: `wip` heroes are unfinished, and `practiceOnly` heroes are finished but pulled for rework
  // (Fi + Coran, owner 2026-08-23). Practice below deliberately uses the wider roster.
  // TRIBE GATE (owner 2026-09-10): the run's tribes are rolled from its seed, and the seed is now rolled BEFORE the
  // hero offer (`pendingSeed`), so a hero whose power needs a tribe the run did not roll (Tiff without Dragons)
  // is never offered. The same seed then creates the run, so the tribes the picker saw are the tribes it gets.
  const ids = playableHeroes(tribes).map((h) => h.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  }
  return ids.slice(0, Math.min(HERO_SELECT_COUNT, ids.length));
}

/**
 * THE HERO RE-ROLL's pool (R-HERO-REROLL-01): the list the OPEN picker's offer was drawn from, so a re-roll can only
 * bring a hero this mode could have offered. Ranked (and any plain lobby) = `playableHeroes` for the pending seed's
 * tribes (the tribe gate: no Foreman Flint without Dwarves); Practice and Gauntlet = the very list their picker shows,
 * which IS their offer, so there is nothing new to draw and the control never appears. Versus is the server's
 * (`rerollVersusHero`) and returns [] here.
 */
export function heroRerollPoolOf(s: Pick<GameStore, 'pendingMode' | 'pendingSeed' | 'practiceDraft'> & { rankedEntry?: RankedEntry | null }): string[] {
  const seed = s.pendingSeed;
  if (seed === undefined || s.pendingMode === 'versus') return [];
  if (s.pendingMode === 'practice') {
    const effective = s.practiceDraft.godMode === true ? godPracticeConfig(s.practiceDraft) : s.practiceDraft;
    return practiceHeroChoiceIds(effective.heroes, practiceRunTribes(seed, effective));
  }
  if (s.pendingMode === 'gauntlet') return practiceHeroChoiceIds('all', tribesForSeed(seed));
  // OPPONENTS FIRST (R-RANKED-OPPONENTS-FIRST-01): a ranked entry's re-roll never lands on a hero its table holds.
  const table = s.pendingMode === 'lobby' && s.rankedEntry?.seed === seed ? s.rankedEntry.table : undefined;
  if (table) return freeRankedHeroes(tribesForSeed(seed), lobbyTableHeroes(table));
  return playableHeroes(tribesForSeed(seed)).map((h) => h.id);
}

const countGolden = (s: RunState): number =>
  [...s.board, ...s.hand].filter((c) => c.golden).length;

/**
 * Drop every piece of per-body FX state the store keeps OUTSIDE React, because the bodies it describes are
 * about to stop existing.
 *
 * Both of these are keyed by minion uid and live in module globals, so nothing unmounts them: a withheld
 * stat delta (`fx/statHold.ts`) and a spell-buff sparkle (`spellBuffFx.ts`) survive any amount of React
 * teardown. uids are reused across runs — `createRun` starts its counter from scratch — so a survivor
 * silently withholds SOMEONE ELSE'S number, and `heldFor` only sweeps on read, which means the wrong number
 * can sit on a badge indefinitely.
 *
 * Called from every point where the set of live bodies is replaced wholesale: the phase flip (recruit board
 * → combat board), and each of the run swaps, which build a fresh `RunState` through `set()` and so never
 * reach the dispatch path at all. The phase check alone missed all of them — and misses the run-to-run case
 * outright, since a new run starting in `recruit` from an old run in `recruit` is no phase change.
 */
function dropBoardFx(): void {
  releaseAllStats();
  clearWardSnaps();
  clearAllHandBuffs();
  clearSpellEdges();
}

/** Fire the sound for a dispatched action (+ a sparkle when a triple just formed).
 *  EXPORTED (2026-09-19) so replay playback fires the SAME mapping when it applies a recorded shop frame —
 *  one table of action → cue, never two (see `replayPlayer.ts`'s `fireFrameSfx`). */
/** How long after a Ruby lands its granted Ward sound plays (ms). */
export const RUBY_WARD_SOUND_DELAY_MS = 220;
export function actionSfx(action: Action, prev: RunState, next: RunState): void {
  // The reducer returns the *same* reference for a rejected action (can't afford, board/hand
  // full, timer up). For the actions a player actively triggers expecting something to happen,
  // play a clear "wrong" buzz instead of the success blip — and skip the success sound.
  if (next === prev) {
    if (action.type === 'buy' || action.type === 'play' || action.type === 'roll' || action.type === 'upgrade') {
      sfx.deny();
    }
    return;
  }
  switch (action.type) {
    case 'buy': sfx.buy(); break;
    case 'play': {
      // A minion landing on the board vs a spell being cast get different sounds (spells get per-spell
      // sounds later). Look up the played card in the pre-dispatch hand.
      const card = prev.hand.find((c) => c.uid === action.uid);
      const def = card ? CARD_INDEX[card.cardId] : undefined;
      const sounds = (): void => {
      // THREE kinds of played card, not two. A Ruby is spell-LIKE but not a spell, so it fell to the else and
      // played the minion-landing thump — a card that never lands on the board, thumping. It now makes NO cast
      // sound: `sfx.gemApply` fires when the gem lands on its target, and for a hand-played Ruby the cast IS
      // the land (owner ruling 2026-08-02). One event, one sound.
      if (def?.ruby) { /* silent here — the gem's own land carries it */ }
      // Through the per-spell burst gate (`playGenericCastSound`), which every other caster uses too, so a repeat
      // rune's share of THIS cast (Shared Pour, Hoardflame) does not ring the same cast sound a second time.
      else if (def?.spell && card) playGenericCastSound(card.cardId);
      else sfx.play();
      // Layer the card's own unique voiceline/SFX (if it has one) over the general landing/cast sound.
      if (card) {
        sfx.cardVoice(card.cardId);
      }
      // A minion that arrives WITH Taunt (innate or self-granted on play) — fire the bulwark "thunk" as the
      // silver shield deploys behind it. (The board-wide grant check below skips it: it's new to the board.)
      if (next.board.find((m) => m.uid === action.uid)?.keywords.includes('T')) sfx.taunt();
      // A minion that arrives WITH Ward ('DS') — play the same shield cue combat uses when Ward is applied, so
      // playing a warded unit in the shop reads audibly too (owner ask 2026-08-19).
      // One whose own Shout gave it (Oathshield Orin) plays the Ward-gained effect instead, which brings its own sound.
      const landed = next.board.find((m) => m.uid === action.uid);
      if (landed?.keywords.includes('DS') && (!canPlayDefs() || CARD_INDEX[landed.cardId]?.keywords.includes('DS'))) sfx.shield();
      };
      // A minion sounds when it LANDS (R-PLAY-FREE-FALL-01): at once, unless the player just let it go and it is still falling.
      onTouchdown(action.uid, sounds);
      // What its Shout does sounds with the Shout, at the on-play moment.
      if (card) onPlayed(action.uid, () => {
        // A minion whose Battlecry (an onPlay effect) fires as it's played → its effect-proc SFX
        // (cards/<id>.effect.mp3), layered over the landing. Spells get their own cast sound, not this.
        const def = CARD_INDEX[card.cardId];
        if (def && !def.spell && def.effects.some((e) => e.on === 'onPlay')) sfx.cardEffect(card.cardId);
        // A Battlecry that summons a token (e.g. Alleycat → Stray) → play the summon cue (general SFX +
        // the token's own clip). Read the card's onPlay effects for a tokenId.
        for (const eff of CARD_INDEX[card.cardId]?.effects ?? []) {
          const tokenId = eff.on === 'onPlay' ? eff.params?.tokenId : undefined;
          if (typeof tokenId === 'string') sfx.summon(tokenId);
        }
      });
      break;
    }
    case 'sell': sfx.sell(); break;
    case 'roll': sfx.roll(); break;
    case 'freeze': (next.frozen ? sfx.freeze : sfx.unfreeze)(); break; // toggle → freeze vs unfreeze cue
    case 'reposition': case 'reorderShop': sfx.reorder(); break;
    case 'upgrade': sfx.upgrade(); break;
    // hero power: the "pulse" cue plays on the button press (StatusBar), so no per-action sound here.
    // Committing a choice from ANY offer — a Discover pick, a Choose One option, a Rune bought — plays the one
    // dedicated "select" cue (owner ask 2026-08-19).
    case 'discover': case 'chooseOne': case 'buyRune': sfx.discoverSelect(); break;
    case 'faceOmen': sfx.combatStart(); break;
    default: break;
  }
  // The recruit board and the combat board are different sets of bodies; anything withheld for one of them
  // has nothing left to deliver it once the other is on screen. See `dropBoardFx`.
  if (prev.phase !== next.phase) dropBoardFx();
  // (A Discover OPENING no longer plays its cue here. The Discover entrance plays it as the overlay actually appears
  // (owner 2026-09-25, `discoverEntrance/entrance.ts`): once per Discover, a chain's second and third included, and
  // never while the overlay is held behind the combat wipe or a pending shop death.)
  // A friendly minion was just GIVEN Taunt — it existed on the board WITHOUT Taunt and now has it (so this
  // skips minions bought/played already-Taunt; only granted Taunt, e.g. Bulwark/a hero power, fires it).
  const wasTaunt = new Map(prev.board.map((m) => [m.uid, m.keywords.includes('T')]));
  // ...unless its Taunt beam is on the way (a spell or a hero power: `fx/keywordBeam.ts`), which rings it as it LANDS
  // (R-FX-TAUNT-GIVEN-01, owner 2026-11-13: "i already have the taunt sound for when the taunt is applied").
  const tauntBeamComing = !!shopKeywordOrigin() && canPlayDefs() && !!getDef(KEYWORD_BEAMS.T.def);
  if (!tauntBeamComing && next.board.some((m) => m.keywords.includes('T') && wasTaunt.get(m.uid) === false)) sfx.taunt();
  // A friendly minion was just GIVEN Ward ('DS') in the shop — it was on the board WITHOUT Ward and now has it
  // (skips minions bought/played already-warded, handled on-play above). Plays the same shield cue as combat.
  // The Ward-gained effect brings its own sound (R-FX-WARD-SNAP-01, `fx/wardGivenLaunch.ts`); this is the cue without it.
  const wasWard = new Map(prev.board.map((m) => [m.uid, m.keywords.includes('DS')]));
  if (!canPlayDefs() && next.board.some((m) => m.keywords.includes('DS') && wasWard.get(m.uid) === false)) {
    // A Ruby-granted Ward (Warding Ruby on a Kobold) rings a beat AFTER the gem's own landing sound, so the Ward
    // reads as its own hit instead of being buried under the gem (owner 2026-11-10).
    const rubyPlay = action.type === 'play' && !!CARD_INDEX[prev.hand.find((c) => c.uid === action.uid)?.cardId ?? '']?.ruby;
    if (rubyPlay) setTimeout(() => sfx.shield(), RUBY_WARD_SOUND_DELAY_MS);
    else sfx.shield();
  }
  // A triple made at Start of Turn lands with `resolveCombat`, under the return wipe: the Shop parks that gild and plays
  // its sound when the gild actually plays (R-SOT-GILD-01, `turnStartGild.ts`), so it never rings over the transition.
  // Same test the Shop parks on (`gildMustWait`): the recruit phase with the wipe still moving.
  const shopParksGild = action.type === 'resolveCombat' && next.phase === 'recruit' && !useGame.getState().wipeIdle;
  if (!shopParksGild && countGolden(next) > countGolden(prev)) sfx.triple();
}

/** Live transport state of a running replay — read by the replay overlay + round rail, driven by
 *  `replay/replayPlayer.ts` (Phase B of docs/replay-v2-handoff.md; the v1 shape with frame semantics). */
/** The causing action's `index`, when it has one — recorded on the frame so playback can reproduce the
 *  CHOICE and not merely its outcome (see `ShopFrame.causeIndex`). */
const causeIndexOf = (a: Action): number | undefined =>
  'index' in a && typeof (a as { index?: unknown }).index === 'number' ? (a as { index: number }).index : undefined;

export interface ReplaySession {
  /** Index of the frame currently rendered (0 … total−1; snapped to `total` when `ended`). */
  index: number;
  /** Total frames in the replay (after `expandFrames`). */
  total: number;
  /** Playing vs paused. */
  playing: boolean;
  /** Playback speed multiplier (0.25–5×). */
  speed: number;
  /** The run round (`wave`) currently shown — for the progress label + the round rail's highlight. */
  round: number;
  /** REAL-clock timestamp when the currently-armed shop step lands (null while paused, in combat, or mid-
   *  ghost). The transport bar glides its fill to the next frame over exactly this window, so a long literal
   *  think reads as visible progress instead of a parked bar (owner report 2026-08-19). */
  stepEndsAtReal?: number | null;
  /** WHOSE run this is — the spectated player's display name (StatusBar shows it in place of your own). */
  authorName?: string;
  /** Playback has reached the final frame — the transport bar reads "Final" and stops advancing. */
  ended?: boolean;
  /** Set only when the recording does NOT begin at round 1 (draft persistence missing or failed). The rail
   *  states the recorded RANGE up front, because the alternative — a rail that simply starts at R7 — reads as
   *  "the earlier rounds were filtered out" rather than "they were never recorded". */
  partial?: { firstWave: number; lastWave: number };
  /** Which phase of `round` the rendered frame belongs to — the rail highlights that cell (2026-09-19). */
  phase?: 'shop' | 'combat';
  /** Viewer toggles (2026-09-19): shop-action sounds during playback, and the recorded cursor sprite. */
  sounds?: boolean;
  cursor?: boolean;
  /** Whether this recording carries a cursor trail at all (the Cursor toggle hides itself otherwise). */
  hasCursorTrail?: boolean;
  /** Whether this recording plays its recorded spectator stream (R-REPLAY-PLAYBACK-01): the hand is the watch screen's
   *  `SpectatorCursor`, not the old cursor trail and drag ghost. */
  hasStream?: boolean;
  /** Bumped when the idle-time odds backfill lands a round's Win % — the rail re-reads `replayRoundInfo()`. */
  roundInfoTick?: number;
}

interface GameStore {
  run: RunState;
  /** UI flag: Hero Power is armed and waiting for a target minion. */
  heroArmed: boolean;
  /** EQUIPMENT is armed for targeting — the same UI-only arming `heroArmed` uses, deliberately a SEPARATE
   *  flag: a player may hold Equipment and a native second power at once, and their usage is independent, so
   *  one shared "armed" boolean would let arming either cancel the other. */
  equipArmed: boolean;
  /** WHICH wielded power is armed (Void holds two): 0 = the main button, 1 = the second. */
  heroArmedSlot: number;
  /** UI flag: the end-of-turn proc animation is playing — recruit actions stay locked until it ends. */
  endTurnAnimating: boolean;
  /** Set the end-of-turn animation lock (Recruit drives it around the proc beat sequence). */
  setEndTurnAnimating: (v: boolean) => void;
  /** REPLAY V2 (2026-09-19): stamp the DEFERRED odds the live Combat Summary just computed onto the current
   *  fight's recorded frame, so the replay viewer's "Win %" column shows the exact number the player saw.
   *  Called by Recruit when its idle-time probe finishes; a no-op outside a live run (playback, no frame). */
  stampReplayOdds: (odds: CombatOdds) => void;
  /** Enemy minions killed in the live combat replay — bridges useCombatReplay → Cassen's StatusBar counter. */
  combatEnemyDeaths: number;
  /** THE HERO ATTACK PILL (owner ask 2026-08-25) — the winner's round damage, printed on their portrait like a
   *  minion's Attack badge while the post-combat hero strike plays. Store-held because BOTH portraits render it
   *  and they live in different components (the player's in StatusBar, the foe's in CombatOpponent), and it must
   *  be a CHILD of the lunging element so it rides the swing. null = no strike in flight. */
  /** DEV: force the foe portrait to mount outside combat, so the ⚔️ Hero Duel tuner's Test button can play the
   *  whole sequence from the shop. Never set in production. */
  duelPreview: boolean;
  setDuelPreview: (v: boolean) => void;
  /** The combat transition's CURTAIN-STAGED window (Recruit's wipe state machine): true from the moment the
   *  combat-entry curtain fully covers the scene until the combat-EXIT curtain fully covers it again.
   *  Components whose combat entrance/exit should play BEHIND the blue — the foe portrait's drop
   *  (CombatOpponent), the lobby rail's slide (`.app.staged`) — key their moves on this instead of the raw
   *  phase, so the reveal sweep always exposes them already seated (owner ask 2026-08-28). */
  combatStaged: boolean;
  setCombatStaged: (v: boolean) => void;
  /** The screen wipe is fully at rest (no curtain moving). Published by Recruit; read by presentation that must
   *  never play under a curtain (the Ancients meter's post-combat drain). */
  wipeIdle: boolean;
  setWipeIdle: (v: boolean) => void;
  /** Damage dealt to the FOE this combat, applied to its shown health the moment the blow lands — the mirror of
   *  the player's own real-time drop (owner ask 2026-08-25). The lobby seat itself only settles at resolveCombat,
   *  so this transient carries the drop until then; cleared on leaving combat (the seat is settled by then). */
  oppDmgDealt: number;
  setOppDmgDealt: (n: number) => void;
  setCombatEnemyDeaths: (n: number) => void;
  /** Run-buff gains telegraphed so far this fight (spell power, max Gold) — bridges useCombatReplay → the live
   *  Buffs window so it ticks up in sync with the replay. `null` outside combat (the row reads the run state). */
  combatBuffs: CombatBuffDelta | null;
  setCombatBuffs: (b: CombatBuffDelta | null) => void;
  /** Combat quest-objective progress landed so far this fight — bridges useCombatReplay → QuestBadges so
   *  combat objectives (attack / summonCombat / slaughter / Echo) LIVE-TICK during the replay. `null` outside
   *  combat (the panel reads only the run state's progress). */
  combatQuestDelta: CombatQuestDelta | null;
  setCombatQuestDelta: (d: CombatQuestDelta | null) => void;
  /** Badge id → how many times its combat effect has FIRED so far in the current replay. QuestBadges plays a
   *  one-shot pulse on the matching node each time the count bumps (keyed by the count), then it goes dormant. */
  combatTriggeredQuests: Record<string, number>;
  setCombatTriggeredQuests: (counts: Record<string, number>) => void;
  /** Each side's RUNE PROGRESS replayed so far (R-RUNE-LIVE-TEXT-01): its rune triggers (by flag) + friendly deaths,
   *  so a self-improving rune's text ticks mid-fight. The player's clears at SETTLE (that is when the fight's growth is
   *  written back to the run, so adding both would double count); the foe's holds until combat is left (a foe has no
   *  run to carry it back into). Null out of combat. */
  combatPlayerRuneProgress: RuneCombatProgress | null;
  combatEnemyRuneProgress: RuneCombatProgress | null;
  setCombatRuneProgress: (player: RuneCombatProgress | null, enemy: RuneCombatProgress | null) => void;
  /** Quest ids that COMPLETED mid-combat so far in the current replay — QuestBadges renders + pulses these live
   *  (their node hasn't settled as `completed` yet). Cleared out of combat. */
  combatCompletedQuests: string[];
  setCombatCompletedQuests: (ids: string[]) => void;
  /** Increments on each sell — drives the gold "+1" flash on the Embers chip. */
  sellTick: number;
  /** The card being inspected (right-click) in a centred, enlarged overlay, or null. */
  inspect: CardView | null;
  /** What the open Inspect view was opened with, for the cards drawn beside it on touch (R-INSPECT-REFS-01): the opener's own
   *  hover previews, or whether the card is yours (so its previews print the run's live values). Read only while `of` is `inspect`. */
  inspectFrom: { of: CardView; refs?: CardView[]; mine?: boolean } | null;
  /** Hero ids offered by the pre-run picker; non-null = the hero-select overlay is showing. */
  heroChoices: string[] | null;
  /** The hero trio the current run was picked from (captured at pickHero) — for run telemetry (hero offer rate).
   *  Not in the seeded replay (the picker rolls off UI randomness), so it's stashed here at pick time. */
  lastHeroOffer: string[];
  /** THE HERO RE-ROLL (owner 2026-10-15, R-HERO-REROLL-01): the one re-roll spent on the OPEN hero select, or null while
   *  it is unused. Every door that opens a picker sets it (fresh = null); `pickHero` stamps it on the run. */
  heroReroll: HeroReroll | null;
  /** Spend the hero select's one re-roll on `slot`: a seeded draw (pending seed + "hero-reroll") from the mode's pool,
   *  never a hero already offered. A no-op once spent, with nothing to draw, or in Versus (the server draws there,
   *  `rerollVersusHero`). */
  rerollHero: (slot: number) => void;
  /** UI: cards show compact (art + keyword glyphs, full text on hover) vs. always-on rules text. */
  compactCards: boolean;
  /** Flip the compact / full-text card display (Esc menu). */
  toggleCompact: () => void;
  /** Your display name — stamped onto boards you capture (origin:'self') so they carry "by you" when served
   *  and when exported for a friend's pool. Persisted; set in Settings. Empty = anonymous. */
  playerName: string;
  setPlayerName: (name: string) => void;
  /** ACCOUNTS C2 — the live account state, mirrored from the identity seam. `anonymous` true = a device-bound
   *  session that is lost if site data clears; once a magic link is confirmed, `email` fills in and
   *  `anonymous` flips false, and the SAME account (boards, runs, rating) becomes portable across devices. */
  account: { userId: string | null; email: string | null; anonymous: boolean; discriminator: string | null };
  /** Whether the account panel overlay is open (from the Title/Settings). */
  accountPanelOpen: boolean;
  openAccountPanel: () => void;
  closeAccountPanel: () => void;
  /** Send a sign-in email (a 6-digit code + a link). Resolves whether it WAS SENT. The player then either
   *  types the code (`verifyEmailCode`, works in the exe) or clicks the link on web (lands via `onChange`). */
  sendMagicLink: (email: string) => Promise<{ ok: boolean; error?: string; existing?: boolean }>;
  /** Finish sign-in by entering the emailed 6-digit code — the desktop path (no web origin needed). On success
   *  the account state updates through the identity `onChange` subscription. */
  verifyEmailCode: (email: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  /** Sign out of a real account (drops back to a fresh anonymous session on next load). */
  signOutAccount: () => Promise<void>;
  /** The player's chosen profile avatar — an art id (`hero:<id>` / `minion:<cardId>` / `power:<heroId>`),
   *  or null for the default initial glyph. Cosmetic, local, persisted. Set via the avatar picker. */
  playerAvatar: string | null;
  setPlayerAvatar: (id: string | null) => void;
  /** Whether the avatar picker overlay is open (openable from the Title chip + Career profile card). */
  avatarPickerOpen: boolean;
  /** Which tab of the cosmetics window (Avatar / Frame / Title / Card plate) is showing. `avatarPickerOpen` stays the
   *  window's one open flag, so every existing reset still closes it. */
  cosmeticsTab: CosmeticsTab;
  /** Open the cosmetics window on `tab` (default Avatar). */
  openCosmetics: (tab?: CosmeticsTab) => void;
  /** Open the cosmetics window on its Avatar tab (= `openCosmetics('avatar')`). */
  openAvatarPicker: () => void;
  closeAvatarPicker: () => void;
  /** Combat replay speed multiplier (0.5×–5×). 1 = the tuned default. Set by the in-combat slider; persisted. */
  combatSpeed: number;
  setCombatSpeed: (speed: number) => void;
  /** Auto-ramp: within a fight the replay eases up from the Speed slider (its starting speed) to a ceiling,
   *  then back down for the finish. On by default. See combatRampConfig.ts. */
  combatRampUp: boolean;
  setCombatRampUp: (on: boolean) => void;
  /** SKINS (owner 2026-09-28): "a setting in the settings menu to toggle skins on/off so that players can turn off
   *  skins if they want to not see skins on their opponents. this is an opponent toggle only". On by default. Off =
   *  every OPPONENT's hero and minion skins render as default art (lobby, combat, replays, their Career). Your own
   *  equipped skins are never affected. A pure display switch, persisted like the other client settings. */
  showOpponentSkins: boolean;
  setShowOpponentSkins: (on: boolean) => void;
  /** Frame-rate cap for the effects + GSAP clocks (0 = display refresh). Persisted; applied by Game.tsx. */
  fpsCap: number;
  setFpsCap: (cap: number) => void;
  /** PRACTICE-only shop-timer multiplier (1–4×), chosen from the dropdown beside the clock. 1× is the scored
   *  mode's clock exactly; 3× is the default (what practice was fixed at before). Persisted. */
  practiceTimer: number;
  setPracticeTimer: (mult: number) => void;
  /** PRACTICE SETUP (owner ask 2026-08-24): the options screen shown after choosing Practice and before the
   *  hero picker. `practiceSetupOpen` gates it; `practiceDraft` holds the current selections (persisted). */
  practiceSetupOpen: boolean;
  practiceDraft: PracticeConfig;
  /** Update one or more of the Practice draft options (from the setup screen's controls). */
  setPracticeDraft: (partial: Partial<PracticeConfig>) => void;
  /** Confirm the Practice setup → apply the timer, close the setup screen, open the hero picker. */
  confirmPracticeSetup: () => void;
  /** Leave the Practice setup screen back to the title (no run started). */
  cancelPracticeSetup: () => void;
  /** The current run's action log (only state-changing actions), reset on a fresh run. With the run
   *  seed it forms a deterministic replay — the basis for board capture + async-PvP snapshots. */
  replayActions: Action[];
  /** REPLAY V2 (state replay, Phase A — docs/replay-v2-handoff.md): the run's recorded frames. One deep-cloned
   *  ShopFrame per state-changing recruit action (plus a `turnStart` frame at each shop opening), one
   *  CombatFrame per fight. Reset on every new run. NOT in the `ascent.save` payload — far too large for
   *  localStorage — but persisted per ROUND to IndexedDB since 2026-08-20 (`replay/replayDraft.ts`), so a
   *  quit/reload no longer amputates the recording. Uploaded inside `replay` jsonb at run end. */
  replayFrames: ReplayFrame[];
  /** True when the recording does NOT reach back to wave 1. Set at boot for a restored save and CLEARED by a
   *  successful draft hydration (the common case since 2026-08-20) — so it now means "the earlier rounds were
   *  genuinely lost", not merely "this run was resumed". Cleared by every run-creation path. */
  replayPartial: boolean;
  /** REPLAY VIEWER (Phase B — playback) — true while a recorded run is playing back. The `run` on the store is
   *  a SYNTHETIC render target driven by `replay/replayPlayer.ts` (state replay: no reduce, no simulate), and
   *  the dispatch/prepare/flushSave guards read this to keep live input + persistence fully inert. */
  replaying: boolean;
  /** Bridge from the combat arena's replay clock: true once the current fight's animation has finished, so the
   *  replay player knows when it's safe to advance past a combat frame. Meaningless outside `replaying`. */
  combatReplayDone: boolean;
  /** REPLAY VIEWER (End of Turn, 2026-10-02) — the recorded End of Turn the replay player wants played NOW, over
   *  the shop frame on screen: Recruit plays `eot.batch` through the same compiler + timeline player live End
   *  Turn uses (no prepare, no commit), at `speed`, then stamps `replayEotDone = key`. `key` identifies the
   *  request so a stale completion (a seek, an exit) can never advance a later one. Null when none is playing. */
  replayEotCue: { key: number; eot: EotRecord; speed: number; /** the watch screen: hold until the next view (Recruit) */ hold?: boolean } | null;
  /** The `key` of the last recorded End of Turn Recruit finished playing (see `replayEotCue`). 0 = none yet. */
  replayEotDone: number;
  /** The live transport state of the running replay (frame index / count, playing, speed, current round) —
   *  read by the replay overlay + round rail; driven by `replay/replayPlayer.ts`. Null when not replaying. */
  replaySession: ReplaySession | null;
  /** REPLAY VIEWER — the drag ghost currently in flight: a recorded DragPath the ghost layer animates over
   *  `durMs` (already speed-adjusted by the player) before the frame it produced lands. `key` retriggers the
   *  animation across consecutive ghosts. Null whenever no ghost is flying; meaningless outside `replaying`. */
  /** `fromBoard`: the flight starts on the board (a sell or a reorder), so the ghost is a board minion and shows no
   *  tier badge (R-TIER-BADGE-BOARD-01). */
  replayDragGhost: (DragPath & { key: number; view?: CardView; fromHand?: boolean; fromBoard?: boolean }) | null;
  /** The last FINISHED run's v2 state replay, stashed at run end so "Rewatch last game" has something to play. */
  lastReplay: ReplayV2 | null;
  /** MATCH DETAILS (owner ask 2026-09-28): the whole table at the moment the last finished lobby run ended, recorded
   *  once at run end (`buildMatchDetails`) and read by the end screen's "Match details" button. Keyed by the run
   *  seed so a stale record never shows on another run's end screen. The same object is saved into the run's
   *  record (`run_history.entry.match` / `practice_games.replay.match`) for the Career's match history. */
  lastMatch: { seed: number; details: MatchDetails } | null;
  /** GAUNTLET: the verdict of the last finished Gauntlet run, set once at its run end for the end screen (`round` =
   *  the round the player fell on, or the last round on a clear). Null outside that; every new run resets it. */
  gauntletResult: { stage: number; outcome: 'cleared' | 'defeated'; round: number; firstClear: boolean } | null;
  /** GAUNTLET ACCOUNT PROGRESS (2026-09-29): the crate a signed-in player's FIRST clear of `stage` was granted, once
   *  the server confirmed it. Null otherwise (a replay, a guest, still saving); every new run resets it. */
  gauntletReward: GauntletReward | null;
  /** The stage whose signed-in clear is still being saved to the account (queued, not yet confirmed). Null once the
   *  server has answered, for a guest, and on every new run. */
  gauntletSaving: number | null;
  /** The stage whose queued clear got a retryable answer (backend not deployed / offline): it stays queued and lands
   *  later, so the end screen stops saying "Saving" and says it is saved. Null otherwise; every new run resets it. */
  gauntletSaveDeferred: number | null;
  /** Bumped by every replay SEEK. `Game.tsx` folds it into Recruit's mount key, so a seek REMOUNTS the recruit
   *  tree — every FX hook's `useRef(seq)` re-inits to the target frame's counters and a jump across 30 frames
   *  can't fire 30 stale sequence-diff effects. Ordinary frame-to-frame stepping keeps its FX (a feature:
   *  buys/welds visibly replay). 0 outside a replay. */
  replaySeekEpoch: number;
  /** REPLAY VIEWER — per-action wall-clock deltas (ms since the previous recorded action), parallel to
   *  `replayActions`. UI metadata only (never fed to the sim), so a viewer can play back the real cadence. */
  /** Live-captured acquisition streams for the Balance Report — see `TelemetryLog`. */
  telemetryLog: TelemetryLog;
  /** THE ANNOUNCER (2026-09-23): which voice lines this run has spoken, at which waves, and how many count
   *  against the per-game cap. Persisted with the save (a Continue never replays a line), keyed by the run seed,
   *  fresh on every new run. Written only by `markAnnounced` (announcer.ts); see `announcerSlice.ts`. */
  announced: AnnouncedSlice;
  markAnnounced: (event: AnnouncerEvent, wave: number, take?: string, reshuffle?: boolean) => void;
  /** The rail's REAL pre-combat odds for the current wave, once Recruit's deferred probe has run (it stamps
   *  the replay frame through `stampReplayOdds`; this mirror is what the announcer reads at the verdict).
   *  Null until the probe lands; a stale wave is ignored by its reader. */
  combatOdds: { wave: number; odds: CombatOdds } | null;
  /** The live balance derivation for the run in progress (see `sim/runDerive.ts`). Fed on every dispatch,
   *  persisted with the save, uploaded at run end. */
  deriveState: DeriveState;
  /** LOBBY runs only: the per-wave boards captured AS THEY WERE PLAYED, rather than re-derived from the action
   *  log when the run ends. Replaying a lobby run re-simulates all seven opponent seats (~20 s of blocked main
   *  thread, measured), and the boards come out identical either way — so a lobby keeps them as it goes.
   *  Persisted with the save so a quit-and-resume doesn't lose the boards played before the reload. */
  capturedBoards: BoardSnapshot[];
  /** BEAT SYSTEM (PR 3) — the latest recruit presentation batch, published by `dispatch` in DEV only (prod +
   *  headless keep the zero-alloc path). Ephemeral: never serialized into a save. Read by the Beat Lab viewer
   *  (PR 4); `beatRevision` bumps on each publish so subscribers can react even when a batch repeats. */
  latestBatch: PresentationBatch | null;
  beatRevision: number;
  /** CHOREOGRAPHER PR 16 — the last resolved COMBAT, adapted into the shared timeline vocabulary for the Beat
   *  Lab to inspect (DEV only; null in prod). Read-only: combat still plays on its own runtime, this only
   *  re-describes the fight. */
  latestCombatTimeline: CompiledTimeline | null;
  /**
   * CHOREOGRAPHER PR 19 — the Beat Lab's session draft, published for LIVE playback (blueprint §15).
   * Ephemeral and never serialized: closing the app loses it, exactly like the Lab's own state. `beatDraftLive`
   * is the explicit opt-in — normal play uses shipped config unless the owner flips it, and a persistent
   * banner shows whenever draft values are pacing the real game. DEV only; prod never reads either field.
   */
  beatDraft: { timings: Record<string, { windupMs?: number; holdMs?: number; recoveryMs?: number }>; policies: Record<string, string> } | null;
  beatDraftLive: boolean;
  setBeatDraft: (draft: GameStore['beatDraft']) => void;
  setBeatDraftLive: (on: boolean) => void;
  /** Export the current run as a tiny deterministic replay `{ seed, heroId, actions }` (DEV: grab it
   *  via `useGame.getState().exportReplay()`; feed it to `replayRun` / the replay harness). */
  exportReplay: () => Replay;
  /** Apply an engine action — the only way run state changes. Pure reducer under the hood. */
  dispatch: (action: Action) => void;
  /**
   * CHOREOGRAPHER PR 3 — the prepared presentation transaction (blueprint §5.3). EPHEMERAL: resolved
   * gameplay held off-screen while its emitted batch animates, so the recruit scene stays mounted and
   * End of Turn is resolved EXACTLY ONCE instead of being projected and then resolved.
   * Never serialized (a save only ever holds committed state).
   */
  presentationTx: PreparedPresentationAction | null;
  /** Resolve `action` now and hold it. Returns the prepared transaction so the caller can compile its batch. */
  preparePresentationAction: (action: Action) => PreparedPresentationAction | null;
  /** Commit the held transaction through the SAME path an ordinary dispatch uses. Idempotent. */
  commitPresentationAction: () => void;
  /** Abandon a held transaction WITHOUT committing (only when the run itself is going away). */
  cancelPresentationAction: (reason: string) => void;
  /** Toggle Hero Power targeting mode. */
  armHero: (slot?: number) => void;
  /** Toggle Equipment targeting. Arming is UI state only — activation is atomic, so nothing reaches the
   *  reducer until a target is picked, which is exactly why cancelling costs nothing. */
  armEquipment: () => void;
  /** Open / close the inspect overlay for a card. */
  inspectCard: (view: CardView, from?: { refs?: CardView[]; mine?: boolean }) => void;
  clearInspect: () => void;
  /** Open the hero picker (a fresh roll of choices) — the gate before a run starts. */
  startHeroSelect: () => void;
  /** Commit a chosen hero: start a fresh run as that hero and close the picker. */
  pickHero: (heroId: string) => void;
  /** Start a fresh run directly (optionally with a seed / hero), bypassing the picker. */
  newRun: (seed?: number, heroId?: string) => void;
  /** VERSUS (2026-10-13): put a live Versus run on screen. Never touches the save slot (`ascent.save` stays the
   *  player's resumable solo/lobby game): a Versus run is not resumable from it, the match server owns recovery. */
  startVersusRun: (run: RunState) => void;
  /** VERSUS: leave the match screen for the room (the title's Versus view). Puts the save slot back behind the title. */
  leaveVersusRun: () => void;
  /** Boards this run contributed to the pool (captured on run-end) — shown on the post-run summary (A6).
   *  0 until the deferred capture runs; stays 0 for Practice (read-only). */
  lastRunBoards: number;
  /** "CALCULATING SCORE" (strength v2, owner 2026-11-16): fights done / fights to do while a finished lobby game's
   *  boards (and its final board's carried rounds) are scored before the upload. Non-null = the end screen's Continue
   *  is locked and shows this as a bar. Null the moment the work is done, and after 5 seconds at the latest
   *  (`STRENGTH_RUN_END_WAIT_MS`): the button must never stay locked. */
  runScoring: { done: number; total: number } | null;
  /** The player's career profile (rating + Line + high-water marks). Loaded at boot, updated on each scored
   *  run's finish. The run's par is set from `profile.currentLine` at start. See `@game/sim` playerRating. */
  profile: PlayerProfile;
  /** The most recent scored run's rating change, for the end screen to show (+N / −N, promotion, etc.).
   *  null until a scored run finishes this session; stays null for Practice. */
  lastRating: RatingChange | null;
  // ── MEDAL RANK (2026-09-20) — the slice the post-game screen reads. Contract: packages/ui/src/rank/README.md ──
  /** The SERVER-confirmed, immutable rank result of the run that just finished (`rankRunId`) — null until
   *  `rankSubmission` is `'confirmed'`, and for unrated runs. Never computed locally. */
  rankResult: RankResult | null;
  /** Where that run's settlement stands — see `RankSubmissionState`. `'unrated'` before any run finishes. */
  rankSubmission: RankSubmissionState;
  /** The reason behind `'retryable'` / `'rejected'` / `'unrated'` (a short server/transport code), else null. */
  rankSubmissionError: string | null;
  /** The ranked identity of the run the slice describes — the screen's key for "consumed once". Null when
   *  no run has finished this session. */
  rankRunId: string | null;
  /** Re-submit the pending/retryable result now (also fires on boot, on `online`, and when identity lands). */
  retryRankSubmission: () => void;
  /** Reset the local career: wipe the persisted profile (rating/Line) + match history back to a fresh start.
   *  Does NOT touch the in-progress run, captured boards, or the shared Supabase pool/leaderboard. */
  resetCareer: () => void;
  /** Bumps whenever the career data changes out-of-band (a reset) — the Career page keys its history read on
   *  it so an open view refreshes immediately instead of showing stale insights / hero stats. */
  careerVersion: number;
  /** A resumable in-progress run (loaded from localStorage at boot, kept in sync during play), or null when
   *  there's nothing to continue. Drives the title's "Continue" entry. */
  savedRun: RunState | null;
  /** The recruit-turn seconds left when the saved run was last flushed mid-turn (owner ask 2026-08-24), or null
   *  if it was saved at a turn boundary / not mid-recruit. `continueRun` hands this to Recruit so a resumed turn
   *  restores the exact time remaining instead of snapping to 0. */
  savedTurnRemaining: number | null;
  /** One-shot: the seconds a resuming turn should start at (set by `continueRun`, consumed + cleared by
   *  Recruit's clock-reset effect). null on a fresh run start, where the turn opens at full time. */
  pendingResumeSeconds: number | null;
  /** Consume `pendingResumeSeconds` — Recruit calls this once it has applied the restored time. */
  clearPendingResume: () => void;
  /** Resume the saved in-progress run (from the title). */
  continueRun: () => void;
  /** CROSS-DEVICE SAVES (R-PERSIST-CLOUD-02): set when the server refused this device's save because the run was
   *  continued on another device (`ended`: it finished there). Drives the blocking CloudMovedModal. */
  cloudMoved: { ended: boolean } | null;
  /** The CloudMovedModal's answer: load the newer copy and play on, or go to the menu. */
  resolveCloudMoved: (choice: 'load' | 'menu') => void;
  /** Persist the live run NOW, outside the normal turn-boundary autosave (see `writeSave`). Called when the
   *  player leaves the run mid-turn — quitting to the title, or the tab being hidden/closed — so an
   *  interrupted shop turn is never lost. No-op at the title (the dormant `run` there is a throwaway) and
   *  once a run has finished (a finished run isn't resumable). */
  flushSave: () => void;
  /** Discard the saved in-progress run (from the title) — clears the autosave + `savedRun` so Continue
   *  disappears. Destructive + irreversible; the caller confirms first. */
  clearRun: () => void;
  /** The title screen is shown at boot + after a run ends — the front door to the modes. */
  /** REPLAY-DRIVEN rune lock-in ceremony: the measured cards, set by `replayPlayer` the instant before the
   *  frame that clears the offer lands. Recruit renders the ceremony from this exactly as it does from its
   *  own click-path state. Null whenever no ceremony is playing. Never set during live play - the click
   *  handler owns that path, because only it knows which element was clicked. */
  runeLockInCue: RuneLockInCard[] | null;
  /**
   * THE ARRIVING RUNE (owner ask 2026-08-31) — which rune the lock-in ceremony is about, and how far along.
   *
   * The badge for a bought rune appears the instant the buy resolves, which is BEFORE the ceremony has even
   * started playing: without this the rune was quietly already sitting in the tray while the ceremony was
   * still telling you that you had won it. So the badge watches this cue and holds its art back
   * (`phase: 'pending'`) for as long as the ceremony runs, then pops it in (`phase: 'arrived'`) as the board
   * comes back — which is the moment the implosion plays on it.
   *
   * `seq` makes a repeat re-fire: buying the same rune twice in a run is legal (Rune of Duplication), and two
   * identical cue objects would otherwise read as "no change".
   */
  runeArrival: { runeId: string; occurrence: number; phase: 'pending' | 'arrived'; seq: number; runKey?: string } | null;
  setRuneArrival: (a: { runeId: string; occurrence: number; phase: 'pending' | 'arrived'; runKey?: string } | null) => void;
  showTitle: boolean;
  /** The mode the next run will start in (set by startLobby/confirmPracticeSetup, read by pickHero). Only
   *  `lobby` or `practice` is ever set: pickHero builds a LOBBY run whatever this says (R-PERSIST-01). */
  pendingMode: RunMode;
  /** The seed the CURRENT hero offer was rolled against (tribe gate); consumed by `pickHero`, cleared on run creation. */
  pendingSeed?: number;
  /** The Gauntlet stage the open hero picker will start (set by `startGauntlet`, consumed by `pickHero`). */
  pendingGauntletStage?: number;
  /** UNRANKED (R-UNRANKED-01): the trial the open hero picker will start (set by `startUnranked`, consumed by `pickHero`).
   *  Read only while `pendingMode` is 'lobby'; `startLobby` clears it, so a Ranked pick can never become a trial. */
  pendingTrial?: string;
  /** Title → Practice: open an ALL-hero picker for a practice run (Ascent's full course, unlimited health). */
  startPractice: () => void;
  /** Title → Play, AFTER the ranked confirmation: commits a ranked entry (or resumes the live one, same heroes)
   *  and opens its hero picker. */
  /** Resolves true once hero select is open (at once when the pool is loaded), false when the player cancelled the
   *  wait for opponents (OPPONENTS FIRST, R-RANKED-OPPONENTS-FIRST-01). */
  startLobby: () => Promise<boolean>;
  /** THE RANKED ENTRY (R-RANK-06, rank/rankedEntry.ts): the commitment made at the Play confirmation, live until
   *  a hero pick consumes it or `abandonRankedEntry` settles it. Null when no ranked hero select is owed. */
  rankedEntry: RankedEntry | null;
  /** Back from the ranked hero select: the entry settles as an 8th (R-RANK-06) and the title opens. */
  abandonRankedEntry: () => void;
  /** Title → Gauntlet stage `stage`: open an ALL-hero picker for it. A no-op unless the stage is playable here
   *  (`isStagePlayable` — a draft only in a DEV build). */
  startGauntlet: (stage: number) => void;
  /** Unranked tab -> START: open a three-hero picker for the trial `trialId` (R-UNRANKED-01). No ranked entry, no
   *  abandon penalty: the game moves no rank. A no-op for an unknown trial. */
  startUnranked: (trialId: string) => void;
  /** Title → Learn: launch the scripted tutorial course (Learn Ascent). Bypasses the hero picker entirely
   *  (the course forces its own hero, Aster) and builds an authored `tutorial`-mode lobby run directly, exactly
   *  like the Scene Builder skips the picker. The coaching layer keys off `run.mode === 'tutorial'`. */
  startTutorial: (course: TutorialCourse) => void;
  /** Launch the Scene Builder sandbox (dev) — a fresh PRACTICE-BOTS LOBBY run flagged `sandbox` (2026-09-09;
   *  it was a course-mode practice run before), bypassing the hero picker. Its own entry from the title, not a
   *  mode in the picker. Optionally pick the hero / set / bot level (the panel's dropdowns re-launch to swap,
   *  so the hero's createRun setup runs and the lobby is rebuilt). The player's seat is invulnerable whatever
   *  `sbRules` says; the rules only decide the clock and the Gold. */
  startSceneBuilder: (heroId?: string, setId?: SetId, botLevel?: BotLevel) => void;
  /** DEV: the Stage Builder — the Scene Builder sandbox with a Gauntlet stage open and its selected round pinned as
   *  the next foe. The builder's state lives in its own store (`stageBuilder/stageBuilderStore.ts`), loaded lazily
   *  so the player bundle never carries it. Resolves once the stage is loaded and pinned. */
  startStageBuilder: (stage?: number) => Promise<void>;
  /** SANDBOX ONLY (dev). `god` = infinite time + Gold (the rig's classic feel); `normal` = the real shop
   *  clock and the real per-turn Gold, with every authoring tool still live. Persisted, so the rig reopens the
   *  way you left it. Read by Recruit (the clock) and the Scene Builder panel (the Gold refill). */
  sbRules: SandboxRules;
  setSbRules: (rules: SandboxRules) => void;
  /** SANDBOX ONLY (dev). The bot strength the sandbox lobby is built with (1–10). Persisted; a change
   *  re-launches the rig, since the seats are built at creation. */
  sbBotLevel: BotLevel;
  /** SANDBOX ONLY (dev). ANCIENTS proof of concept (owner 2026-09-25): a Set 3 sandbox run is started with
   *  `ancientsEnabled` while this is on. Persisted; flipping it relaunches the rig (the meter is stamped at
   *  creation). Never read outside the Scene Builder, so no lobby / practice / normal run can carry Ancients. */
  sbAncients: boolean;
  setSbAncients: (on: boolean) => void;
  /** SANDBOX ONLY (dev). DUOS (owner ask 2026-10-31, R-SB-DUOS-01): the sandbox run is started as a Duos-style run
   *  (`state.duos` + the Duos pool) with a placeholder teammate held locally (`sbDuos.ts`, the DEV chunk). Persisted;
   *  flipping it relaunches the rig (the pool is stocked at creation). */
  sbDuos: boolean;
  setSbDuos: (on: boolean) => void;
  /** SANDBOX ONLY (dev). Click-to-edit is armed: a click on a board minion opens the unit editor instead of
   *  starting a drag / a buy. A MODE rather than a modifier because a bare click already means something on
   *  both rows, and the rig has to leave normal play intact — the shop phase is where some of the
   *  interactions under test only ever happen. */
  sbEditMode: boolean;
  setSbEditMode: (on: boolean) => void;
  /** SANDBOX ONLY (dev). What the tavern row renders: the shop offers (false, the default and exactly the
   *  shipped behaviour) or the opponent pinned for the coming fight (true). A RENDER switch — flipping it
   *  changes no run state, so returning to the shop leaves it precisely as it was. */
  sbTavernShowsEnemy: boolean;
  setSbTavernShowsEnemy: (on: boolean) => void;
  /** SANDBOX ONLY (dev). Watch the last fight again: same boards, same seed, same beats. */
  replayLastCombat: () => void;
  /**
   * SANDBOX ONLY (dev). True while the combat phase we are in is a REPLAY of an already-resolved fight
   * rather than a fight that still has to be resolved. Set by `replayLastCombat`, cleared by `exitReplay`
   * and by any dispatched action that changes the run's phase (a real fight starting or ending).
   *
   * It exists because "am I in combat?" is not enough to tell those two apart, and the combat view's exits
   * behave completely differently for each: a real fight leaves through `resolveCombat` (which advances the
   * wave), a replay must leave through nothing at all.
   */
  sandboxReplay: boolean;
  /**
   * SANDBOX ONLY (dev). Leave a replay: flip the phase straight back to `recruit` and drop the flag.
   * Dispatches NOTHING — that is the entire point (see `replayLastCombat`).
   */
  exitReplay: () => void;
  /** Return to the title screen (from the end screen). */
  openTitle: () => void;
  /** WHICH VIEW the title screen shows: the main menu, the MODE picker (Play / Learn / Practice) or the LEARN
   *  hub. In the store rather than Title-local so the menu sidebar on any ladder page can open the picker
   *  (`goTo('modes')`), and so returning to the title (`openTitle`, `cancelPracticeSetup`) lands on the MAIN
   *  menu, never a sub-menu (owner ask 2026-08-24). Restored with the replay snapshot. */
  titleView: TitleView;
  setTitleView: (view: TitleView) => void;
  /** THE MENU SIDEBAR's navigation (owner ask 2026-09-21): close EVERY ladder page and open the destination.
   *  The four pages are z-470 siblings that stack in DOM order, so a nav that merely opens a flag leaves the
   *  current page painted on top — every hop clears the whole set first (the list `startReplay` clears). A
   *  page destination leaves `titleView` alone, so Back from that page still returns to the view beneath
   *  (a Career opened from the mode picker's sidebar backs out to the picker). */
  goTo: (dest: MenuDest) => void;
  /** `performance.now()` of the last sidebar hop (`goTo` to a page or the picker). A host that mounts within
   *  `HOP_WINDOW_MS` of it was opened BY the sidebar: it skips its page-level entry fade so the sidebar stays
   *  solid across the hop and only the content beside it fades (`useMountedFromHop`). Self-expiring, so no
   *  consumer has to clear it. */
  navHopAt: number;
  /** The Settings PAGE is open (R-ESC-SIDEBAR-01: a sidebar page like Collection, on the menus and in a game). In the
   *  store so the menu sidebar can open it from any page. */
  settingsOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;
  /** THE IN-GAME MENU (owner 2026-10-29, R-ESC-SIDEBAR-01): Escape (or the gear) in a game slides the menu sidebar in
   *  over the dimmed game; its pages open beside it. The game keeps running underneath. */
  gameMenuOpen: boolean;
  openGameMenu: () => void;
  /** Resume: close the in-game menu and any page opened from it. */
  closeGameMenu: () => void;
  /** The Hall of Champions overlay (latest victory runs + their warbands) is open. */
  showLeaderboard: boolean;
  openLeaderboard: () => void;
  closeLeaderboard: () => void;
  /** The player Leaderboard overlay (top players by rating / "MMR") is open. */
  showRankings: boolean;
  openRankings: () => void;
  closeRankings: () => void;
  /** The Recent Games overlay (last 20 games across all players) is open. */
  showRecentGames: boolean;
  /** The Live games page (live ranked lobby games to watch, 2026-10-15). */
  showLiveGames: boolean;
  openLiveGames: () => void;
  closeLiveGames: () => void;
  openRecentGames: () => void;
  closeRecentGames: () => void;
  /** The Perf Analytics overlay is open (owner ask 2026-08-29). DEV-facing: it reads recordings the perf
   *  monitor saved, and the monitor itself is still opt-in, so this is empty until someone records. */
  showPerf: boolean;
  openPerf: () => void;
  closePerf: () => void;
  /** The Career overlay (match history + per-hero stats) is open. */
  showCareer: boolean;
  /** WHOSE career is on screen. `null` = your own. Set when opening another player's from the leaderboard
   *  (owner ask 2026-08-04) — carries the leaderboard row itself, because the numbers on the profile card
   *  (rating, games) come from `profiles` and are NOT derivable from someone else's run history alone. */
  careerOf: CareerView | null;
  openCareer: (of?: CareerView) => void;
  closeCareer: () => void;
  /** THE COLLECTION page (owner ask 2026-09-28: "make the collection screen separate"): sealed crates, owned
   *  titles with equip, and the categories still to come. A ladder-page sibling of Career, reached from the
   *  title's Collection plaque, the menu sidebar, and the Career page's Account Level card. */
  showCollection: boolean;
  openCollection: () => void;
  closeCollection: () => void;
  /** The Career page's fetched runs, cached so reopening the page paints instantly and refreshes behind.
   *  `key` = whose career + the `careerVersion` it was read under (a finished run / reset invalidates it). */
  careerCache: { key: string; runs: CareerRun[] } | null;
  setCareerCache: (key: string, runs: CareerRun[]) => void;
  /** The Minion Book codex overlay (Tab) is open — a filterable reference of every minion + spell
   *  findable this run. UI-only; reads the run's pool + active tribes. */
  showBook: boolean;
  /** Which panel the Compendium opens on: the card gallery (Tab) or the Rules wiki (the title's Rules button). */
  bookOpensTo: 'cards' | 'rules';
  toggleBook: () => void;
  /** The tribe whose minions the Compendium opens on, and the set it shows (a parchment at hero select), or null. */
  bookTribe: { tribe: Tribe; setId: SetId } | null;
  openBookTribe: (tribe: Tribe, setId: SetId) => void;
  /** The full Compendium was asked for from the quick one (R-COMPENDIUM-QUICK-01). */
  bookFull: boolean;
  expandBook: () => void;
  closeBook: () => void;
  /** Open the Compendium straight onto its Rules page (the title menu's Rules plaque). */
  openRules: () => void;
  /** DEV-only balance-report panel (runs greedy-bot games in-browser + shows offer/pick/win tables). */
  showBalance: boolean;
  openBalance: () => void;
  closeBalance: () => void;
  /** The Patch Notes PAGE is open (owner 2026-10-29, R-PATCHNOTES-PAGE-01: a sidebar page like Settings, opened from the
   *  title's Patch Notes button and from the menu sidebar, on the menus and in a game). It was a centred overlay. */
  showPatchNotes: boolean;
  openPatchNotes: () => void;
  closePatchNotes: () => void;
  /** BUG REPORTER (PR 1, blueprint §5.2) — the Ctrl+B incident reporter. `openBugReport` captures the
   *  immutable incident capsule SYNCHRONOUSLY before the modal opens; the capsule lives only here (never in
   *  RunState, replayActions, saves, or replay frames). Recruit folds `bugReportOpen` into `overlayOpen`, so
   *  the recruit clock + combat playback pause through the existing overlay path. */
  bugReportOpen: boolean;
  bugReportDraft: BugReportDraft | null;
  /** The §4.3 "finish the current effect" toast (shown when Ctrl+B lands mid presentation transaction). */
  bugReportToast: string | null;
  /** Bumps when Ctrl+B fires while the reporter is already open — the modal refocuses its textarea. */
  bugReportFocusSeq: number;
  openBugReport: () => void;
  updateBugReportDraft: (partial: Partial<Pick<BugReportDraft, 'issueType' | 'description'>>) => void;
  cancelBugReport: () => void;
  /** PR 1: validate → build the envelope → DEV JSON export → close. PR 2 replaces the export with the
   *  IndexedDB queue + async upload (the envelope built here is that queue's exact payload). */
  submitBugReport: () => Promise<void>;
  /** BUG REPORTER (PR 4) — the loaded `scenario.json` the Scene Builder bridge is inspecting, or null.
   *  Holds the report's identity + capsule for the side panel; `readOnly` marks a content-revision mismatch
   *  (§13 last row: the capsule references card ids this build no longer has), in which case the panel shows
   *  the evidence + a mismatch banner but the run is NOT entered (it would die on the first `CARD_INDEX`
   *  deref, deep in a render). DEV-only, like the rest of the Scene Builder rig. */
  bugScenario: LoadedBugScenario | null;
  /** Parse `raw` (a scenario.json's text), deserialize its captured run, and enter Scene Builder mode with
   *  that run — flagged `sandbox`, so NOTHING writes: no autosave/Continue (`writeSave`/`flushSave`/the
   *  dispatch autosave all guard on `run.sandbox`), no replay draft (`runRecordsDraft`), no fight-result or
   *  run-end uploads (both dispatch paths guard on `sandbox` — added in this PR, because a loaded run keeps
   *  its ORIGINAL mode, and the pre-existing gates only excluded `practice`/`tutorial`). Returns the
   *  validation outcome for the panel's error line; on a content mismatch, loads READ-ONLY (see above). */
  loadBugScenario: (raw: string) => { ok: boolean; errors: string[] };
  /** Drop the loaded bug scenario (panel close). The sandbox run, if entered, stays — it is disposable. */
  clearBugScenario: () => void;
  /** QA SCENARIO bridge (Docbot handoff §4.5, PR 2): parse a `QaScenarioV1` file's text (the keystone format
   *  from `@game/sim`) and enter Scene Builder mode with its hydrated state — the SAME suppression-guarded
   *  sandbox door as `loadBugScenario` above: `sandbox: true` is what `writeSave`/`flushSave`/the dispatch
   *  autosave (saves + Continue), `runRecordsDraft` (replay drafts), `bugReportAvailability`, and both
   *  dispatch upload gates (fight results + the run-end block) key on — no production write can fire.
   *  Validation is `parseQaScenario`'s (stale content ids fail with the offending id named, §4.6); a combat
   *  scenario's pinned opponent is re-pinned into `servedBoards` so the authored fight is what resolves.
   *  DEV-only surface: only the Scene Builder panel (itself `import.meta.env.DEV`-gated) calls this. */
  loadQaScenario: (raw: string) => { ok: boolean; errors: string[] };
  /** LIVE REPLAY (perf tool, liveReplay.ts): put a rebuilt recorded game on screen to be played back through the real
   *  UI. The same `sandbox: true` write barrier as `loadQaScenario`, so nothing it does is saved or uploaded. */
  startLiveReplay: (run: RunState) => void;
  /** True while a live replay owns the run: the sandbox dev panels stay hidden so they don't cost frames. */
  liveReplay: boolean;
}

/** See `GameStore.bugScenario`. */
export interface LoadedBugScenario {
  reportId: string;
  description: string;
  issueType: string;
  capsule: BugIncidentCapsule;
  client?: Partial<BugClientContext>;
  /** Content-revision mismatch (§13): the capsule references cards this build doesn't have — evidence only. */
  readOnly: boolean;
  missingCardIds: string[];
}

const randomSeed = (): number => Math.floor(Math.random() * 0x7fffffff);
/** The tribes a run created from `seed` WILL roll: `createRun`'s own derivation, computed ahead so the hero
 *  offer can honour them (the seed is then handed to `createRun` unchanged, so picker and run agree). */
const tribesForSeed = (seed: number): Tribe[] => runTribesForSeed(seed);

/** Your persisted display name (empty if unset). Best-effort — localStorage may be unavailable. */
function loadPlayerAvatar(): string | null {
  try { return localStorage.getItem('ascent.avatar') || null; } catch { return null; }
}
function loadPlayerName(): string {
  try { return localStorage.getItem('ascent.playername') ?? ''; } catch { return ''; }
}

/** ACCOUNTS C2b — the display handle: `Kevin#4821` when a discriminator is known, else the bare name. One
 *  place so the leaderboard, the account panel and anywhere else render a handle identically. */
export const formatHandle = (name: string, discriminator?: string | null): string =>
  name && discriminator ? `${name}#${discriminator}` : name;

// A friendly temp name for a player who never set one. DERIVED FROM the account's `user_id`, so it is stable
// (the same account always gets the same name) and unique-ish per account — never `Math.random`, which would
// re-roll every render. The trailing number widens the space so two anonymous players rarely collide.
const TEMP_ADJ = ['Swift', 'Brave', 'Crimson', 'Silent', 'Golden', 'Fabled', 'Iron', 'Ember', 'Frost', 'Storm', 'Shadow', 'Verdant', 'Ivory', 'Rapid', 'Lucky', 'Grim', 'Bold', 'Amber', 'Cobalt', 'Wild'];
const TEMP_NOUN = ['Fox', 'Otter', 'Badger', 'Falcon', 'Wyrm', 'Golem', 'Raven', 'Marmot', 'Boar', 'Lynx', 'Drake', 'Stag', 'Owl', 'Wolf', 'Bear', 'Hare', 'Heron', 'Ibex', 'Moth', 'Newt'];
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** e.g. `SwiftMarmot42` — a stable temporary handle for an unnamed (anonymous) account, keyed on its id. */
export function tempHandle(userId: string | null | undefined): string {
  const h = hashStr(userId || 'anon');
  return `${TEMP_ADJ[h % TEMP_ADJ.length]}${TEMP_NOUN[(h >>> 8) % TEMP_NOUN.length]}${(h >>> 16) % 90 + 10}`;
}

/** The name to SHOW for a leaderboard/career row: the real handle if set, else the account's temp handle. */
export const displayHandle = (author: string | null | undefined, discriminator: string | null | undefined, userId: string | null | undefined): string =>
  formatHandle(author ?? '', discriminator) || tempHandle(userId);

/** Persisted PRACTICE shop-timer multiplier (1–4×), defaulting to 3 — the fixed multiplier practice used before
 *  it was made choosable (owner 2026-07-25), so an existing player's practice runs feel unchanged. 1× is exactly
 *  the scored mode's clock. Best-effort, like the combat speed. */
/** SANDBOX (dev) rules — see `sbRules` on the store. `god` is the rig's classic feel (infinite time + Gold);
 *  `normal` runs the real shop clock and the real per-turn Gold. The player is invulnerable under both. */
export type SandboxRules = 'god' | 'normal';
const SB_RULES_KEY = 'ascent.sb.rules';
const SB_BOT_KEY = 'ascent.sb.botlevel';
function loadSbRules(): SandboxRules {
  try { return localStorage.getItem(SB_RULES_KEY) === 'normal' ? 'normal' : 'god'; } catch { return 'god'; }
}
const SB_ANCIENTS_KEY = 'ascent.sb.ancients';
const SB_DUOS_KEY = 'ascent.sb.duos';
function loadSbDuos(): boolean {
  try { return localStorage.getItem(SB_DUOS_KEY) === '1'; } catch { return false; }
}
function loadSbAncients(): boolean {
  try { return localStorage.getItem(SB_ANCIENTS_KEY) !== '0'; } catch { return true; }
}
function loadSbBotLevel(): BotLevel {
  try { return normalizeBotDifficulty(localStorage.getItem(SB_BOT_KEY) ?? 5); } catch { return 5; }
}

function loadPracticeTimer(): number {
  try {
    const v = Number(localStorage.getItem('ascent.practicetimer'));
    // 0 = Unlimited (no turn clock, owner 2026-09-27); 1-4 = the multiplier.
    const raw = localStorage.getItem('ascent.practicetimer');
    if (raw === '0') return 0;
    return v >= 1 && v <= 4 ? Math.round(v) : 3;
  } catch { return 3; }
}

/** Persisted Practice setup options — so a returning player keeps their last Practice knobs. Merged over the
 *  defaults so a newly-added option field heals to its default rather than reading `undefined`. Best-effort. */
function loadPracticeConfig(): PracticeConfig {
  try {
    const raw = localStorage.getItem('ascent.practiceconfig');
    if (!raw) return { ...DEFAULT_PRACTICE_CONFIG };
    const parsed = JSON.parse(raw) as Partial<PracticeConfig> & { tribeSurge?: unknown };
    // Drafts saved before 2026-09-27 hold the retired single `tribeSurge` (a shop-odds boost, not a filter). It is
    // DROPPED, not carried into `tribes`: turning an old "more Dragons" into a Dragons-only game would be a
    // different game the player never picked. So an old draft opens on Normal.
    const { tribeSurge: _retired, ...rest } = parsed;
    void _retired;
    return {
      ...DEFAULT_PRACTICE_CONFIG,
      ...rest,
      // Practice is always vs players (2026-09-29): a draft saved while the Bots option existed can't stick.
      opponents: 'players',
      // Drafts saved before 2026-09-02 hold 'easy' | 'medium' | 'hard'; the ladder is 1–10 now.
      botDifficulty: normalizeBotDifficulty(parsed.botDifficulty),
      // Only the draft's set's tribes (the live set unless a dev build picked another), in set order (a tribe saved
      // while another set was live is dropped).
      tribes: normalizePracticeTribes(parsed.tribes, practiceSetOf(devPracticeSet(parsed))),
      // DEV ONLY (owner 2026-10-26): the Set row's pick. A player build never keeps one (`devPracticeSet`).
      ...devPracticeSet(parsed),
      // Practice hero offer (2026-09-27): only the two known modes; anything else (an old draft) opens on Beginner.
      heroes: parsed.heroes === 'all' ? 'all' : 'beginner',
      // GOD MODE (owner 2026-10-08): the Practice screen remembers which mode was selected.
      godMode: parsed.godMode === true,
      // Opponent Rank (owner 2026-10-13): one of the five choices; an older draft (it has none) opens on All Ranks.
      rank: normalizePracticeRank(parsed.rank),
    };
  } catch { return { ...DEFAULT_PRACTICE_CONFIG }; }
}
/** The dev-only Practice Set pick (owner 2026-10-26) as a partial config: `{ setId }` in a DEV build when it names a
 *  defined set, else `{}`. A player build NEVER carries one, whatever storage or a draft holds, so a player can never
 *  start a game on an unreleased set; with several places live it keeps a pick of one of those (R-SEASON-03). */
function devPracticeSet(cfg: Pick<PracticeConfig, 'setId'> | null | undefined): Pick<PracticeConfig, 'setId'> {
  if (!cfg?.setId) return {};
  const dev = import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1';
  return (dev ? practiceSetOf(cfg) : playerPracticeSetOf(cfg)) === cfg.setId ? { setId: cfg.setId } : {};
}
/** A Practice draft with any Set pick a player build must not honour removed (see `devPracticeSet`). */
function practiceDraftForRun(cfg: PracticeConfig): PracticeConfig {
  const { setId: _pick, ...rest } = cfg;
  void _pick;
  return { ...rest, ...devPracticeSet(cfg) };
}

function savePracticeConfig(cfg: PracticeConfig): void {
  try { localStorage.setItem('ascent.practiceconfig', JSON.stringify(cfg)); } catch { /* ignore */ }
}

/** Persisted combat speed (0.5–5×), defaulting to 1 on anything missing/out-of-range. Best-effort. */
function loadCombatSpeed(): number {
  try {
    const v = Number(localStorage.getItem('ascent.combatspeed'));
    return v >= 0.5 && v <= 5 ? v : 1;
  } catch { return 1; }
}

/** Persisted "Show opponent skins" toggle. Defaults to ON (true) on anything missing/malformed. Best-effort. */
export function loadShowOpponentSkins(): boolean {
  try {
    return localStorage.getItem('ascent.showopponentskins') !== 'false';
  } catch { return true; }
}

/**
 * SKINS: record the player's equipped skins on a NEW run (handoff §5.6: history and replays use "the cosmetic
 * snapshot recorded for that run", never the current loadout). Read from the progression mirror of the live
 * account; nothing recorded when signed out or wearing nothing, so the run serializes exactly as before. Locked
 * in for the run: equipping mid-run changes the NEXT run.
 */
function recordRunCosmetics(run: RunState): RunState {
  const cosmetics = currentRunCosmetics();
  if (cosmetics) run.cosmetics = cosmetics;
  return run;
}

/** The cosmetic snapshot a run started now would record (null when signed out or wearing nothing). VERSUS sends it to
 *  the opponent through the room profile, so their screen shows this player's skins exactly as a lobby seat would. */
export function currentRunCosmetics(): ReturnType<typeof snapshotForRun> {
  const mirror = mirrorFor(currentProgressionUserId(), useProgression.getState().mirror);
  // TITLES (owner ask 2026-09-28): the equipped title rides the same snapshot, so opponents see the title worn
  // in THIS run. It lives on the profile, not the loadout rows, so it is folded in here.
  return snapshotForRun(withEquippedTitle(mirror?.loadout, mirror?.equippedTitleId));
}

/** Persisted auto-ramp toggle. Defaults to ON (true) on anything missing/malformed. Best-effort. */
export function loadCombatRampUp(): boolean {
  try {
    return localStorage.getItem('ascent.combatrampup') !== 'false';
  } catch { return true; }
}

// Save & continue (A3): the in-progress run is persisted to localStorage on every state change, so the
// player can quit mid-run and resume from the title. A finished run (victory/gameover) is not resumable —
// the save is cleared when the run ends. The run's action log rides along so board capture still works on a
// resumed run's finish. All best-effort — localStorage may be unavailable; failures never break play.
const SAVE_KEY = 'ascent.save';
// ACTIVE PLAY TIME (owner bug 2026-10-09, R-MATCH-LENGTH-01): the match length counts only the time the player is
// actually in the game (see activePlayClock.ts). Module-level like the replay frame clock; reset by every new run
// (`beginReplayCapture`), restored from the save on a resume (`activeMs` rides in `ascent.save`, so the time the
// app was closed is never observed), sampled by the heartbeat + visibility/focus listeners at the bottom of this
// file, and frozen at run end into the history entry / replay / practice row. Never reaches core/sim.
const activePlay = createActivePlayClock();
const activeNow = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);
/**
 * May this run occupy the save slot (and so be offered as Continue)? Only a STARTED, unfinished LOBBY run:
 * Play, Practice and the tutorial all carry `run.lobby`. A run without one is the retired 17-round course
 * (owner 2026-09-30: "remove the wave format option entirely"), and a Scene Builder run is disposable.
 */
export function isResumableRun(run: RunState): boolean {
  // VERSUS (2026-10-14) carries a display lobby (`versusLobby`) but never holds the slot: the match server owns recovery.
  if (!run.lobby || run.sandbox || run.mode === 'versus' || run.phase === 'gameover' || run.phase === 'victory') return false;
  // A game whose table is over, or whose own seat is out or placed, is over whatever its phase says (R-SESSION-CLEAR-02,
  // owner 2026-11-22): `advanceCombat` ends such a run, so a save that holds one is never a live match to Continue.
  const me = run.lobby.seats[0];
  return !run.lobby.finished && me?.alive !== false && me?.placement == null;
}
interface SavedGame { run: RunState; actions: Action[]; boards: BoardSnapshot[]; telemetry?: TelemetryLog; derive?: DeriveState; turnRemaining?: number; announced?: AnnouncedSlice; /** Active play ms so far (R-MATCH-LENGTH-01); absent on saves from before the clock. */ activeMs?: number; }
function loadSave(): SavedGame | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const save = parseSave(raw);
    // A save that fails the checks below is dropped from the slot (never offered as Continue).
    if (!save) { clearSave(); return null; }
    registerSavedSeatRuns(save.run); // CROSS-DEVICE SAVES: a run adopted from another device brings its seats
    return save;
  } catch { return null; }
}
/** Parse + validate one save string (the local slot at boot, or a cloud copy being adopted). Null = unusable:
 *  finished, the retired course format, or a card this build no longer has. Never touches storage. */
function parseSave(raw: string): SavedGame | null {
  try {
    const o = JSON.parse(raw) as { run: string; actions?: Action[]; boards?: BoardSnapshot[]; telemetry?: TelemetryLog; derive?: DeriveState; turnRemaining?: number; announced?: AnnouncedSlice; activeMs?: unknown };
    const run = deserialize(o.run, { turnRemaining: o.turnRemaining }); // heals older-schema saves (+ closes a Thymepiece window the saved clock is past)
    if (run.phase === 'gameover' || run.phase === 'victory') return null; // finished → not resumable
    // THE RETIRED COURSE (owner 2026-09-30, R-PERSIST-01): a save with no lobby is the old 17-round wave format
    // (a pre-fix phantom from quitting the hero picker, or a genuinely old run). Continue must never resume it,
    // so it is discarded here and no Continue is offered. Replays never read this slot, so they are untouched.
    if (!isResumableRun(run)) {
      console.warn('[ascent] discarding a saved run that is not a live lobby game (the retired course format, or a game that ended)');
      return null;
    }
    // A save can reference a card this build no longer has — a card deleted or renamed during content work, a
    // save carried between branches, or a patch that retired a card mid-run. `deserialize` deliberately doesn't
    // throw, so without this check the run loads and dies on the first `CARD_INDEX[id]` deref, deep in a render
    // (`shopView` reading `.spell` of undefined) with nothing pointing at the cause. Refusing the save turns an
    // unrecoverable white screen into "no Continue offered", which is the same contract `registerOpponents`
    // already applies to stale opponent boards. Found the hard way on 2026-07-22 by deleting a set-2 card while
    // a Scene Builder run holding it was autosaved.
    const missing = missingCardIds(run);
    if (missing.length > 0) {
      console.warn(`[ascent] discarding a saved run that references ${missing.length} card(s) this build no longer has:`, missing.join(', '));
      return null;
    }
    const activeMs = typeof o.activeMs === 'number' && Number.isFinite(o.activeMs) && o.activeMs >= 0 ? o.activeMs : undefined;
    return { run, actions: o.actions ?? [], boards: o.boards ?? [], telemetry: o.telemetry, derive: o.derive, turnRemaining: o.turnRemaining, announced: o.announced, ...(activeMs != null ? { activeMs } : {}) };
  } catch { return null; }
}
function writeSave(run: RunState, actions: Action[], boards: BoardSnapshot[] = [], telemetry?: TelemetryLog, derive?: DeriveState, turnRemaining?: number, announced?: AnnouncedSlice): void {
  // NEVER persist a Scene Builder run. It's a disposable dev rig with 999 Gold and hand-placed boards; letting
  // it reach the autosave overwrites the player's real in-progress run and offers the sandbox as "Continue"
  // (owner hit this on 2026-07-22 — a sandbox session clobbered a live save). The run is already flagged for us.
  if (run.sandbox) return;
  // Only a started LOBBY run is ever the save (R-PERSIST-01): the dormant throwaway behind the title is a
  // lobby-less `createRun`, and persisting it is exactly what offered a Continue into the old course format.
  if (!isResumableRun(run)) return;
  // CROSS-DEVICE SAVES (R-PERSIST-CLOUD-02): this device's copy was refused because the run moved to another
  // device. Writing it now would only bury the newer copy the player is about to load.
  if (cloudMovedLock) return;
  // `boards` rides along for the same reason `actions` does: it's what board capture reads when the run ends.
  // A lobby run captures its boards live instead of replaying for them (see `capturedBoards`), so without this
  // a quit-and-resume would finish the run having lost every board played before the reload.
  try {
    // `telemetry` rides along for the same reason `boards` does: it is captured live, so a quit-and-resume
    // would otherwise finish the run having lost every buy made before the reload.
    // `derive` rides along for the same reason `telemetry` does — a lobby run is OBSERVED LIVE (its replay
    // is not guaranteed faithful), so a quit-and-resume would otherwise lose every offer and buy seen
    // before the reload. Plain JSON by construction; see `DeriveState`.
    // `turnRemaining` rides along so a mid-turn Save & Quit resumes the recruit turn with the SAME seconds left
    // (owner ask 2026-08-24 — quitting at 51s must not come back at 0). Only `flushSave` (the mid-turn path)
    // passes it; the turn-boundary autosave omits it, so resuming from a boundary starts the next turn at full.
    // `announced` (the announcer's spoken lines, announcerSlice.ts) rides along so a Continue never replays a line.
    // `activeMs` (R-MATCH-LENGTH-01) rides along so a resume continues the match length from here: the hours the
    // app is closed are never observed. Omitted when unknown (a run resumed from a save that predates the clock).
    const activeMs = activePlay.read(activeNow());
    localStorage.setItem(SAVE_KEY, JSON.stringify({ run: serialize(run), actions, ...(boards.length ? { boards } : {}), ...(telemetry ? { telemetry } : {}), ...(derive ? { derive } : {}), ...(turnRemaining != null ? { turnRemaining } : {}), ...(announced ? { announced } : {}), ...(activeMs != null ? { activeMs } : {}) }));
  } catch { return; }
  persistSeatRecordings(run); // R-LOBBY-SERVE-01: the seats' boards travel with the save (written only when they grow)
  // CROSS-DEVICE SAVES: the local write above always comes first (offline play is unchanged). The cloud copy
  // follows at the start of each shop phase (a new run opens on one too); Save & Quit / tab hide push it from
  // `flushSave`. Fire-and-forget: the upload is async and never blocks this frame.
  noteLocalSave(runKeyOf(run));
  if (run.phase === 'recruit') void cloudSave.requestUpload();
}
function clearSave(): void {
  autosave.cancel(); // a write still waiting for idle time must not resurrect the run being cleared
  try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(SEAT_RUNS_KEY); } catch { /* ignore */ }
  noteLocalClear();
}

// ── CROSS-DEVICE SAVES (owner ask 2026-09-30, R-PERSIST-CLOUD-01..03; see cloudSave.ts) ─────────────────────
/** Set while this device's copy is known to be stale (the run moved to another device): nothing is saved. */
let cloudMovedLock = false;
/** The recordings behind a saved lobby's seats (R-LOBBY-SERVE-01, owner 2026-10-17: "we need the game serving
 *  integrity to be literally perfect"). A seat keeps only a `runKey` (recorded) or a seed + hero (generated), and a
 *  new session's pool is a different random sample and may run different code, so EVERY lobby save stores the boards
 *  themselves beside the save (`lobbySeatRecordings`): each recorded seat's whole run and each generated seat's built
 *  recording. Boot restores them before any driver is built (`registerSavedSeatRuns`), and a cloud copy carries them
 *  to another device. Written only when the bundle grows (a lobby's seats never change), never on every autosave. */
const SEAT_RUNS_KEY = 'ascent.save.seatruns';
let seatRunsMemo: { runKey: string; rec: LobbySeatRecordings; size: string } | null = null;
const seatRecSize = (r: LobbySeatRecordings): string => `${r.runs.length}:${r.hybrids.length}`;
function readStoredSeatRuns(key: string): LobbySeatRecordings | null {
  try {
    const stored = JSON.parse(localStorage.getItem(SEAT_RUNS_KEY) ?? 'null') as { runKey?: string; runs?: unknown; hybrids?: unknown } | null;
    if (stored?.runKey !== key) return null;
    return parseLobbySeatRecordings({ runs: stored.runs, hybrids: stored.hybrids });
  } catch { return null; }
}
/** The bundle for `run`'s lobby: what this session holds now, merged over what the slot already stored (a seat this
 *  session cannot resolve keeps its stored recording). Cheap after the first call: the pool pass only reruns while a
 *  recorded seat is still missing from the bundle. */
function seatRecordingsFor(run: RunState | null): LobbySeatRecordings | undefined {
  const lobby = run?.lobby;
  if (!run || !lobby) return undefined;
  const key = runKeyOf(run);
  const want = new Set(lobby.seats.filter((st) => st.kind === 'snapshot' && st.runKey).map((st) => st.runKey!));
  const prev = seatRunsMemo?.runKey === key ? seatRunsMemo.rec : readStoredSeatRuns(key);
  // Runs, merged by run key: the stored ones first (they are what this game has been fielding), then any this
  // session's pool adds. The pool pass only reruns while a recorded seat is still missing.
  const byKey = new Map<string, BoardSnapshot[]>();
  for (const r of prev?.runs ?? []) if (want.has(runKeyOfRun(r))) byKey.set(runKeyOfRun(r), r);
  if (byKey.size < want.size) for (const r of lobbySeatRuns(lobby)) if (!byKey.has(runKeyOfRun(r))) byKey.set(runKeyOfRun(r), r);
  // Generated recordings, merged by seed + hero: a stored one wins (the boards this game already fielded).
  const byHybrid = new Map<string, LobbySeatRecordings['hybrids'][number]>();
  for (const h of [...(prev?.hybrids ?? []), ...lobbyHybridRecordings(lobby, new Set(byKey.keys()))]) {
    if (!byHybrid.has(`${h.seed}|${h.heroId}`)) byHybrid.set(`${h.seed}|${h.heroId}`, h);
  }
  const rec: LobbySeatRecordings = { v: 1, runs: [...byKey.values()], hybrids: [...byHybrid.values()] };
  seatRunsMemo = { runKey: key, rec, size: seatRunsMemo?.runKey === key ? seatRunsMemo.size : '' };
  return rec;
}
function seatRunsFor(run: RunState | null): BoardSnapshot[][] | undefined { return seatRecordingsFor(run)?.runs; }
/** Persist the bundle beside the save when it has grown since the last write (a lobby's seats never change, so this
 *  writes a few times per game: the first save, then as the opening shop phase builds the generated recordings). */
function persistSeatRecordings(run: RunState): void {
  const rec = seatRecordingsFor(run);
  if (!rec || !seatRunsMemo) return;
  const size = seatRecSize(rec);
  if (seatRunsMemo.size === size) return;
  try {
    localStorage.setItem(SEAT_RUNS_KEY, JSON.stringify({ runKey: seatRunsMemo.runKey, runs: rec.runs, hybrids: rec.hybrids }));
    seatRunsMemo.size = size;
  } catch { /* storage full: a resume then resolves seats from the pool, and any stand-in is reported */ }
}
/** Boot: a saved lobby's seat recordings go back BEFORE any driver is built, so its seats resolve whatever the new
 *  session's pool sample holds (R-LOBBY-SERVE-01; before 2026-10-17 only a run adopted from another device did). */
function registerSavedSeatRuns(run: RunState): void {
  const rec = readStoredSeatRuns(runKeyOf(run));
  if (rec) restoreLobbySeatRecordings(rec);
}
/** Signed in with a REAL account (guests stay local-only: their account lives on one device). */
function cloudUserId(): string | null {
  const id = currentIdentity();
  return id && !id.anonymous ? id.userId : null;
}
const cloudSave = createCloudSave({
  // A SESSION game's per-round save goes to its session on the hub (R-SESSION-CF-01); every other call is Supabase's.
  api: sessionCloudSaveApi(supabaseCloudSaveApi(supabaseClient, cloudUserId)),
  userId: cloudUserId,
  readLocal: () => { try { return localStorage.getItem(SAVE_KEY); } catch { return null; } },
  seatRuns: () => seatRunsFor(useGame.getState().savedRun),
  seatHybrids: () => seatRecordingsFor(useGame.getState().savedRun)?.hybrids,
  onMoved: (current) => onCloudMoved(current),
  heldBySession: (runKey) => sessionGameForRunKey(runKey) !== null, // R-SESSION-CLEAR-02: its end always sends the clear
  progressOf: saveProgress, // R-SESSION-SAVE-MOVED-01: the title never adopts an older copy of this device's own game
});
// THE GAME SESSION's table pin (R-SESSION-CF-01) sends the same bundle the save carries.
setSessionSeatProvider((run) => { const r = seatRecordingsFor(run); return r ? { runs: r.runs, hybrids: r.hybrids } : undefined; });
/** Tests: the live sync service. */
export const cloudSaveForTests = (): typeof cloudSave => cloudSave;
// ── SETTINGS THAT FOLLOW THE ACCOUNT (R-SETTINGS-SYNC-01; see settingsSync/settingsSync.ts) ─────────────────
// The list is syncedSettings.ts plus the three settings this store holds. Read lazily (the store is not built yet here).
const settingsSync = createSettingsSync({
  api: supabaseSettingsSyncApi(supabaseClient),
  userId: cloudUserId,
  settings: () => [
    ...syncedSettings(),
    numberSetting('game.combatSpeed', 1, 0.5, 5, () => useGame.getState().combatSpeed, (v) => useGame.getState().setCombatSpeed(v)),
    boolSetting('game.combatRampUp', true, () => useGame.getState().combatRampUp, (v) => useGame.getState().setCombatRampUp(v)),
    boolSetting('cosmetics.showOpponents', true, () => useGame.getState().showOpponentSkins, (v) => useGame.getState().setShowOpponentSkins(v)),
  ],
  onApplied: noteSettingsApplied,
});
// Not in tests: the first look writes to localStorage 2 s after this file loads, in the middle of whichever test is running
// by then, and failed runs at random (R-CI-FLAKE-01). `settingsSync.test.ts` installs the triggers itself.
if (typeof window !== 'undefined' && import.meta.env?.MODE !== 'test') installSettingsSyncTriggers(settingsSync);
/**
 * THE PHASE-BOUNDARY AUTOSAVE, OFF THE FRAME (perf 2026-09-17). `writeSave` serializes the whole run + the
 * action log + the captured boards + the telemetry to JSON and pushes it through localStorage — and it ran
 * inside the dispatch's `store:set`, on the click that opened the shop or started the fight. It now runs on
 * idle time, at most `AUTOSAVE_IDLE_TIMEOUT_MS` later on a saturated thread, as its own task. The run object
 * it will write is the committed `next` (the reducer never mutates a state it has returned), so the bytes are
 * the same; only WHEN they hit disk moved. `flushSave` (quit / tab-hide) writes the LIVE state itself and
 * cancels this; `clearSave` cancels it. The window a crash could lose is the idle wait — a second or two of a
 * turn that the turn-boundary save never covered mid-turn anyway.
 */
export const AUTOSAVE_IDLE_TIMEOUT_MS = 1500;
const autosave = createDeferredWriter<Parameters<typeof writeSave>>((args) => {
  perfMonitor.measure('autosave', () => writeSave(...args));
}, AUTOSAVE_IDLE_TIMEOUT_MS);
const BOOT_SAVE = loadSave();
if (BOOT_SAVE) activePlay.restore(BOOT_SAVE.activeMs);
// THE RANKED ENTRY (owner 2026-10-11, R-RANK-06; rank/rankedEntry.ts): a session that closed on the ranked hero
// select left its commitment behind, and this launch reopens hero select on the SAME heroes. Dropped at no cost
// when this build can no longer offer them for that seed, or when the save already carries its run id (the hero
// was picked; only the cleanup write was lost).
const BOOT_ENTRY = loadRankedEntry((e) => {
  if (BOOT_SAVE?.run.runId === e.runId) return false;
  const offerable = new Set(playableHeroes(tribesForSeed(e.seed)).map((h) => h.id));
  return e.heroChoices.every((id) => offerable.has(id));
});

// ── REPLAY V2 (state replay, Phase A — docs/replay-v2-handoff.md §5) ──────────────────────────────────────
// The frame clock: `tMs` is cumulative ms from run start, accumulated as clamped deltas between committed
// actions (so a backgrounded tab or a paused dev session can't produce a negative step). Module-level, like
// the FX registries — wall-clock bookkeeping, not React state.
let replayLastFrameAt: number | null = null;
let replayElapsedMs = 0;
// The previous shop frame's full view — what the next per-action DELTA frame diffs against (every wave's
// `turnStart` is a full keyframe; the actions within the wave record only the top-level keys that changed).
let replayLastShopView: ShopView | null = null;
// The INSPECT TRAIL (owner ask 2026-08-19, literal 1:1): open/close events of the card-inspect overlay, on
// the SAME clock as the frames (replayClockTick below), coalesced + capped by `appendInspectEvent`. Module-
// level like the frame clock; reset alongside it in `seedReplayFrames`; attached to the ReplayV2 at run end.
let replayInspectTrail: InspectEvent[] = [];
/** Record one inspect open/close into the trail. Opens are deep-cloned — the CardView the panel renders is
 *  a small plain-JSON projection, and playback feeds it back to the store verbatim. */
function recordInspectEvent(view: CardView | null): void {
  // `skinArt` is a build-specific asset url (Card.tsx): never written into a replay, which renders the recorded
  // run's own skins instead (R-PROG-SKINS-17).
  const { skinArt: _skin, ...recorded } = view ?? ({} as CardView);
  void _skin;
  appendInspectEvent(replayInspectTrail, {
    tMs: replayClockTick(),
    inspect: view ? (structuredClone(recorded) as unknown as InspectSnapshot) : null,
  });
}
/** Record one free-cursor position into the trail (2026-09-19) — Recruit's pointermove calls this on the live
 *  recruit screen. Throttled inside `sampleCursor`; the clock tick is the same one the frames use. Never
 *  during playback (a viewer's mouse is not the recorded player's hand) and never in a sandbox/practice run
 *  (nothing will ever watch it). */
export function recordCursorSample(x: number, y: number): void {
  const st = useGame.getState();
  if (st.replaying || !runRecordsDraft(st.run)) return;
  sampleCursor(x, y, replayClockTick());
}
const replayNow = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);
/** REPLAY V2 (End of Turn, 2026-10-02): the frames-clock time End Turn was pressed, stamped by
 *  `preparePresentationAction` and consumed by the fight's frame at commit (`CombatFrame.eot.atMs`). Null when no
 *  End of Turn is being prepared (a plain `faceOmen` dispatch records no beats to replay). */
let pendingEotAtMs: number | null = null;
function replayClockTick(): number {
  const now = replayNow();
  if (replayLastFrameAt != null) replayElapsedMs += Math.max(0, now - replayLastFrameAt);
  replayLastFrameAt = now;
  return replayElapsedMs;
}
/** The frames' clock at `performance.now()` time `perfMs`, WITHOUT ticking it (the spectator stream's messages carry
 *  their own player-clock stamp, R-REPLAY-STREAM-01). Never before the last tick. */
function replayClockAt(perfMs: number): number {
  if (replayLastFrameAt == null) return replayElapsedMs;
  return replayElapsedMs + Math.max(0, perfMs - replayLastFrameAt);
}
/** Which runs record the SPECTATOR STREAM (R-REPLAY-STREAM-01): every run whose replay is kept and can be watched, the
 *  ranked lobby (drafted per round) and Practice (its replay rides its own row). Never a sandbox. */
function runRecordsStream(run: RunState): boolean {
  return !run.sandbox && (runRecordsDraft(run) || run.mode === 'practice');
}
installStreamRecorder({
  clockAt: replayClockAt,
  recording: () => {
    const st = useGame.getState();
    if (st.replaying || !runRecordsStream(st.run)) return null;
    return { wave: st.run.wave, shop: st.run.phase === 'recruit' };
  },
});
/** Whether the live screen should record the spectator stream now (Recruit subscribes the recorder while true). */
export const recordsStreamNow = (s: Pick<GameStore, 'replaying' | 'run'>): boolean => !s.replaying && runRecordsStream(s.run);
/** Reset the clock and seed a run's FIRST frame: the opening shop as a `turnStart` keyframe at tMs 0. Called
 *  by every run-creation path (and at boot for a restored save, whose earlier frames are gone → `partial`). */
function seedReplayFrames(run: RunState): ReplayFrame[] {
  replayLastFrameAt = replayNow();
  replayElapsedMs = 0;
  pendingEotAtMs = null;
  replayLastShopView = null;
  replayInspectTrail = [];
  resetCursorTrail();
  resetStream();
  if (run.phase !== 'recruit') return [];
  const first = shopFrameOf(run, 'turnStart', 0);
  replayLastShopView = first.view;
  return [first];
}

// ── REPLAY V2 (draft persistence — resume durability) ─────────────────────────────────────────────────────
// Frames are written per ROUND to IndexedDB so a quit/reload/tab-discard no longer amputates the recording.
// See `replay/replayDraft.ts` for the storage contract; everything here is the orchestration that owns the
// module-level clock and so cannot live in that module.
//
// All of it is BEST-EFFORT: every path swallows its own failure, downgrades the recording, and plays on.

/** The run whose draft the capture layer is currently writing (`draftRunId`), or null when not recording. */
let replayDraftId: string | null = null;
/** Highest wave already written to the draft — the round-boundary flush only writes what closed since. */
let replayPersistedWave = 0;
/** Why the current recording is short, when it is. Read at run end into the uploaded `ReplayV2`. */
let replayPartialReason: ReplayV2['partialReason'] | undefined;
/** Set once the boot hydration has settled, so a mid-run write can't race ahead of the restore and persist a
 *  wave chunk containing only the post-resume half of a round. */
let replayDraftReady = true;

function draftMeta(run: RunState): ReplayDraftMeta {
  const now = Date.now();
  return {
    runId: draftRunId(run), seed: run.seed, heroId: run.heroId, mode: run.mode ?? 'lobby',
    createdAtMs: now, updatedAtMs: now, currentWave: run.wave, schemaVersion: REPLAY_DRAFT_SCHEMA,
  };
}

/** Begin (or restart) a draft for a freshly created run, and garbage-collect stale ones. */
function startReplayDraft(run: RunState): void {
  replayPartialReason = undefined;
  replayDraftReady = true;
  replayPersistedWave = 0;
  if (!runRecordsDraft(run)) { replayDraftId = null; return; }
  replayDraftId = draftRunId(run);
  // A new run under a seed that already has a draft (a re-rolled seed, or a run discarded and restarted)
  // must not inherit the old one's rounds.
  void replayDrafts.remove(replayDraftId);
  void replayDrafts.gc(Date.now() - DRAFT_STALE_MS, replayDraftId);
}

/**
 * Persist the frames of one wave. Called at each round boundary for the wave that just CLOSED (immutable
 * from then on), and from `flushSave` for the wave in progress — the chunk REPLACES its predecessor, so the
 * partial flush is superseded rather than duplicated.
 *
 * Off the interaction path by construction: it is called once per round (and on hide/quit), never per action,
 * and the IndexedDB write itself is asynchronous.
 */
function persistReplayWave(run: RunState, frames: readonly ReplayFrame[], trail: readonly InspectEvent[], wave: number): void {
  if (!replayDraftId || !replayDraftReady) return;
  const chunk = splitIntoChunks(replayDraftId, frames, trail, takeCursorTrail(), takeStreamSegments()).find((c) => c.wave === wave);
  if (!chunk) return;
  const meta = { ...draftMeta(run), runId: replayDraftId, currentWave: run.wave };
  void replayDrafts.putChunk(meta, chunk).catch(() => { replayPartialReason ??= 'storage_failure'; });
}

/**
 * THE v2 state-replay payload of a finished run: the recorded frames + the recorded outcome. One builder for
 * every upload that carries a replay, so a ranked row (`run_telemetry.replay.v2`) and a practice row
 * (`practice_games.replay.v2`, owner ask 2026-09-27) are the same shape and play in the same viewer. The run's
 * `lobbyStrength` stamp is added by the caller when it has one (ranked only).
 */
function assembleReplayV2(next: RunState, o: {
  author: string; partial: boolean; frames: ReplayFrame[]; inspectTrail: InspectEvent[];
  cursorTrail: ReturnType<typeof takeCursorTrail>; placement: number; finalBoard: BoardSnapshot | null;
  /** The recorded spectator stream (R-REPLAY-STREAM-01), or null when none was recorded. */
  stream: ReplayStream | null;
  /** The run's frozen active play ms (R-MATCH-LENGTH-01); null = unknown (omitted from the payload). */
  activeMs: number | null;
}): ReplayV2 {
  return {
    version: 2,
    seed: next.seed, heroId: next.heroId, mode: next.mode ?? 'lobby',
    // The hero select's one re-roll (R-HERO-REROLL-01), when the run used it: the recording keeps its offer history.
    ...(next.heroReroll ? { heroReroll: next.heroReroll } : {}),
    author: o.author, patch: `${__APP_VERSION__}+${__BUILD_SHA__}`,
    createdAtMs: Date.now(),
    // THE match length (R-MATCH-LENGTH-01): active play time, not the frames' wall-clock span.
    ...(o.activeMs != null ? { activeMs: o.activeMs } : {}),
    // A recording that does not reach back to wave 1 — draft persistence missing or failed. Carry the
    // RANGE and the REASON, so a viewer can say "rounds 7-18 recorded" instead of implying the earlier
    // rounds were filtered out.
    ...(o.partial
      ? {
          partial: true as const,
          ...(firstRecordedWave(o.frames) != null ? { firstRecordedWave: firstRecordedWave(o.frames)! } : {}),
          partialReason: replayPartialReason ?? 'resumed_without_frames',
        }
      : {}),
    frames: o.frames,
    // The inspect trail (open/close events of the card-inspect overlay, same clock as the frames).
    ...(o.inspectTrail.length ? { inspectTrail: o.inspectTrail } : {}),
    // The free-cursor trail (2026-09-19) — optional, the version stays 2. Left out when the spectator stream is recorded:
    // the stream carries the same hand at 60 Hz and the viewer plays it instead (R-REPLAY-PLAYBACK-01).
    ...(o.cursorTrail.length && !o.stream ? { cursorTrail: o.cursorTrail } : {}),
    // The spectator stream (2026-10-22, R-REPLAY-STREAM-01) — optional, the version stays 2.
    ...(o.stream ? { stream: o.stream } : {}),
    result: {
      placement: o.placement,
      record: runRecord(next),
      // `ratingDelta` + `rank` are patched in by `applyRankOutcome` once the server confirms.
      finalBoard: o.finalBoard,
    },
  };
}

/** Drop the draft once its recording has been assembled for upload — or when the run is discarded. */
function discardReplayDraft(): void {
  const id = replayDraftId;
  replayDraftId = null;
  if (id) void replayDrafts.remove(id);
}

/** THE run-creation entry point for capture: reset the clock + seed the first frame (`seedReplayFrames`) and
 *  open this run's draft. Every `newRun` / `newLobbyRun` / tutorial / sandbox path goes through here, so a
 *  new mode can never be added that records frames but forgets to persist them. */
function beginReplayCapture(run: RunState): ReplayFrame[] {
  // A fresh run reuses uids from scratch (createRun resets the counter), so clear the milestone-badge FX latch
  // here — the one chokepoint every new-run path shares — or a low uid from this run inherits a prior run's
  // ≥5000 latch and wears the blue ring without being a milestone unit (owner report 2026-09-23).
  resetMilestoneLatches();
  // A new run's match length starts at zero. Paused here: the store has not shown the run yet, so the
  // subscription at the bottom of this file starts it the moment the run is on screen.
  activePlay.reset(activeNow(), false);
  const frames = seedReplayFrames(run);
  startReplayDraft(run);
  return frames;
}

/**
 * ROUND BOUNDARY: write every wave that has closed since the last write.
 *
 * A closed wave is immutable — the only late mutation a frame receives is the combat frame's `resolveLost`
 * patch, which lands on the settle action DURING combat, i.e. before the flip to the next shop. So one write
 * per round, of a chunk that never has to be revisited.
 */
function persistClosedWaves(run: RunState, frames: readonly ReplayFrame[], trail: readonly InspectEvent[]): void {
  if (!replayDraftId || !replayDraftReady) return;
  const open = run.wave; // the wave now in progress — still mutable, written by `flushSave` instead
  const chunks = splitIntoChunks(replayDraftId, frames, trail, takeCursorTrail(), takeStreamSegments());
  const meta = { ...draftMeta(run), runId: replayDraftId, currentWave: open };
  for (const chunk of chunks) {
    if (chunk.wave >= open || chunk.wave <= replayPersistedWave) continue;
    void replayDrafts.putChunk(meta, chunk).catch(() => { replayPartialReason ??= 'storage_failure'; });
    replayPersistedWave = Math.max(replayPersistedWave, chunk.wave);
  }
}

/**
 * BOOT: restore a resumed run's earlier frames.
 *
 * `seedReplayFrames(BOOT_SAVE.run)` has already placed a `turnStart` keyframe at tMs 0 for the wave the
 * player is coming back on. This loads the persisted rounds and splices them IN FRONT of it, shifting the new
 * session's frames along the cumulative clock so the two halves form one monotonic timeline with a single
 * human-sized beat (`RESUME_GAP_MS`) at the seam — never the real hours the tab was closed.
 *
 * Deliberately tolerant of arriving late: the shift is applied to whatever is in memory at that moment, so a
 * player who somehow acted before the read completed keeps their frames, correctly placed.
 */
async function hydrateReplayDraft(run: RunState): Promise<void> {
  if (!runRecordsDraft(run)) { replayDraftId = null; return; }
  const runId = draftRunId(run);
  replayDraftId = runId;
  replayDraftReady = false;
  replayPersistedWave = 0;
  try {
    const draft = await replayDrafts.load(runId);
    const restored = draft ? mergeDraftChunks(draft.chunks) : { frames: [], inspectTrail: [], cursorTrail: [], stream: [] };
    const frames = trimToBaseline(restored.frames);
    if (frames.length === 0) {
      // Nothing usable: a pre-persistence run, a cleared browser store, or a draft that failed validation.
      replayPartialReason = 'resumed_without_frames';
      return;
    }
    const offset = lastRecordedTMs(frames, restored.inspectTrail, restored.cursorTrail, restored.stream) + RESUME_GAP_MS;
    replayElapsedMs += offset; // the live clock continues from where the recording left off
    replayInspectTrail = [...restored.inspectTrail, ...shiftInspect(replayInspectTrail, offset)];
    // The cursor trail: this session's samples so far shift along with the frames, behind the restored ones.
    shiftCursorTrail(offset);
    const sinceBoot = takeCursorTrail(Number.MAX_SAFE_INTEGER);
    resetCursorTrail([...restored.cursorTrail, ...sinceBoot]);
    // The spectator stream likewise: this session's segments move along, the restored rounds go in front.
    prependStream(restored.stream, offset);
    useGame.setState((st) => ({
      replayFrames: [...frames, ...shiftFrames(st.replayFrames, offset)],
      // The recording now reaches back to its earliest persisted round. It is only still `partial` if that
      // round is not wave 1 — i.e. part of the history predates persistence or was lost.
      replayPartial: (firstRecordedWave(frames) ?? run.wave) > 1,
    }));
    if ((firstRecordedWave(frames) ?? 1) > 1) replayPartialReason = 'resumed_without_frames';
    replayPersistedWave = Math.max(0, run.wave - 1); // the restored rounds are already written
  } catch {
    replayPartialReason = 'storage_failure';
  } finally {
    replayDraftReady = true;
  }
}

/** How long a Continue waits for the opponent pool when a save's own seat recordings cannot resolve a seat. */
const RESUME_POOL_WAIT_MS = 8000;

/**
 * RESUME A LOBBY'S SEATS FROM THE BOARDS IT WAS PLAYING (R-LOBBY-SERVE-01, owner 2026-10-17: "we need the game serving
 * integrity to be literally perfect"). The save's own seat recordings were restored at boot, so normally every seat
 * resolves and the drivers are warmed at once. A save from before 2026-10-17 carries none: its recorded seats can only
 * resolve from this session's pool, so their drivers are NOT built until the pool has loaded (bounded), and a seat
 * still unresolved after that is a stand-in, reported rather than silent (`lobbyStandIns`, run telemetry `standIns`).
 */
function resumeLobbySeats(run: RunState): void {
  const lobby = run.lobby;
  if (!lobby) return;
  if (lobbyStandIns(lobby).length === 0) { warmLobbyDrivers(run); return; }
  const loader = opponentPoolLoader();
  const wait = loader
    ? Promise.race([loader.ensure().then(() => undefined), new Promise<void>((r) => setTimeout(r, RESUME_POOL_WAIT_MS))])
    : Promise.resolve();
  void wait.then(() => {
    const live = useGame.getState().run;
    if (live.seed !== run.seed || !live.lobby) return; // the player has moved on to another game
    const lb = live.lobby;
    resetLobbyDrivers(lb.seats.filter((st) => st.kind === 'snapshot')); // drop any stand-in built while waiting
    const missing = lobbyStandIns(lb);
    if (missing.length && import.meta.env.DEV) {
      console.warn('[lobby] recorded seats served by a stand-in (their runs are in neither the save nor the pool):', missing.map((st) => `${st.label} ${st.runKey}`));
    }
    warmLobbyDrivers(live);
  });
}

/** How long one slice of a seat's build works before it gives the frame back (ms), and the longest a slice waits on a
 *  busy page. The action that crosses the line still finishes, so a slice can run a few ms over. */
const SEAT_SLICE_MS = 1.5;
const SEAT_SLICE_TIMEOUT_MS = 250;

/**
 * Build the lobby's opponent drivers during the OPENING SHOP PHASE, one seat per idle slice.
 *
 * A generated seat's board comes from an autoplayed run (~100ms each, seven of them). Built eagerly they froze
 * the hero-select → game transition; built lazily they all land at once inside round 1's combat. Neither is a
 * moment the player is willing to lose. The opening shop phase is: the run is on screen and interactive, the
 * work has ~30s of slack, and `warmLobbySeat` is idempotent — so a seat the player reaches first simply finds
 * its driver already built.
 *
 * A seat is built a few ms at a time (R-PERF-SEAT-SLICES-01): in one piece it was a 50-100 ms block, 12 or more
 * dropped frames at 240 Hz, seven times over.
 *
 * Best-effort by design. Every seat this misses is built on demand exactly as before.
 */
function warmLobbyDrivers(run: RunState): void {
  const lobby = run.lobby;
  if (!lobby) return;
  const queue = lobby.seats.map((_, i) => i).filter((i) => i > 0); // seat 0 is the player — no driver
  const idle = (cb: () => void): void => {
    // `requestIdleCallback` yields to anything the player is doing; the timeout stops a busy shop phase from
    // starving it into round 1. Safari <16.4 has no rIC — a macrotask is a fine substitute here.
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => cb(), { timeout: SEAT_SLICE_TIMEOUT_MS });
    else setTimeout(cb, 0);
  };
  const step = (): void => {
    const i = queue[0];
    if (i === undefined) return;
    const until = performance.now() + SEAT_SLICE_MS;
    let done = true;
    // Labelled (desktop jank pass 2026-10-18): a generated seat's build is one ~100 ms block, and unlabelled it showed
    // in the perf monitor as an anonymous long task in the first shop, blamed on whatever input came last.
    try { done = perfMonitor.measure('lobby:warm-seat', () => warmLobbySeatStep(lobby, i, () => performance.now() < until)); } catch { /* a seat that won't build is built on demand later, or skipped */ }
    if (done) queue.shift();
    idle(step);
  };
  idle(step);
}

/**
 * Build the run's END-STATE board for the leaderboard / Career / Recent Games: a snapshot of the post-combat
 * `run.board` (combat carry-backs already baked in), with each minion enriched by the same live view the end
 * screen shows — final Attack/Health incl. run-wide auras + the live, scaling rule text — so the static
 * leaderboard/Career cards read the end-of-run magnitude rather than the printed base. Null for an empty board.
 *
 * THE FINAL BOARD IS THE POST-SETTLE BOARD (owner ask 2026-09-21, replacing the 2026-08 "board WITH its
 * Start-of-Combat buffs" ask). It is exactly the board the NEXT shop would have opened with: every gain the
 * last combat carried back through `settleCombat` (Engraved / Permanent keyword growth, Ruby carry-backs,
 * Pummel payouts, per-instance accruals) is on it, and nothing combat-only is — a plain Start-of-Combat +N/+N on
 * a non-Engraved body, a combat-granted shield or keyword, a Start-of-Combat summon (a token with no run card).
 * The run-end block is reached only through `resolveCombat`, which settles the last combat before `advanceCombat`
 * flips the phase, so `run.board` here is already settled; the DEV warn at the seam pins that assumption.
 */
function endStateBoard(run: RunState): BoardSnapshot | null {
  if (run.board.length === 0) return null;
  const snap = snapshotBoard(run);
  snap.minions = snap.minions.map((m, i): BoardMinion => {
    const card = run.board[i];
    if (!card) return m;
    const view = liveBoardView(card, run);
    return {
      ...m,
      attack: view.attack,
      health: view.health,
      ...(view.text ? { text: view.text } : {}),
      ...(view.goldenText ? { goldenText: view.goldenText } : {}),
      // Bake the IDENTITY too, not just the rule text (2026-08-20). This snapshot is read back by whatever
      // build opens the Career/Leaderboard — which is not necessarily the build that wrote it — so anything
      // the reader would otherwise look up in its own CARD_INDEX has to travel with the row.
      ...(view.name ? { name: view.name } : {}),
      ...(view.tribe ? { tribe: view.tribe } : {}),
    };
  });
  snap.power = snap.minions.reduce((sum, m) => sum + m.attack + m.health, 0);
  return snap;
}

/**
 * MATCH DETAILS for a finished lobby run (owner ask 2026-09-28): every seat, its placement or that it was still
 * standing, and the board it had at the moment this run ended. Called ONCE, inside the deferred run-end blocks
 * (never on the click that ended the run): recorded seats are cheap lookups, but a driver the session has not
 * built yet costs a rebuild. Best-effort: a failure costs the Match details button, never the end screen.
 */
function matchDetailsOf(
  run: RunState, author: string, finalBoard: BoardSnapshot | null, placement: number | null, selfRunKey?: string,
  selfStrength?: { value: number | null; rounds: { round: number; value: number }[] } | null,
): MatchDetails | null {
  if (!run.lobby || placement === null || placement <= 0) return null;
  try {
    const titleId = mirrorFor(currentProgressionUserId(), useProgression.getState().mirror)?.equippedTitleId ?? null;
    return buildMatchDetails(run.lobby, {
      name: author, placement, selfBoard: finalBoard, selfCosmetics: finalBoard?.cosmetics ?? run.cosmetics ?? null, titleId, selfRunKey,
      selfAncient: ancientSnapshotOf(run) ?? null, // R-ANCIENTS-RELEASE-04: the picked Ancient rides the match record
      ...(selfStrength ? { selfStrength } : {}),
      strengthHistogram: (setId) => strengthHistogram(setId ?? run.setId), // opponents' round strip: each board ranked among its own Location's
      // MID GAME STRENGTH and FINAL BOARD STRENGTH (R-RESULTS-STRENGTH-MID-01, -FINAL-01): what the background scorer has.
      midRounds: midGameRoundsOf(run.seed),
      finalWins: finalWinsOf(run.seed),
    });
  } catch (e) {
    if (import.meta.env.DEV) console.warn('[run-end] match details could not be assembled', e);
    return null;
  }
}


/** Zustand's setter, narrowed — the helper below needs it only for deferred (post-run) writes. */
type StoreSet = (partial: Partial<GameStore> | ((st: GameStore) => Partial<GameStore>)) => void;

/**
 * BEAT CHOREOGRAPHER PR 3 — the SHARED commit path (blueprint §5.5).
 *
 * Everything that must happen exactly once when an action resolves: action SFX, phase marker, fight-result
 * ledger, telemetry, derivation, captured boards, run-end handling, replay log, autosave, batch publication.
 *
 * It was inline in `dispatch`, which meant the prepared End-of-Turn transaction (resolve now, animate, commit
 * after playback) would have had to DUPLICATE ~200 lines of it — and any divergence would show up as a run
 * that telemetered twice, or a fight recorded twice, or an autosave that never happened. Extracting it is
 * what makes "resolve gameplay exactly once, commit through one path" true rather than aspirational.
 *
 * Pure w.r.t. the run: it derives the next store slice from (state, action, resolved next) and never resolves
 * gameplay itself. `set` is passed in for the DEFERRED run-end work only (a `setTimeout` that must never
 * hitch the end screen).
 */
function commitResolvedAction(
  s: GameStore,
  action: Action,
  next: RunState,
  batch: PresentationBatch | null,
  captureBeats: boolean,
  set: StoreSet,
): Partial<GameStore> {
    // VERSUS (2026-10-13): an End Turn that parked its side lands the server's fight in this same commit.
    next = versusLand(reduce, action, next);
    // GOD MODE (owner 2026-10-08): the wallet refills. Only when the reducer actually changed the run, so a refused
    // action stays a no-op (no phantom replay action, no re-render). Covers dispatch AND commitPresentationAction
    // (End Turn) — both funnel through here. BEFORE `actionSfx`, so the sound sees the final run.
    if (next !== s.run && next.godMode === true && next.phase === 'recruit' && next.embers < 900) {
      next = { ...next, embers: GOD_MODE_GOLD };
    }
    actionSfx(action, s.run, next);
    // WP C — the always-on rolling action window (bug-report/actionRing.ts): record this accepted action's
    // reproduction rails (rng cursor before + state hashes) into the memory-only ring. Purely observational
    // (reads the states this path already holds, AFTER resolution — nothing it does can reach gameplay). The
    // hashes themselves are computed on idle time (perf 2026-09-17) — the push here is a few object writes.
    // Each commit step below carries its own `commit:*` span, so `store:set`'s self time can be attributed.
    perfMonitor.measure('commit:actionRing', () => recordActionEntry(s.run, action, next, batch));
    // Phase flips are where both real captures put their bad frames — annotate them so a spike in the
    // log can be read as "this was the shop opening" rather than an unexplained gap.
    if (next.phase !== s.run.phase) perfMonitor.mark(`phase:${s.run.phase}->${next.phase}`);
    // (The per-board `board_results` ledger write that lived here is gone (owner 2026-10-14, R-LEDGER-01). It was
    // the retired course mode's: it credited the fight to `nextOpponent(run)`, the wave-first POOL pick, which a
    // lobby never fights (a lobby serves the paired seat), so every lobby and tutorial round wrote a row against a
    // board nobody faced. The lobby's real per-fight record is `recordLobbyFights` at run end.)
    // LOBBY: capture this wave's board NOW, at the same point `replayRun` would have (`faceOmen` landed and
    // the combat resolved), so the run never has to be replayed for its boards when it ends. Costs one
    // `snapshotBoard` per round; replaying for the same result costs ~20 s of re-simulated opponent seats.
    // Fold this action into the live acquisition log. Mutates in place and returns the same object — this
    // runs on EVERY dispatched action, so it must not allocate (nothing subscribes to it either). Computed
    // HERE, above the run-end block, so the deferred upload closure below can capture it.
    const telemetryLog = perfMonitor.measure('commit:telemetry', () => recordTelemetryAction(s.telemetryLog, s.run, action, next));
    // …and the richer derivation, from the SAME (before, action, after) triple. Mutates in place and
    // returns the same object, exactly like the log above — this runs per dispatched action (a click),
    // never per frame, so its cost is a handful of object touches at human cadence.
    const deriveState = perfMonitor.measure('commit:derive', () => observeAction(s.deriveState, s.run, action, next));
    // REPLAY V2 (inspect trail): every dispatched action closes the inspect overlay (`inspect: null` in the
    // return below) — record that IMPLICIT close so the trail is self-contained (a seek's "latest event
    // at-or-before T" is then always the truth, never a resurrected stale open). Ticked BEFORE the frame's
    // own clock tick so the close lands at-or-before the frame it coincides with. Zero-cost when closed.
    if (s.inspect) recordInspectEvent(null);
    // REPLAY V2 (Phase A — capture). One frame per state-changing action, all DEEP-CLONED at capture
    // (`projectShopView` / `combatFrameOf` structuredClone internally): the reducer shares `lastCombat` /
    // `servedBoards` by reference and mutates boards in place, so a shallow capture would let later turns
    // corrupt earlier frames. The no-change path (`next === s.run`) stays zero-cost.
    let replayFrames = s.replayFrames;
    if (next !== s.run) perfMonitor.measure('commit:replayFrame', () => {
      const tMs = replayClockTick();
      // The fight's cost settles on `settleCombat`/`resolveCombat` (lobby: via the seat sync), NOT at
      // `faceOmen` — so the fight's frame is patched here with what it actually cost. Armor absorbs first,
      // so the loss is the TOTAL health delta (armor + Resolve), the same number the table's −X floats show.
      const healthLost = s.run.phase === 'combat'
        ? Math.max(0, (s.run.resolve + s.run.armor) - (next.resolve + next.armor))
        : 0;
      if (healthLost > 0) {
        for (let i = replayFrames.length - 1; i >= 0; i--) {
          const f = replayFrames[i];
          if (f?.kind === 'combat') {
            replayFrames = [...replayFrames];
            replayFrames[i] = { ...f, resolveLost: f.resolveLost + healthLost }; // accumulate: a fight's cost may land across two settle steps
            break;
          }
        }
      }
      if (action.type === 'faceOmen' && next.lastCombat) {
        // A fight resolved: record it verbatim (the full CombatResult, minus oddsInput), stamped with the
        // pairing the pre-action state used.
        // …and the End of Turn that led into it, AS PLAYED (owner report 2026-10-02): the batch the Choreographer
        // animated before this commit. Without it the replay jumps from the last shop action straight to the
        // fight, and every End-of-Turn beat (Lasting Cadence's Rallies, rune payouts, minion procs) is gone.
        const cf = combatFrameOf(s.run, next, tMs);
        const eot = eotRecordOf(batch, Math.min(pendingEotAtMs ?? tMs, tMs), next);
        pendingEotAtMs = null;
        if (eot) cf.eot = eot;
        replayFrames = [...replayFrames, cf];
      } else if (next.phase === 'recruit' && s.run.phase !== 'recruit') {
        // Combat → recruit flip: the new shop opening is its own `turnStart` KEYFRAME (a full view).
        const frame = shopFrameOf(next, 'turnStart', tMs);
        replayLastShopView = frame.view;
        replayFrames = [...replayFrames, frame];
        // The closed round's cursor samples are simplified ONCE here (never per move), then …
        closeCursorWave();
        // …the round that just closed is now immutable → write it to the draft. One IndexedDB write per
        // round, at the one moment of the loop the player is not mid-interaction.
        persistClosedWaves(next, replayFrames, replayInspectTrail);
      } else if (next.phase === 'recruit' && s.run.phase === 'recruit') {
        // DRAG PATH (owner ask 2026-08-19, "1:1 hands"): when this action was drag-driven (a drop dispatched
        // it), attach the recorded pointer path so playback can ghost the card along it. Take-and-clear with
        // a staleness window, so an aborted drag never mislabels a later same-typed action. `dragTraceOf` hands the
        // spectator tap (`tapAct`, after this commit) the SAME path (R-REPLAY-DRAG-SHARED-01).
        const dragPath: DragPath | null = dragTraceOf(action);
        // An ordinary recruit action: a DELTA against the previous frame's view (§8 — measured: full views
        // are ~7 KB and a human run takes ~250 actions; deltas keep the payload in the hundreds of KB).
        if (replayLastShopView) {
          const d = deltaShopFrameOf(replayLastShopView, next, action.type, tMs, causeIndexOf(action));
          if (dragPath) d.frame.drag = dragPath;
          replayLastShopView = d.view;
          replayFrames = [...replayFrames, d.frame];
        } else {
          const frame = shopFrameOf(next, action.type, tMs, causeIndexOf(action)); // no baseline (shouldn't happen) → keyframe
          if (dragPath) frame.drag = dragPath;
          replayLastShopView = frame.view;
          replayFrames = [...replayFrames, frame];
        }
      }
    });
    // ACTIVE PLAY TIME (R-MATCH-LENGTH-01): the run just ended → freeze its length NOW (the uploads below are
    // deferred, and the end screen must not keep adding to it). Null = unknown (resumed from a pre-clock save).
    const endedActiveMs = (next.phase === 'gameover' || next.phase === 'victory') && s.run.phase !== 'gameover' && s.run.phase !== 'victory'
      ? activePlay.freeze(activeNow()) : null;
    // "Calculating Score": set (in the slice this commit returns) when this action ended a lobby game whose scoring is
    // still running; see the run-end block below.
    let runScoringStart: { done: number; total: number } | null = null;
    // EMOTES (owner 2026-10-13): the shop emotes used this turn ride the round's board (emotes/emoteRecording.ts).
    const capturedBoards = action.type === 'faceOmen' && next !== s.run && next.lastCombat && next.mode === 'lobby'
      ? [...s.capturedBoards, withRecordedEmotes(snapshotBoard(next), next.sandbox ? [] : takeShopEmotes(next.wave))]
      : s.capturedBoards;
    // BOARD STRENGTH (R-LOBBY-09): score each captured board in idle time, from the moment it is captured, so the
    // run-end uploads never wait for it. Every captured board is offered (the scorer skips the ones it has), which
    // also catches up the boards of a game resumed from a save. Rated lobbies only: the boards the pool receives.
    if (capturedBoards !== s.capturedBoards && !next.sandbox) {
      const scorer = boardStrengthScorer();
      for (const b of capturedBoards) scorer.enqueue(next.seed, { ...b, setId: next.setId });
      // MID GAME + FINAL BOARD STRENGTH: each of your boards also fights the 100 boards of its round's set (rounds
      // 1 to 15; a board already queued is skipped), so your final board is scored whenever the game ends.
      for (const b of capturedBoards) queueOwnBoard(next.seed, { ...b, setId: next.setId });
    }
    // MID GAME STRENGTH: the recorded opponents' round 7, 8 and 9 boards are known from the start, so they are queued
    // at the first End Turn of the game (or of a resumed session) and scored in the background long before the game
    // ends. Once per game; off this click (the lookups are cheap, but nothing rides an End Turn that need not).
    if (action.type === 'faceOmen' && next !== s.run && next.lobby && !next.sandbox) {
      const lobby = next.lobby;
      const seed = next.seed;
      setTimeout(() => { try { queueMidGameOpponents(seed, lobby); } catch { /* a seat that cannot be read has no Mid Game Strength */ } }, 0);
    }
    // FINAL BOARD STRENGTH, EARLY (R-PERF-RUN-END-RECORD-01): a seat knocked out this round has its final board for
    // good, so it is queued now, in idle time (reading a seat's board can cost a driver rebuild, and the fight's end is
    // on screen), and scored in the background. The game end then only has the seats still standing left to score,
    // which is all the run-end record waits for. Lobby and Practice games (the two that score), never a sandbox.
    if (next.lobby && next.lobby !== s.run.lobby && !next.sandbox && (next.mode === 'lobby' || next.mode === 'practice')
      && next.lobby.seats.some((seat, i) => i > 0 && seat.eliminatedRound !== undefined && s.run.lobby?.seats[i]?.eliminatedRound === undefined)) {
      const lobby = next.lobby;
      const seed = next.seed;
      browserIdle.schedule(() => { try { perfMonitor.measure('strength:final-early', () => queueKnockedOutFinalBoards(seed, lobby)); } catch { /* a seat that cannot be read has no number */ } }, 2000);
    }
    // A run just ended → capture its boards into the library (loaded into the opponent pool next
    // startup, so you face boards you actually built). Deferred so it never hitches the end screen.
    // PRACTICE runs are read-only against the snapshot DB: they fight real captured boards but never
    // write back (no local capture, no shared upload, no leaderboard) — only scored Ascent runs do.
    if (
      (next.phase === 'gameover' || next.phase === 'victory') &&
      s.run.phase !== 'gameover' &&
      s.run.phase !== 'victory' &&
      next.mode !== 'practice' &&
      next.mode !== 'tutorial' && // the TUTORIAL never rates, uploads, or records a career run (it carries a lobby, so it must be excluded here or its placement would move MMR)
      next.mode !== 'gauntlet' && // …nor does a GAUNTLET stage (a lobby too): its only run-end write is the local clear below
      next.mode !== 'versus' && // …nor VERSUS (its two-seat display lobby is never a table: no boards, rating, history or Hall)
      // A SANDBOX run never captures boards, rates, or uploads telemetry/history — the mode gates above used
      // to imply this (the rig only ever created 'practice' runs), but a loaded bug scenario (PR 4) keeps its
      // original mode, so a replayed lobby/ascent incident would otherwise upload on finish.
      !next.sandbox
    ) {
      // `mode` is load-bearing: a lobby run replayed as an Ascent run diverges immediately, so its captured
      // boards were wrong. See `saveRunBoards`.
      // The action log + seed reconstruct this run's boards (non-lobby) and its balance telemetry
      // (`reconstructRunTelemetry`). It is NOT a faithful spectator replay — that needs state replay, see
      // docs/replay-v2-handoff.md.
      const replay = { seed: next.seed, heroId: next.heroId, mode: next.mode, actions: [...s.replayActions, action] };
      // A LOBBY run already holds its boards (captured live above) and must NOT be replayed for them —
      // replaying re-simulates seven opponent seats and froze the end screen for ~20 s.
      const lobbyBoards = next.mode === 'lobby' ? capturedBoards : null;
      const setId = next.setId;
      // An unnamed (anonymous) player is ASSIGNED a stable temp handle keyed on their account id, so their
      // leaderboard row + captured boards carry a friendly name instead of a blank (owner ask 2026-08-10).
      // It's overwritten the moment they set a real name.
      const author = s.playerName || tempHandle(s.account.userId);
      const heroOffer = s.lastHeroOffer;
      // Copied SYNCHRONOUSLY — the module-level trail resets the moment a new run seeds, and the v2 assembly
      // below runs deferred. Events are capture-owned clones, so sharing them into the copy is safe.
      const inspectTrail = replayInspectTrail.slice();
      // …and the cursor trail, capped to `CURSOR_TRAIL_MAX` (thinned uniformly beyond).
      const cursorTrail = takeCursorTrail();
      // …and the spectator stream (R-REPLAY-STREAM-01): closed rounds by reference, the open one copied.
      const stream = takeStream();
      // Capture locally (→ this browser's pool next launch) AND push to the shared backend (→ everyone's pool).
      // A victory also logs a leaderboard run (its final warband for the hover). Deferred so it never hitches
      // the end screen; all best-effort and never throw.
      // OFFLINE = UNRATED (owner 2026-09-28): a lobby with no recorded player run at the table ranks nothing.
      const unratedLobby = next.mode === 'lobby' && !!next.lobby && lobbyIsUnrated(next.lobby);
      // UNRANKED (R-UNRANKED-04): the queue this game was played in rides every record of it (boards, Career, telemetry),
      // so the weekly Aether Cup can tell Ranked from Unranked. Null for anything that is not a lobby game.
      const queue = lobbyQueueOf(next);
      const unrankedGame = queue === 'unranked' || lobbyIsUnranked(next.lobby);
      // BOARD STRENGTH (R-LOBBY-09): the uploads below carry each board's score and the history freezes the run's
      // percentile, so they go out once the scores are in. That is at once in practice (every board but the last
      // was scored rounds ago, the last one during its combat); a slow machine waits at most
      // STRENGTH_RUN_END_WAIT_MS, then goes without the missing scores (those boards stay unscored, nothing shows).
      const strengthSeed = next.seed;
      // Any captured board not offered yet (normally none) joins the queue first.
      const strengthScorer = boardStrengthScorer();
      if (lobbyBoards) for (const b of lobbyBoards) strengthScorer.enqueue(strengthSeed, { ...b, setId });
      // STRENGTH V2 (owner 2026-11-16): a game that reached round 7 is scored IN FULL before it uploads. Its final
      // board keeps being fielded after its recording ends, so it is also scored against every later reference round
      // (the carried scores). The game is over, so the work leaves the idle queue for short back-to-back slices, and
      // the end screen holds Continue behind "Calculating Score" (`runScoring`) until it is done or the cap passes.
      const scoreInFull = shouldScoreRunEnd(next, lobbyBoards);
      const lastCaptured = finalBoardOf(lobbyBoards);
      if (scoreInFull && lastCaptured) strengthScorer.enqueueCarried(strengthSeed, { ...lastCaptured, setId }, STRENGTH_REF_LAST_ROUND);
      if (lobbyBoards) strengthScorer.rush(strengthSeed);
      let stopScoringProgress = (): void => {};
      if (scoreInFull && strengthScorer.pending(strengthSeed) > 0) {
        runScoringStart = strengthScorer.progress(strengthSeed);
        const tick = setInterval(() => set({ runScoring: strengthScorer.progress(strengthSeed) }), 100);
        stopScoringProgress = () => clearInterval(tick);
      }
      // MID GAME STRENGTH: anything still to fight (a game that ended on rounds 7 to 9, or a seat queued late) runs now;
      // the record below waits for it, capped. Normally there is nothing left.
      if (lobbyBoards && !next.sandbox) for (const b of lobbyBoards) queueOwnBoard(strengthSeed, { ...b, setId });
      if (next.lobby && !next.sandbox) { try { queueMidGameOpponents(strengthSeed, next.lobby); } catch { /* see above */ } }
      // FINAL BOARD STRENGTH: which board each seat shows is only known now, so the final boards are queued here
      // (100 fights a seat), a task later: reading a generated seat's board can cost a driver rebuild, which must
      // not ride the click that ended the game.
      const ownBoards = lobbyBoards ? lobbyBoards.map((b) => ({ ...b, setId })) : null;
      const endLobby = next.lobby ?? null;
      const midReady = next.sandbox ? Promise.resolve() : new Promise<void>((resolve) => {
        setTimeout(() => {
          try { queueFinalBoards(strengthSeed, endLobby, ownBoards); } catch { /* a seat that cannot be read has no number */ }
          void roundScoresSettled(strengthSeed).then(resolve);
        }, 0);
      });
      const noScores = Promise.resolve(new Map<number, StrengthScore>() as ReadonlyMap<number, StrengthScore>);
      const scoring = (lobbyBoards && !next.sandbox ? strengthScorer.settled(strengthSeed, STRENGTH_RUN_END_WAIT_MS) : noScores)
        .then((scores) => midReady.then(() => scores));
      // Unlock the moment the scores are in (or the cap passes), not a timer tick later.
      void scoring.then(() => { stopScoringProgress(); set({ runScoring: null }); });
      // THE RECORD WAITS ONLY FOR WHAT IT READS (R-PERF-RUN-END-RECORD-01, owner report 2026-12-03: "a bit of delay
      // after a game ends and it showing up in lists/rewarding xp"). The Career row, the rank, the XP and Match details
      // read your boards' own scores and the seats' round scores, never the carried rounds (those ride the boards
      // upload alone, which waits for them below). It used to wait for the whole run-end scoring, carried rounds first,
      // so every game's record sat behind up to 8 x 160 fights it never reads. The Continue lock above is unchanged.
      const recordReady = (lobbyBoards && !next.sandbox ? strengthScorer.settledBoards(strengthSeed, STRENGTH_RUN_END_WAIT_MS) : noScores)
        .then((scores) => midReady.then(() => scores));
      setTimeout(() => { void recordReady.then((strengthScores) => {
        // SLOW DEVICE (owner 2026-11-16: "Yes, finish scoring"): the cap passed with scoring still to do. Continue is
        // unlocked and everything below goes out now with the scores that are in, EXCEPT the boards: those wait for the
        // scoring to finish behind the unlocked screen and then go up once, complete (`sendBoards`), so the game is
        // scored like anyone else's instead of being left unscored.
        const lateBoards = scoreInFull && strengthScorer.pending(strengthSeed) > 0;
        // THE ROUND SCORES (R-LOBBY-23): each of your boards' fights won or tied against its round's 100, read now
        // (the run-end record below drops them). They ride the board upload; the server derives the recorded game's
        // Mid Game and Final Board Strength, which is what a medal's table is drawn by.
        const roundWins = ownRoundWinsOf(strengthSeed);
        const carriedAtCap = new Map(strengthScorer.carried(strengthSeed));
        if (!lateBoards) strengthScorer.forget(strengthSeed);
        // The frozen numbers: each round's percentile against the pool's boards as it stands now, and the run's
        // strength (their round-weighted average ranked among the pool's runs; R-LOBBY-12, restored 2026-10-06, the
        // number the Career and Recent Games lists show; the medals themselves match on the two round scores, R-LOBBY-23).
        const boardStrength = lobbyBoards ? runStrengthFromScores(strengthScores, strengthHistogram(setId), runStrengthHistogram(setId), strengthRefVersionOf(setId)) : null;
        // AN UNRANKED GAME RECORDS NO BOARDS (owner 2026-12-11, R-UNRANKED-08): nothing saved to the library, nothing uploaded.
        const recording = recordsBoards(next);
        const fresh = !recording ? [] : lobbyBoards ? saveCapturedBoards(lobbyBoards, setId, author) : saveRunBoards(replay, author, next.cosmetics);
        set({ lastRunBoards: fresh.length }); // A6: surface "you contributed N boards" on the end screen
        // `scores` and the scorer's carried map are read when the boards are SENT (they fill in while a late game is
        // still being scored). The carried scores go up only when every round is there.
        const sendBoards = (scores: ReadonlyMap<number, StrengthScore>, carried: ReadonlyMap<number, number>): void => {
          const carriedUpload = scoreInFull && lastCaptured ? carriedUploadOf(lastCaptured.wave, carried, setId) : null;
          void uploadBoards(fresh.map((b) => {
            const score = scores.get(b.wave);
            const wins = b.minions.length > 0 ? roundWins.get(b.wave) : undefined;
            const scored = { ...b, ...(score ? { strengthScore: score } : {}), ...(wins !== undefined ? { roundScore: { ref: roundSetsVersionOf(setId), wins } } : {}) };
            return carriedUpload && lastCaptured && b.wave === lastCaptured.wave ? { ...scored, strengthCarried: carriedUpload } : scored;
          }), unratedLobby || queue ? { ...(unratedLobby ? { unrated: true } : {}), ...(queue ? { queue } : {}) } : undefined);
        };
        if (!recording) { if (lateBoards) void strengthScorer.settled(strengthSeed, STRENGTH_LATE_UPLOAD_WAIT_MS).then(() => strengthScorer.forget(strengthSeed)); }
        else if (lateBoards) {
          void strengthScorer.settled(strengthSeed, STRENGTH_LATE_UPLOAD_WAIT_MS).then((scores) => {
            const done = new Map(scores);
            const carried = new Map(strengthScorer.carried(strengthSeed));
            strengthScorer.forget(strengthSeed);
            sendBoards(done, carried);
          });
        } else sendBoards(strengthScores, carriedAtCap);
        // Between-runs pool + win-rate refresh (owner ask 2026-07-18): the NEXT run in this session sees
        // fresh remote boards (registerOpponents dedupes) + fresh ledger weights. Delayed a beat so this
        // run's own uploads above land first and can flow back in. Never mid-run — the run just ended.
        setTimeout(() => refreshOpponentPoolAndRecords(POOL_PATCH_PREFIX), 4000);
        // The final board shown on the leaderboard + Career + Recent Games: the END-STATE board (the post-SETTLE
        // run.board, with the last combat's carry-backs baked in), enriched with the SAME live view the end screen
        // renders — final stats incl. run-wide auras + live scaling text (a maxed-out Sergeant reads its real
        // grant, not the printed base). Owner ask 2026-09-21: this is what a fresh board would look like AFTER
        // that final combat, gains that carry included, combat-only buffs and Start-of-Combat summons excluded.
        // It replaces the 2026-08 Start-of-Combat merge (`socBoard`), which showed the board from BEFORE the
        // final combat's gains landed. Falls back to the highest-wave captured pool board only if the end-state
        // board is empty (shouldn't happen for a real finish).
        // Over the boards WITH minions: an empty round is uploaded too since 2026-10-17 (R-LOBBY-08), and it is never a
        // final warband to show.
        const highestFresh = fresh.reduce<BoardSnapshot | null>((best, b) => (b.minions.length > 0 && (!best || b.wave > best.wave) ? b : best), null);
        // `resolveCombat` settles the last combat before `advanceCombat` flips the phase, so `next.board` is
        // already the settled board here. Pinned in DEV: a second terminal writer that skipped the settle would
        // silently regress the recorded board to the pre-combat one.
        if (import.meta.env.DEV && next.lastCombat && !next.combatSettled) console.warn('[run-end] the last combat was not settled before the run ended; the recorded final board is pre-settle');
        // One accepted approximation: `advanceCombat` returns early on a terminal round, so the per-turn
        // reset block (`spellsThisTurn` / `playedThisTurn` / `goldSpentThisTurn` / the per-instance spell
        // counters) never runs. Stats and carry-backs are exact; a card whose LIVE TEXT prints a per-turn
        // tally reads the closing turn's value rather than the 0 the next shop would open with. Zeroing
        // those here would re-derive reducer logic in the UI, which the architecture forbids — if strict
        // next-shop text is ever wanted, the reset belongs in the reducer's terminal branch.
        const finalBoard = endStateBoard(next) ?? highestFresh;
        // Link the leaderboard/Career final board to the SAME id as the highest-wave pool board (the one served
        // as the round-17 opponent), so a fight-result recorded against that served board also counts for this
        // leaderboard slot.
        if (finalBoard && highestFresh?.id) finalBoard.id = highestFresh.id;
        if (finalBoard) finalBoard.setId = setIdOf(next); // its season and location (R-SEASON-06), on the ONE board every surface shares
        const nowIso = new Date().toISOString();
        const date = nowIso.slice(0, 10);
        // A7: append this run to the local match history (win or loss) for the Career screen. APT + cards
        // played come from the action log (the replay), which the run state itself doesn't track.
        const actions = replay.actions;
        // APT = player decisions per round (buys, plays, rolls, discovers, …) — exclude the automatic
        // combat-flow transitions, which fire ~once/round regardless of how you build.
        const apt = Math.round((actions.filter(isPlayerAction).length / Math.max(1, next.wave)) * 10) / 10;
        const cardsPlayed = actions.filter((a) => a.type === 'play').length;
        // Rating (career): grade this scored run against its Line and update the persisted profile. Pure
        // math in @game/sim; the change is surfaced on the end screen (lastRating) + stamped into history.
        // MMR comes from the LOBBY only (owner rework 2026-07-31): a lobby finish resolves a placement-based
        // rating change; a course/rift finish no longer touches the profile (its end screen shows the Oath
        // verdict with no rating movement — `lastRating` stays null and the block self-hides).
        // A LOBBY NEVER REACHES phase 'victory' — `advanceCombat` ends every lobby at 'gameover' whether you
        // won or lost (its victory branch explicitly excludes lobby mode, because a lobby has no course
        // clock to complete). So `won` is ALWAYS false here, and a lobby win is placement #1 instead.
        const lobbySeat = next.lobby?.seats.find((seat) => seat.id === 's0');
        const lobbyPlacement = next.lobby
          // `settleRunLobbyRound` stamps a placement on every seat — on elimination, and `1` on whoever is
          // still standing when the lobby finishes — so the fallback is for a lobby that ended without
          // finishing (practice's round-15 curtain, which neither rates nor uploads).
          ? lobbySeat?.placement ?? next.lobby.seats.filter((seat) => seat.alive).length + 1
          : null;
        const lobbyWon = lobbyPlacement === 1;
        // MATCH DETAILS (owner ask 2026-09-28): recorded BEFORE the fight ledger's play-out below, so every board is
        // the one the table fielded up to this player's end, and saved into the career entry (`entry.match`).
        // The own key is the fight ledger's reporter key (`author|heroId|seed`), so a run that later reaches the Hall
        // of Champions wears the crown in its own Match details too.
        const match = next.mode === 'lobby' ? matchDetailsOf(next, author, finalBoard, lobbyPlacement, `${author}|${next.heroId}|${next.seed}`, boardStrength) : null;
        set({ lastMatch: match ? { seed: next.seed, details: match } : null });
        forgetRoundScores(next.seed); // the record holds the round scores now
        // THE FIGHT LEDGER + LOBBY STRENGTH (owner 2026-09-22). Every fight this table resolved — the ones this
        // player witnessed plus, when they fell early, the rounds a deterministic play-out resolves on a CLONE
        // (never the reducer's lobby, never `run.lobby`: see `playOutRunLobby`) — goes up as ONE batched upsert,
        // both sides named by run key. The reporter's own key is `author|heroId|seed`, the same shape the pool
        // groups this run under once its boards land. Then the seven opponent keys: they ride with the rank
        // request (the SERVER recomputes the strength and applies the top-4 bonus) and feed ONE background fetch of the
        // view here, which stamps only the local lastReplay (R-RECENT-GAMES-NO-WAIT-01) — never the post-game screen, never
        // the rail. Real lobbies only, never a sandbox or the tutorial (neither uploads anything).
        let seatKeys: string[] = [];
        let ownRows: FightRow[] = [];
        let strengthPromise: Promise<LobbyStrength | null> = Promise.resolve(null);
        if (next.mode === 'lobby' && !next.sandbox && next.lobby) {
          const ledger = { reporterKey: `${author}|${next.heroId}|${next.seed}`, patch: `${__APP_VERSION__}+${__BUILD_SHA__}` };
          try {
            const rows = fightRowsOf(next.lobby, ledger);
            ownRows = rows;
            if (rows.length > 0) void recordLobbyFights(rows);
            seatKeys = opponentFightKeys(next.lobby, ledger);
          } catch (e) {
            if (import.meta.env.DEV) console.warn('[run-end] the fight ledger could not be assembled', e);
          }
          // Time-boxed inside `fetchLobbyStrength` (FETCH_TIMEOUT_MS). Nothing waits on it: it only stamps the local
          // `lastReplay` below (R-RECENT-GAMES-NO-WAIT-01).
          // Fed this lobby's own rows so the stamp is the field GOING IN (the server excludes them by seed too).
          strengthPromise = seatKeys.length > 0 ? fetchLobbyStrength(seatKeys, ownRows).catch(() => null) : Promise.resolve(null);
        }
        // CAREER (server-side since 2026-08-03): the entry posts to `run_history` rather than localStorage, so
        // a career follows the PLAYER instead of the browser.
        // The rank fields are NOT known yet (the server settles them) — `settle_rank` stamps the confirmed
        // result onto this row server-side, keyed by seed, so history never carries a locally-guessed delta.
        // ISSUED FIRST, in the same synchronous tick as the rank request below and AHEAD of it (review fix
        // 2026-09-22): `settle_rank`'s stamp is a best-effort UPDATE of the row by seed that runs when the
        // settlement commits, and the client has no re-stamp path (`run_history` is insert-only for clients),
        // so the insert must never trail the rank request — in particular it never waits on the strength fetch
        // (a dead view would have held it for the whole fetch timeout and lost the rank stamp for good). The
        // strength on THIS row is the server's own computation (`settle_rank` back-fills a value + tier when
        // the client's stamp is missing); the client's fetch stamps only the telemetry row below. The `author`
        // rides along (the same value the run's pool key and fight-ledger key carry) so the Hall can join a
        // run's own career row by its full run key, never by seed + hero alone.
        const entry = buildRunHistoryEntry(next, { date, at: nowIso, boardsContributed: fresh.length, board: finalBoard, apt, cardsPlayed });
        // `peak` (dev dashboard fun stats, 2026-11-28): the biggest minion the board held at any point, a fact only.
        const peak = deriveState.ach?.peak;
        void uploadRunHistory({ ...entry, ...(peak ? { peak } : {}), ...(endedActiveMs != null ? { activeMs: endedActiveMs } : {}), ...(match ? { match } : {}), ...(unratedLobby ? { unrated: unrankedGame ? 'unranked' : 'all-generated' } : {}), ...(queue ? { queue } : {}), ...(next.trialId ? { trialId: next.trialId } : {}), ...(boardStrength?.value != null ? { boardStrength: boardStrength.value } : {}), author, placement: lobbyPlacement ?? undefined, mode: next.mode, patch: `${__APP_VERSION__}+${__BUILD_SHA__}` })
          .then(() => fetchCareerTotals())
          .then((career) => {
            // A FAILED read returns null, and we skip the profile write entirely rather than upserting
            // games-played 0 over a real number — the read is the only source of those totals now.
            // EVERY row is counted (owner report 2026-10-12, "only showing 50 games max"): this used to be
            // `careerStats` over `fetchRunHistory()`'s newest 50 entries, which froze games_played at 50.
            if (!career) return;
            // DISPLAY columns only — the ladder itself settled through `beginRankSubmission` below, on its own
            // path, so a failed history read here can no longer keep a result from being ranked.
            void uploadPlayerProfile({
              author, gamesPlayed: career.runs,
              favoriteHero: career.favoriteHero, patch: `${__APP_VERSION__}+${__BUILD_SHA__}`,
            });
            set((st: GameStore) => ({ careerVersion: st.careerVersion + 1 })); // an open Career view picks the new run up
          });
        // MEDAL RANK (2026-09-20): a RATED lobby's placement settles on the SERVER (`settle_rank`) — never
        // locally. The request goes into the durable pending queue first, then submits; `rankSubmission`
        // tells the post-game screen where it stands and the confirmed answer is adopted into `profile`.
        // Independent of everything else here (history upload, Career fetch, telemetry, replay encoding): none
        // of those can delay or block awarding points. Practice / tutorial / sandbox never reach this block.
        // An all-generated lobby is UNRATED (owner 2026-09-28): no rank request at all, and no ranked XP below
        // (the server's ranked XP keys off an accepted rank result, which this game never has).
        const rankedRunId = rankedRunIdForFinish(next, lobbyPlacement);
        if (rankedRunId && lobbyPlacement != null) beginRankSubmission(rankedRunId, lobbyPlacement, next.seed, seatKeys);
        else set({ lastRating: null, rankResult: null, rankSubmission: 'unrated', rankSubmissionError: unratedLobby && !unrankedGame ? 'all_generated' : null, rankRunId: null });
        // ACCOUNT PROGRESSION (2026-09-27): queued AFTER the rank request (the server reads the ranked placement
        // from the ACCEPTED rank result, so the progression queue holds this item until that settles). The facts
        // come off the run observer; the XP is the server's to compute.
        if (rankedRunId && lobbyPlacement != null) {
          beginRunProgression(String(next.seed), progressionFactsOf(deriveState, next, {
            runId: rankedRunId, mode: 'ranked', patch: `${__APP_VERSION__}+${__BUILD_SHA__}`, placement: lobbyPlacement,
          }));
        }
        // REPLAY V2 (state replay): the recorded frames + the recorded outcome. Assembled for EVERY run that
        // reaches this block (lobby or not) and stashed on the store so "Rewatch last game" (Phase B) can play
        // it back locally; the lobby telemetry upload below rides the same object.
        const v2Base = assembleReplayV2(next, {
          author, partial: s.replayPartial, frames: replayFrames, inspectTrail, cursorTrail, stream,
          placement: lobbyPlacement ?? 0, finalBoard, activeMs: endedActiveMs,
        });
        // BOARD STRENGTH rides on the recorded result, for the Recent Games row (which reads this, never the history).
        const v2: ReplayV2 = boardStrength?.value != null ? { ...v2Base, result: { ...v2Base.result, boardStrength: boardStrength.value } } : v2Base;
        set({ lastReplay: v2 });
        // The recording is assembled and now lives on the store (and inside the upload closure below), so the
        // on-disk draft has done its job. Dropping it here is what keeps IndexedDB from accumulating one
        // several-hundred-KB draft per finished run.
        discardReplayDraft();
        // THE RECENT GAMES ROW GOES UP AT ONCE (R-RECENT-GAMES-NO-WAIT-01, owner 2026-12-03). It used to wait up to the
        // fetch timeout (4 s) for the client's Lobby Strength stamp, because run_telemetry is insert-only for clients and
        // the stamp could never be added later. That number is shown nowhere (SHOW_LOBBY_STRENGTH is off since
        // 2026-09-30), and `settle_rank` computes and stamps it on the run_history row on the server. So the row no longer
        // carries it and no longer waits: a finished game shows in Recent Games as soon as its row lands. The lookup still
        // runs in the background and stamps only this session's local copy (`lastReplay`).
        void strengthPromise.then((strength) => {
          if (strength) set((cur) => (cur.lastReplay === v2 ? { lastReplay: { ...v2, result: { ...v2.result, lobbyStrength: strength } } } : {}));
        });
        {
          // Player Balance Report: reconstruct this run's offers/picks from its replay (deterministic, deferred so
          // it never hitches the end screen) + upload one telemetry row. `lastHeroOffer` = the picked hero's trio.
          // Balance-report telemetry: LOBBY runs only (owner rework 2026-07-31) — the report is a read on the
          // real ladder, and course/rift rows would dilute it.
          // `!next.sandbox` is already the enclosing block's gate (2026-08-26, #1236); it is repeated HERE so
          // the one upload the Balance Report reads can never be reached by a sandbox run even if the block
          // above is ever reshaped (owner ask 2026-09-22: "nothing from scene builder").
          if (next.mode === 'lobby' && !next.sandbox) {
            try {
              // `won` MUST be overridden here: the reconstruction reads phase 'victory', which a lobby never
              // reaches, so every lobby row uploaded as a loss (owner report 2026-08-02 — the shop curve was
              // all "lost runs"). A lobby win is placement 1, exactly as the Hall of Champions gate reads it.
              // EVERY FIELD comes from the LIVE log and the live run, never from the replay (2026-10-03, owner
              // "yes fix these issues"): `reconstructRunTelemetry` re-runs the action log as a plain Ascent run with
              // no lobby seats, which diverges from the first combat, and it was writing the wrong `wins` (31 of 36
              // rows on one epoch) and a truncated tier curve, quests and runes. `lobbyRunTelemetry` reads `wins`
              // from `next.history` and the rest from the log; the replay is only its fallback for a run resumed
              // from a save that predates live tier/choice capture (and the row's `capture` says so).
              // SET + SOURCE STAMPS (2026-09-22): the run's pinned set (so the report reads one set) and what
              // produced the row (so a sandbox row could never pass for a ladder row). Both ride on the flat
              // row AND inside `derived`, so a backend without the new columns still keeps them.
              const stampSet = setIdOf(next);
              const stampSource = telemetrySourceOf(next);
              const base = lobbyRunTelemetry(telemetryLog, next, heroOffer, () => reconstructRunTelemetry(replay, heroOffer));
              // POOL + SEAT MIX (fix 2026-09-28): pool size and recorded / hybrid / bot seats at lobby creation,
              // with `allGenerated` flagging a table that seated no real run. Rides in `derived` (jsonb, no SQL).
              const lobbyPool = next.lobby ? lobbyPoolTelemetryOf(next.lobby) : undefined;
              // THE REGIME STAMP (2026-10-03): the band table and strength formula this build matched under, plus
              // the run's own band, so the report can separate regimes. Rides in `derived` like `lobbyPool`.
              const regime = currentRegime(lobbyPool);
              // RANK AT GAME START (owner 2026-10-06, R-TELEMETRY-RANK-01): the medal / division / rating pinned when
              // this RATED game started, so the real Bronze top-4 rate is measurable (`npm run newcomer:rate`).
              // Undefined on an unrated table (and on every non-lobby run). Rides in `derived` like `regime`.
              const rankAtStart = rankAtStartForTelemetry(next);
              const telemetry = { ...base, ...(queue ? { queue } : {}), mode: 'lobby', won: lobbyWon, placement: lobbyPlacement ?? undefined, setId: stampSet, source: stampSource, lobbyPool, regime, ...(rankAtStart ? { rankAtStart } : {}) };
              // The BALANCE DERIVATION rides alongside the legacy summary: `derived` is the observed-live
              // streams (offers / acquisitions-by-source / Gold ledger / upgrades / combats / Avenge details),
              // and `replay` is the raw material to RE-derive them later — a metric we haven't thought of yet
              // is then a new function over runs already banked, not a migration plus a fresh data window.
              const derivedBase = finishDerive(deriveState, next, {
                heroId: next.heroId, mode: 'lobby', seed: next.seed, won: lobbyWon, setId: stampSet, source: stampSource,
              });
              // ANCIENTS (R-ANCIENTS-RELEASE-04): on/off and the picked Ancient ride `derived` too (jsonb, no SQL).
              const derived = { ...derivedBase, ...(queue ? { queue } : {}), ...(next.trialId ? { trialId: next.trialId } : {}), ...(lobbyPool ? { lobbyPool } : {}), capture: base.capture, regime, ...(rankAtStart ? { rankAtStart } : {}), ...ancientTelemetryOf(next, telemetryLog), ...offerTelemetryOf(next, telemetryLog) };
              // REPLAY V2 rides INSIDE the same `replay` jsonb as the v1 action log (which balance
              // re-derivation still reads — both stay). Viewers gate on `replay.v2?.version === 2`.
              // `v2` itself is assembled above (it also feeds "Rewatch last game" for non-lobby runs).
              void uploadRunTelemetry(telemetry, {
                author, patch: `${__APP_VERSION__}+${__BUILD_SHA__}`, derived, replay: { ...replay, v2 },
                // The row's idempotency key (R-NET-OUTBOX-01): the same seed|finish-time the Career row is keyed by.
                uploadKey: `${next.seed}|${nowIso}`,
              });
            } catch { /* best-effort — telemetry must never disrupt the end screen */ }
          }
        }
        // Hall of Champions: WINNING LOBBY BOARDS only (owner rework 2026-07-31) — placement #1 finishes.
        // Gated on `lobbyWon`, NOT `won`: a lobby never sets phase 'victory' (see above), so the original
        // `won &&` here meant the Hall could never populate at all (owner report 2026-07-31).
        if (lobbyWon && next.mode === 'lobby') {
          void uploadVictory({
            mode: 'lobby',
            heroId: next.heroId, author, wave: next.wave,
            wins: next.history.filter((r) => r === 'win').length, seed: next.seed,
            ...(unratedLobby ? { unrated: true } : {}),
            board: finalBoard, patch: `${__APP_VERSION__}+${__BUILD_SHA__}`,
            capturedAt: date,
            // Per-round W/L spread for the Hall of Champions — one char per round (W/L/D), calibration included.
            history: next.history.map((r) => (r === 'win' ? 'W' : r === 'lose' ? 'L' : 'D')).join(''),
          });
        }
      }); }, 0);
    }
    // PRACTICE GAMES (owner ask 2026-09-24): a finished PRACTICE run writes ONE row to its own table
    // (`practice_games`), for Recent Games' and the Career's Practice tabs. It never touches the ladder tables
    // above (no telemetry, history, boards, fight ledger or rating), which is why it is its own block and not a
    // relaxed gate on that one. Never a sandbox (Scene Builder / a loaded bug scenario) and never the tutorial.
    // Deferred like the uploads above so it never hitches the end screen; best-effort, dropped quietly without a
    // backend/session. REPLAYS (owner 2026-09-27, "okay go ahead and do it"): the row carries the SAME `replay`
    // payload a ranked row uploads (the action log + the v2 state replay from `assembleReplayV2`), so a practice
    // game can be watched from either Practice tab. No lobby-strength stamp: practice has no fight ledger.
    if (
      (next.phase === 'gameover' || next.phase === 'victory') &&
      s.run.phase !== 'gameover' &&
      s.run.phase !== 'victory' &&
      next.mode === 'practice' &&
      !next.sandbox &&
      // A DEV-SET Practice game (owner 2026-10-26: a set other than the live one, generated bots only) writes nothing:
      // no Practice row, no replay upload, no XP. It is a test table on an unreleased set, not a game to keep.
      !isPracticeDevSetRun(next)
    ) {
      const author = s.playerName || tempHandle(s.account.userId);
      const frames = replayFrames;
      // Copied SYNCHRONOUSLY, as the ranked block does: the module-level trails reset the moment a new run seeds.
      const inspectTrail = replayInspectTrail.slice();
      const cursorTrail = takeCursorTrail();
      const stream = takeStream();
      const partial = s.replayPartial;
      const actions = [...s.replayActions, action];
      // ACCOUNT PROGRESSION (2026-09-27): the practice ROW is this game's XP source, so the settlement waits for its
      // id. The end screen shows "pending" from now; no row (no backend / session / a rejected insert) = no XP.
      const localKey = String(next.seed);
      expectRunProgression(localKey, 'practice');
      setTimeout(() => {
        // FINAL BOARD STRENGTH (and any Mid Game score still running): the seats' final boards are queued now, and the
        // record waits for them, capped. Practice captures no boards of yours, so only the other seats are scored.
        let ready: Promise<void> = Promise.resolve();
        if (!next.sandbox) {
          try { queueFinalBoards(next.seed, next.lobby ?? null, null); ready = roundScoresSettled(next.seed); } catch { /* no numbers */ }
        }
        void ready.then(() => {
          try {
            const finalBoard = endStateBoard(next);
            const patch = `${__APP_VERSION__}+${__BUILD_SHA__}`;
            const row = practiceGameOf(next, { author, patch, finalBoard, frames, activeMs: endedActiveMs });
            // The recorded outcome is the placement the practice end screen showed (the row's own placement).
            const v2 = assembleReplayV2(next, { author, partial, frames, inspectTrail, cursorTrail, stream, placement: row.placement ?? 0, finalBoard, activeMs: endedActiveMs });
            // MATCH DETAILS (owner ask 2026-09-28): the table at this game's end, for the end screen now and the
            // Practice tab later. It rides inside the row's `replay` jsonb (`replay.match`), so no new column.
            const match = matchDetailsOf(next, author, finalBoard, row.placement);
            set({ lastMatch: match ? { seed: next.seed, details: match } : null });
            forgetRoundScores(next.seed); // the record holds the round scores now
            const facts = progressionFactsOf(deriveState, next, { runId: '', mode: 'practice', patch });
            void uploadPracticeGame({ ...row, replay: { seed: next.seed, heroId: next.heroId, mode: next.mode, actions, v2, ...(match ? { match } : {}) } })
              .then((id) => {
                if (typeof id !== 'number') markRunProgressionUnavailable(localKey);
                else beginRunProgression(localKey, { ...facts, runId: practiceRunId(id) }, id);
              });
          } catch { markRunProgressionUnavailable(localKey); /* best-effort: a practice row must never disrupt the end screen */ }
        });
      }, 0);
    }
    // ACCOUNT PROGRESSION (2026-09-27): finishing the Learn Ascent course earns its one-time XP. The server dedupes
    // on the course version, so replaying the course never pays twice. Never a sandbox.
    if (
      (next.phase === 'gameover' || next.phase === 'victory') &&
      s.run.phase !== 'gameover' &&
      s.run.phase !== 'victory' &&
      next.mode === 'tutorial' &&
      next.tutorialCourseId === TUTORIAL_COURSE_ID &&
      !next.sandbox
    ) {
      const facts = progressionFactsOf(deriveState, next, {
        runId: tutorialRunId(), mode: 'tutorial', patch: `${__APP_VERSION__}+${__BUILD_SHA__}`, placement: null,
      });
      setTimeout(() => { beginRunProgression(String(next.seed), facts); }, 0); // deferred like every run-end write
    }
    // GAUNTLET (spec §1): a finished stage never rates or uploads (the ladder block above excludes it). Its one write
    // is the clear (device-local for a guest; queued for the account when signed in, 2026-09-29, whose first clear
    // earns a crate); the verdict goes to the end screen through `gauntletResult`. Never a sandbox.
    let gauntletResult: GameStore['gauntletResult'] | undefined;
    let gauntletSaving: number | undefined;
    if (next.phase === 'gameover' && s.run.phase !== 'gameover' && next.mode === 'gauntlet' && !next.sandbox && next.gauntletStage != null) {
      const outcome = gauntletOutcome(next);
      if (outcome) {
        const stage = next.gauntletStage;
        const clear = outcome === 'cleared' ? recordClear(stage) : null;
        const firstClear = clear?.firstClear ?? false;
        const me = next.lobby?.seats[0];
        const round = me?.eliminatedRound ?? Math.max(1, (next.lobby?.round ?? 2) - 1);
        gauntletResult = { stage, outcome, round, firstClear };
        // "Saving" only when the clear really is queued: a signed-in player with no backend queues nothing, and the
        // server answer that would end the saving state never comes.
        // Only a FIRST clear can earn a crate, so only it shows "saving" (a replay never does).
        if (clear?.queued) {
          if (firstClear) gauntletSaving = stage;
          setTimeout(() => { void flushGauntlet(); }, 0); // deferred like every run-end write
        }
      }
    }
    const changed = next !== s.run;
    const replayActions = changed ? [...s.replayActions, action] : s.replayActions;
    const finished = next.phase === 'gameover' || next.phase === 'victory';
    // Autosave (A3): persist an in-progress run, and clear it once the run finishes (a finished run isn't
    // resumable). `savedRun` mirrors the persisted state so the title's Continue works.
    //
    // This used to write on EVERY state change, which meant each buy/sell/roll/reorder synchronously
    // serialized the whole run AND the whole action log to JSON and pushed it through localStorage —
    // main-thread disk I/O on the interactions that decide whether the shop feels snappy, growing as the
    // action log grew. Now it writes at PHASE BOUNDARIES only (recruit→combat when the board is committed,
    // combat→recruit when the next turn's state has settled): the points where something worth resuming
    // from actually happened. A shop turn is a scratchpad until you commit it.
    //
    // Leaving a run mid-turn is covered separately by `flushSave` (quit-to-title + tab hide/close), so the
    // shorter save cadence costs no durability — see the listeners at the bottom of this file.
    let savedRun = s.savedRun;
    if (changed) {
      // The run ENDED: clear the cloud copy too (R-PERSIST-CLOUD-03), so Continue disappears on every device.
      // `endRun` reads the lease before `clearSave` drops it.
      // `!next.sandbox`: a sandbox run (Scene Builder, God Mode) never owns the save slot, so its end must never
      // clear the player's real save (God Mode keeps that save offered as Continue, owner 2026-10-08).
      if (finished && !next.sandbox) { void cloudSave.endRun(runKeyOf(next)); clearSave(); savedRun = null; }
      // `next.sandbox` — a Scene Builder run never reaches the autosave OR the Continue slot. Both are
      // guarded here rather than only inside `writeSave`, because `savedRun` is what the title offers.
      else if (next.phase !== s.run.phase && isResumableRun(next)) {
        autosave.schedule([next, replayActions, capturedBoards, telemetryLog, deriveState, undefined, s.announced]); // idle time, not this frame
        savedRun = next;
      }
    }
    return {
      run: next,
      savedRun,
      ...(runScoringStart ? { runScoring: runScoringStart } : {}),
      heroArmed: false, // any action clears targeting
      equipArmed: false,
      inspect: null, // …and closes the inspect overlay
      sellTick: action.type === 'sell' ? s.sellTick + 1 : s.sellTick,
      // BEAT SYSTEM (PR 3): publish this action's presentation batch (DEV only — null in prod). `beatRevision`
      // bumps every publish so a viewer re-reads even when two actions produce structurally equal batches.
      ...(captureBeats ? { latestBatch: batch, beatRevision: s.beatRevision + 1 } : {}),
      // CHOREOGRAPHER PR 16: when a combat just resolved, publish its adapted timeline too (DEV only). Uses
      // the SAME moment composition the live replay folds, so the Lab inspects exactly what the game plays.
      ...(captureBeats && action.type === 'faceOmen' && next.lastCombat ? { latestCombatTimeline: combatTimelineFrom(next.lastCombat) } : {}),
      // Record only state-changing actions — together with the seed they reconstruct the run's board /
      // telemetry (deterministic for the balance report; NOT a faithful spectator replay — see
      // docs/replay-v2-handoff.md).
      replayActions,
      replayFrames,
      capturedBoards,
      telemetryLog,
      deriveState,
      // A REDUCER-driven phase change is by definition a real fight starting (`faceOmen`) or a real fight
      // being resolved — either way the combat we may now be in is not the sandbox's re-watch. Cleared
      // here rather than unconditionally so a dispatch that happens to land mid-replay can't strand the
      // flag off and re-open the "leaving a replay advances the wave" hole.
      sandboxReplay: next.phase !== s.run.phase ? false : s.sandboxReplay,
      ...(gauntletResult ? { gauntletResult } : {}),
      ...(gauntletSaving !== undefined ? { gauntletSaving, gauntletSaveDeferred: null } : {}),
    };
}

export const useGame = create<GameStore>((rawSet, get) => {
  // `store:set` (perf): every Zustand update — the state swap plus every SYNCHRONOUS subscriber (the perf
  // context, the tutorial bus, the auto-share watcher, the turn clock…). React's own re-render is NOT in
  // here (it is scheduled, and lands in `render:recruit` / `render:combat`); this is the part of a dispatch
  // that the reducer's own `reduce:<action>` span does not cover. Nested inside it, that span keeps its
  // own time — the monitor charges each label its SELF time — so nothing is counted twice.
  const set: typeof rawSet = ((partial: Parameters<typeof rawSet>[0], replace?: boolean) => {
    perfMonitor.measure('store:set', () => { (rawSet as (p: unknown, r?: boolean) => void)(partial, replace); });
  }) as typeof rawSet;
  return ({
  // Boot into the saved in-progress run if there is one (behind the title, which shows a Continue entry);
  // otherwise a throwaway fresh run that Play/Practice will replace.
  run: BOOT_SAVE?.run ?? createRun(randomSeed()),
  savedRun: BOOT_SAVE?.run ?? null,
  savedTurnRemaining: BOOT_SAVE?.turnRemaining ?? null,
  pendingResumeSeconds: null,
  clearPendingResume: () => set({ pendingResumeSeconds: null }),
  lastRunBoards: 0,
  runScoring: null,
  profile: loadProfile(),
  lastRating: null,
  rankResult: null,
  rankSubmission: 'unrated',
  rankSubmissionError: null,
  rankRunId: null,
  retryRankSubmission: () => {
    const st = get();
    if (st.rankSubmission !== 'retryable' && st.rankSubmission !== 'pending') return;
    set({ rankSubmission: 'pending', rankSubmissionError: null });
    void flushPendingRanks(applyRankOutcome);
  },
  // Reset the local career (rating + match history) to a fresh start. Doesn't touch the in-progress run,
  // captured boards, or the shared backend (those are separate resets). The Career reads history fresh on
  // open, so wiping the store fields + localStorage is enough.
  careerVersion: 0,
  resetCareer: () => {
    clearProfile();
    clearRunHistory();
    set((s) => ({ profile: initialProfile(), lastRating: null, rankResult: null, rankSubmission: 'unrated', rankSubmissionError: null, rankRunId: null, careerVersion: s.careerVersion + 1 }));
  },
  // Resuming a run starts the turn with the clock ALREADY expired (you can End Turn / reorder, but not shop),
  // so leaving to the title mid-shop can't be used to bank thinking time / reset the timer. A fresh combat
  // resume is unaffected; the next recruit turn (wave change) gets its full timer back via Recruit's reset.
  continueRun: () => {
    // GOD MODE (owner 2026-10-08): the run behind the title can still be the God Mode game just left; Continue
    // resumes the player's REAL save, never it (`openTitle` already swaps it back; this is the backstop).
    if (get().run.godMode === true) restoreSaveSlot();
    // Hand Recruit the exact seconds this run was quit with (or null → the reset effect opens the turn at full
    // time). Recruit's clock-reset effect fires on this resume (its `showTitle` dep flips) and consumes it, so
    // a mid-turn Save & Quit at 51s comes back at 51s, not the old hard 0 (owner ask 2026-08-24).
    set({ pendingResumeSeconds: get().savedTurnRemaining });
    dropBoardFx(); // the dormant throwaway run behind the title is being swapped for the saved one
    // A resumed lobby run has an EMPTY driver cache (drivers are closures, rebuilt from seed rather than saved),
    // so every seat has to be rebuilt and re-advanced to the round the lobby is on. Do it while the player is
    // looking at the shop, not when the round resolves.
    resumeLobbySeats(get().run);
    set({ showTitle: false, heroChoices: null, avatarPickerOpen: false });
    // CROSS-DEVICE SAVES (R-PERSIST-CLOUD-02): continuing CLAIMS the run for this device, so a copy still open
    // on another device can no longer save over it. Never blocks: offline, the next upload settles it.
    void cloudSave.claim();
  },
  cloudMoved: null,
  resolveCloudMoved: (choice) => {
    set({ cloudMoved: null, showTitle: true, heroChoices: null, titleView: 'menu', ...PAGES_CLOSED });
    // Back at the title the reconcile adopts the newer copy (or drops a run that ended), then `load` plays on.
    void syncCloudAtTitle().then(() => {
      cloudMovedLock = false;
      const st = useGame.getState();
      if (choice === 'load' && st.showTitle && st.savedRun) st.continueRun();
    });
  },
  // Discard the saved run: wipe the autosave + `savedRun`, and reset the dormant `run` to a fresh throwaway so
  // state mirrors a boot with no save (Play/Practice will replace it). Stays on the title. Irreversible.
  clearRun: () => {
    // QUITTING COSTS RATING (R-RANK-05): discarding an unfinished RATED save settles it at the lowest open place.
    settleAbandonedRun(get().savedRun);
    void cloudSave.endRun(); // …and the cloud copy with it (R-PERSIST-CLOUD-03); reads the lease before clearSave
    clearSave();
    discardReplayDraft(); // the in-progress recording goes with the run it was recording
    dropBoardFx();
    const fresh = createRun(randomSeed());
    set({ savedRun: null, run: fresh, replayActions: [], capturedBoards: [], replayFrames: [], replayPartial: false, telemetryLog: emptyTelemetryLog(), deriveState: beginDerive(fresh), announced: emptyAnnounced(fresh.seed), combatOdds: null });
  },
  // Mid-turn durability for the turn-boundary autosave. Guarded on `showTitle` because the `run` held while
  // the title is up is a dormant throwaway (see clearRun) — persisting it would resurrect a phantom Continue.
  flushSave: () => {
    const s = get();
    // REPLAY VIEWER: while a replay runs, `s.run` is the SPECTATED run's synthetic render state — persisting
    // it (tab hide, quit-to-title) would overwrite the player's real in-progress save with someone else's game.
    if (s.replaying) return;
    // PRE-RUN (owner 2026-09-30, R-PERSIST-01): at the title, the Practice setup screen or the HERO PICKER no
    // game has started, and `s.run` is either the dormant throwaway or the previous save — neither is written.
    // This was `s.showTitle` only, so "Main Menu" from the hero picker (showTitle false, heroChoices set)
    // persisted the throwaway course run and the title then offered it as Continue.
    if (isPreRun(s)) return;
    // Finished, sandbox, or lobby-less (the retired course): never the offered Continue.
    if (!isResumableRun(s.run)) return;
    // EVERY accumulator the turn-boundary autosave persists must be persisted here too. `writeSave` only
    // serializes what it is handed, so an omitted argument does not merely skip an update — it REWRITES the
    // save without that field, and the boot fallback then restarts the accumulator at the resumed wave.
    // `deriveState` was missing here until 2026-08-20, which silently truncated the balance telemetry of
    // every run that was ever quit or tab-hidden (found in a public row whose offers/combats began at wave 7).
    // Capture the live recruit-turn timer so Continue resumes with the SAME seconds left (owner ask 2026-08-24).
    // Only mid-recruit — during combat the clock is irrelevant, and saving its 0 would resume a locked board.
    const turnRemaining = s.run.phase === 'recruit' ? turnClock.get() : undefined;
    autosave.cancel(); // this write carries everything the pending boundary write would, and newer
    writeSave(s.run, s.replayActions, s.capturedBoards, s.telemetryLog, s.deriveState, turnRemaining, s.announced);
    set({ savedTurnRemaining: turnRemaining ?? null });
    // The Replay V2 frames are far too large for that localStorage payload — they persist to IndexedDB
    // instead, and this is the one place the CURRENT (still open) round gets written. Without it, quitting
    // mid-shop would lose every action taken since the round opened.
    persistReplayWave(s.run, s.replayFrames, replayInspectTrail, s.run.wave);
    set({ savedRun: s.run });
    // CROSS-DEVICE SAVES: Save & Quit / tab hide pushes the save to the account (any phase; a no-op for guests).
    if (!cloudMovedLock) void cloudSave.requestUpload();
  },
  heroArmed: false,
  heroArmedSlot: 0,
  equipArmed: false,
  endTurnAnimating: false,
  combatEnemyDeaths: 0,
  combatBuffs: null,
  combatQuestDelta: null,
  combatTriggeredQuests: {},
  combatPlayerRuneProgress: null,
  combatEnemyRuneProgress: null,
  combatCompletedQuests: [],
  sellTick: 0,
  inspect: null,
  inspectFrom: null,
  // Boot into the title screen (the front door); the hero picker opens once a mode is chosen. The one exception
  // is a ranked entry left open by the last session (R-RANK-06): its hero picker comes straight back.
  heroChoices: BOOT_ENTRY?.heroChoices ?? null,
  pendingSeed: BOOT_ENTRY?.seed,
  rankedEntry: BOOT_ENTRY,
  lastHeroOffer: [],
  heroReroll: BOOT_ENTRY?.heroReroll ?? null,
  runeLockInCue: null,
  runeArrival: null,
  setRuneArrival: (a) => set((st) => (a
    // A new PENDING starts a new sequence; a phase change on the rune already cued keeps its number, so the
    // badge sees one continuous arrival rather than two.
    ? { runeArrival: { ...a, seq: a.phase === 'pending' ? (st.runeArrival?.seq ?? 0) + 1 : (st.runeArrival?.seq ?? 1) } }
    : { runeArrival: null })),
  showTitle: !BOOT_ENTRY,
  showLeaderboard: false,
  pendingMode: 'lobby',
  // Default to the compact, art-forward card (full rules text on hover). Flip in the Esc menu.
  compactCards: true,
  toggleCompact: () => set((s) => ({ compactCards: !s.compactCards })),
  playerName: loadPlayerName(),
  setPlayerName: (name) => {
    const playerName = name.slice(0, 24).trim();
    try { localStorage.setItem('ascent.playername', playerName); } catch { /* ignore */ }
    set({ playerName });
    // Keep the identity's display name in step (rides on rows as `author`).
    void supabaseAuthProvider.setDisplayName(playerName);
    // C2b: claim/keep the `#tag` for this name, and mirror the resulting handle into `account`.
    if (playerName) void claimHandle(playerName).then((h) => { if (h) set((st) => ({ account: { ...st.account, discriminator: h.discriminator } })); });
    syncProfileFromServer(playerName); // the server row (if any) is authoritative — now keyed on user_id
  },
  // ACCOUNTS C2 — mirrored from the identity seam; seeded at boot + updated by the onChange subscription above.
  // `discriminator` (the `#4821` tag) comes from the profile row, not auth — filled in by `claimHandle`.
  account: { userId: currentIdentity()?.userId ?? null, email: currentIdentity()?.email ?? null, anonymous: currentIdentity()?.anonymous ?? true, discriminator: null },
  accountPanelOpen: false,
  openAccountPanel: () => set({ accountPanelOpen: true }),
  closeAccountPanel: () => set({ accountPanelOpen: false }),
  sendMagicLink: (email) => supabaseAuthProvider.signInWithEmail(email),
  verifyEmailCode: (email, code) => supabaseAuthProvider.verifyEmailCode(email, code),
  signOutAccount: async () => {
    await supabaseAuthProvider.signOut();
    // Sign-out drops the session; a fresh anonymous one is minted on next load (restore()). Reflect the
    // signed-out state immediately so the panel updates without a reload.
    set({ account: { userId: null, email: null, anonymous: true, discriminator: null } });
    void loadGuides(); // GUIDES: a sign-out whose request fails fires no identity change, so the last account's guides are cleared here
  },
  playerAvatar: loadPlayerAvatar(),
  setPlayerAvatar: (id) => {
    try { if (id) localStorage.setItem('ascent.avatar', id); else localStorage.removeItem('ascent.avatar'); } catch { /* ignore */ }
    // Published to your profile row (2026-10-16) so the Leaderboard and your Career show it to everyone. Best-effort.
    void pushProfileAvatar(id);
    set({ playerAvatar: id });
  },
  avatarPickerOpen: false,
  cosmeticsTab: 'avatar',
  openCosmetics: (tab) => set({ avatarPickerOpen: true, cosmeticsTab: tab ?? 'avatar' }),
  openAvatarPicker: () => set({ avatarPickerOpen: true, cosmeticsTab: 'avatar' }),
  closeAvatarPicker: () => set({ avatarPickerOpen: false }),
  practiceTimer: loadPracticeTimer(),
  practiceSetupOpen: false,
  practiceDraft: loadPracticeConfig(),
  setPracticeTimer: (mult) => {
    // 0 = Unlimited (no turn clock); otherwise clamp to the 1-4x multiplier.
    const practiceTimer = mult === 0 ? 0 : Math.min(4, Math.max(1, Math.round(mult)));
    try { localStorage.setItem('ascent.practicetimer', String(practiceTimer)); } catch { /* ignore */ }
    set({ practiceTimer });
  },
  combatSpeed: loadCombatSpeed(),
  setCombatSpeed: (speed) => {
    const combatSpeed = Math.min(5, Math.max(0.5, Math.round(speed * 10) / 10)); // clamp 0.5–5×, snap to 0.1
    try { localStorage.setItem('ascent.combatspeed', String(combatSpeed)); } catch { /* ignore */ }
    set({ combatSpeed });
  },
  fpsCap: loadFpsCap(),
  setFpsCap: (cap) => {
    saveFpsCap(cap);
    set({ fpsCap: cap });
  },
  combatRampUp: loadCombatRampUp(),
  setCombatRampUp: (on) => {
    try { localStorage.setItem('ascent.combatrampup', String(on)); } catch { /* ignore */ }
    set({ combatRampUp: on });
  },
  showOpponentSkins: loadShowOpponentSkins(),
  setShowOpponentSkins: (on) => {
    try { localStorage.setItem('ascent.showopponentskins', String(on)); } catch { /* ignore */ }
    set({ showOpponentSkins: on });
  },
  replayActions: BOOT_SAVE?.actions ?? [],
  // REPLAY V2: seed the resume point synchronously (the store must be constructible without awaiting storage),
  // then splice the persisted earlier rounds in front of it as soon as IndexedDB answers — see
  // `hydrateReplayDraft`, kicked off just below the store. `partial` starts TRUE and is cleared by a
  // successful hydration, so the pessimistic label is the one that survives a failure.
  replayFrames: BOOT_SAVE ? seedReplayFrames(BOOT_SAVE.run) : [], // no save → the dormant throwaway run, never uploaded
  replayPartial: BOOT_SAVE != null,
  replaying: false,
  combatReplayDone: false,
  replayEotCue: null,
  replayEotDone: 0,
  replaySession: null,
  replayDragGhost: null,
  lastReplay: null,
  lastMatch: null,
  gauntletResult: null,
  gauntletReward: null,
  gauntletSaving: null,
  gauntletSaveDeferred: null,
  replaySeekEpoch: 0,
  latestBatch: null,
  beatRevision: 0,
  latestCombatTimeline: null,
  beatDraft: null,
  beatDraftLive: false,
  setBeatDraft: (beatDraft) => set({ beatDraft }),
  setBeatDraftLive: (beatDraftLive) => set({ beatDraftLive }),
  telemetryLog: BOOT_SAVE?.telemetry ?? emptyTelemetryLog(),
  deriveState: BOOT_SAVE?.derive ?? beginDerive(BOOT_SAVE?.run ?? createRun(randomSeed())),
  announced: announcedFor(BOOT_SAVE?.announced, BOOT_SAVE?.run.seed ?? -1),
  combatOdds: null,
  // A line spoke: record it and persist it on idle time (the phase-boundary autosave alone could leave a line
  // unrecorded between a reload and the next boundary, and a Continue would then replay it).
  markAnnounced: (event, wave, take, reshuffle) => {
    const s = get();
    const announced = withAnnounced(announcedFor(s.announced, s.run.seed), event, wave, take, reshuffle);
    set({ announced });
    if (s.showTitle || s.replaying || s.run.sandbox || s.run.phase === 'gameover' || s.run.phase === 'victory') return;
    autosave.schedule([s.run, s.replayActions, s.capturedBoards, s.telemetryLog, s.deriveState, undefined, announced]);
  },
  capturedBoards: BOOT_SAVE?.boards ?? [],
  exportReplay: () => ({ seed: get().run.seed, heroId: get().run.heroId, mode: get().run.mode, actions: get().replayActions }),
  dispatch: (action) => {
    // REPLAY VIEWER: while a recorded run is playing back, the replay player owns the store's `run` (a pure
    // render target — state replay never reduces). Swallow every live dispatch here so nothing — the arena's
    // auto-settle/end-combat effects, or a stray click — fires a side effect (upload / autosave / rating /
    // telemetry) or fights the player. The combat ARENA still animates (it reacts to `run`, not to dispatch).
    if (get().replaying) return;
    if (versusRefuses(get().run, action)) return; // VERSUS: a paused match (or a held shop) takes no input
    if (localMateRefuses(action)) return; // SCENE BUILDER DUOS (dev): the placeholder teammate's screen never ends a turn
    // VERSUS (R-VERSUS-EARLY-EOT-01): an End Turn started at the round's close commits once its fight is in.
    if (holdUntilVersusFight(get().run, action, () => get().dispatch(action))) return;
    action = versusAction(get().run, action); // VERSUS: End Turn parks the side for the server
    action = localMateAction(get().run, action); // SCENE BUILDER DUOS (dev): End Turn is the team fight
    // The run BEFORE the action — the tutorial bus reads it to resolve a buy/play/sell uid back to its cardId
    // (the card is gone from the committed run). Captured only to hand to the bus; the reducer never sees it.
    const prev = get().run;
    // TUTORIAL gate: a guided step locks input to its one coached action (and, for a buy/play, its one card),
    // so a new player can't get ahead. Inert on every non-tutorial run. Dropped actions fire a coach nudge.
    const gate = gateBlocks(action, prev);
    if (gate.blocked) { if (gate.reason) notifyGateNudge(gate.reason); return; }
    // A clock-window Equipment (Thymepiece) anchors to the turn clock's reading at activation. The engine never
    // reads a clock, so the reading rides the ACTION — stamped here, once, so it is what gets recorded and
    // replayed. RAW `turnClock` seconds: Practice's multiplier and the sandbox's frozen clock only change how
    // many real seconds a clock-second lasts; the window is 8 clock-seconds in every mode.
    if (action.type === 'activateEquipment' && action.clockSeconds === undefined && prev.phase === 'recruit') {
      // A parked Gold Fuse (every lobby + Practice: no clock until 10 Gold is spent; Gauntlet: 30) reads as the
      // seconds it starts from (this round's standard length, times Practice's multiplier; Gauntlet 60) — see goldClock.ts.
      action = { ...action, clockSeconds: goldClockReading(goldClockOf(prev, get().practiceTimer), turnClock.get()) };
    }
    set((s) => {
      // MEASURED for the perf HUD, keyed by action type: `reduce` is the single chokepoint for all run
      // logic (shop rolls, combat resolution, end-of-turn), so if a hitch is game logic it shows up here
      // with the action that caused it. No-op passthrough when the monitor is off.
      // BEAT SYSTEM (PR 3): in DEV, resolve through `reduceWithPresentation` to capture the source-attributed
      // batch for the Beat Lab viewer; prod stays on plain `reduce` (zero collector allocation). Gameplay
      // result is identical either way — the collector only records (proven by the equivalence test).
      const captureBeats = import.meta.env.DEV;
      /**
       * PER-CARD ATTRIBUTION (owner ask 2026-08-29: "i want the perf hud to be so good that it points at
       * cards or mechanics or effects that are causing slowdowns").
       *
       * `reduce:<action>` already gave MECHANIC-level cost — how expensive a play is, versus a buy, versus
       * End of Turn. What it could not say is WHICH CARD, and "playing something is slow" is not a fix.
       *
       * Actions that name a card get its id folded into the label, so the timing reads `reduce:play:dw_foreman`
       * and the report can point at the card itself. Cardinality is bounded by what a session actually
       * touches (a few dozen), not by the ~500-card pool.
       */
      const acted = 'uid' in action && typeof action.uid === 'string'
        ? [...s.run.hand, ...s.run.board].find((c) => c.uid === action.uid)?.cardId
          ?? s.run.shop.find((o) => o.uid === action.uid)?.cardId
        : undefined;
      const label = acted ? `reduce:${action.type}:${acted}` : `reduce:${action.type}`;
      // Where a keyword this action gives should send its beam from (R-FX-KEYWORD-ORIGIN-01): a targeted spell =
      // the pointer, an untargeted spell = the hero portrait, a hero power = its slot. A deferred pick (Choose One,
      // an aimed Shout or spell) names its card on the run, not on the action.
      {
        const a = action as { type: string; targetUid?: string; uid?: string; slot?: number };
        const pendingSpell = a.type === 'battlecryTarget' ? !!s.run.pendingTarget?.spell : a.type === 'chooseOne' ? !!s.run.chooseOne?.spell : false;
        const spell = pendingSpell || (!!acted && !!CARD_INDEX[acted]?.spell);
        const targeted = typeof a.targetUid === 'string' || (a.type === 'heroPower' && typeof a.uid === 'string');
        // An Equipment with its own effect (the Deathfibrillator's bolt) already shows the way: no beam beside it.
        const equip = a.type === 'activateEquipment' ? EQUIPMENT_INDEX[s.run.equipment?.selectedEquipmentId ?? ''] : undefined;
        noteShopActionOrigin(equip && !equip.useFxId ? 'equipment' : a.type, spell, targeted, a.slot ?? 0);
      }
      const beat = perfMonitor.measure(label, () =>
        captureBeats ? reduceWithPresentation(s.run, action, true) : { state: reduce(s.run, action), batch: null },
      );
      // CHOREOGRAPHER PR 3: resolution and commit are now separate steps sharing ONE commit path, so the
      // prepared End-of-Turn transaction commits identically to an ordinary dispatch.
      return commitResolvedAction(s, action, beat.state, beat.batch, captureBeats, set);
    });
    // HOW FAST THE PLAYER IS ACTING (R-PERF-APM-01): every ACCEPTED Shop action is noted before React renders it, so
    // its presentation can ask whether input is rapid (`fx/actionPressure.ts`). Presentation only: nothing the
    // reducer, a replay or a snapshot reads.
    if (prev.phase === 'recruit' && get().run !== prev) noteShopAction(action.type);
    // Feed the tutorial action bus AFTER the commit — a no-op (one set-size check) on every non-tutorial run,
    // so it's safe on the hot path. Only the tutorial controller subscribes, and only while a course is live.
    notifyTutorialActions(action, prev, get().run);
    versusAfterCommit(action, prev, get().run);
    localMateAfterCommit(action, get().run);
    // LIVE RANKED LOBBY: the watchers replay it (a no-op with nobody watching). A REJECTED action (the reducer returned
    // the same run: no Gold, a full board) is not tagged: the stands would ring its success sound for nothing.
    if (get().run.mode !== 'versus' && get().run !== prev) tapAct(action);
  },
  presentationTx: null,
  /**
   * CHOREOGRAPHER PR 3 (blueprint §5.2–§5.4). Resolve the action NOW, keep `before` on screen, hand the
   * caller the batch to compile and play. No reducer action is dispatched per beat while it plays — the
   * consequences are a visual projection over `before`, never a second gameplay pass.
   */
  preparePresentationAction: (action) => {
    const s = get();
    // REPLAY VIEWER: End of Turn resolves through here (NOT dispatch), so it needs the same inertness guard —
    // a viewer clicking the End Turn gem during playback must never resolve gameplay against the synthetic run.
    if (s.replaying) return null;
    if (s.presentationTx) return s.presentationTx; // already prepared — never resolve twice
    if (versusRefuses(s.run, action)) return null; // VERSUS: a paused match takes no End Turn either
    if (localMateRefuses(action)) return null; // SCENE BUILDER DUOS (dev): nor the placeholder teammate's screen
    action = versusAction(s.run, action); // VERSUS: End Turn parks the side for the server
    action = localMateAction(s.run, action); // SCENE BUILDER DUOS (dev): End Turn is the team fight
    const prepared = prepareActionWithPresentation(s.run, action);
    // SPECTATORS (owner 2026-10-15): the End Turn press and the beats it is about to play, tapped NOW so the stands
    // play the same recorded beats in step with this screen (a no-op with nobody watching).
    if (action.type === 'faceOmen' && spectatorTapOn()) tapEndTurn(eotRecordOf(prepared.batch, 0, prepared.after));
    // The moment End Turn was pressed, on the replay frames' clock — where a replay starts this End of Turn's
    // beats (the fight's own frame lands at the commit, after them). See `CombatFrame.eot`.
    if (action.type === 'faceOmen') pendingEotAtMs = replayClockTick();
    set({ presentationTx: prepared });
    return prepared;
  },
  /**
   * Commit the held transaction. Routes through `commitResolvedAction`, the SAME helper `dispatch` uses, so
   * telemetry, the fight ledger, the replay log, autosave and captured boards all happen exactly once and
   * identically to an ordinary dispatch. Idempotent: a double-commit (playback finishing as the component
   * unmounts) is a no-op rather than a duplicated action.
   */
  commitPresentationAction: () => {
    const s = get();
    if (s.replaying) return; // REPLAY VIEWER: same guard as prepare — nothing commits against a synthetic run
    const tx = s.presentationTx;
    if (!tx) return;
    // VERSUS (R-VERSUS-EARLY-EOT-01): End Turn started at the round's close; its commit lands the fight, so it waits for it.
    if (holdUntilVersusFight(s.run, tx.action, () => get().commitPresentationAction())) return;
    const prev = s.run; // the run BEFORE this commit — for the tutorial bus, same as `dispatch`
    set({ presentationTx: null }); // cleared FIRST, so a re-entrant call can't commit twice
    set((st) => commitResolvedAction(st, tx.action, tx.after, tx.batch, import.meta.env.DEV, set));
    // Feed the tutorial action bus — the CHOREOGRAPHED commit path (End of Turn → `faceOmen`) goes through
    // here, NOT `dispatch`, so without this the tutorial never sees End Turn and a coached "end your turn" step
    // stalls forever. No-op on every non-tutorial run.
    notifyTutorialActions(tx.action, prev, get().run);
    versusAfterCommit(tx.action, prev, get().run);
    localMateAfterCommit(tx.action, get().run);
    if (get().run.mode !== 'versus' && get().run !== prev) tapAct(tx.action);
  },
  /**
   * Drop a prepared transaction without committing. Only legitimate when the run itself is being abandoned
   * (quit to title, new run) — otherwise End Turn would resolve and then silently un-resolve. Anything else
   * should commit; the blueprint's failure rule is "never softlock End Turn" (§5.6).
   */
  cancelPresentationAction: (reason) => {
    if (!get().presentationTx) return;
    if (import.meta.env.DEV) console.warn(`[choreographer] prepared action cancelled: ${reason}`);
    set({ presentationTx: null });
  },
  armHero: (slot = 0) => { if (!get().replaying && !versusFreeze(get().run)) set((s) => ({ heroArmed: !s.heroArmed, heroArmedSlot: slot, equipArmed: false })); },
  armEquipment: () => { if (!get().replaying && !versusFreeze(get().run)) set((s) => ({ equipArmed: !s.equipArmed, heroArmed: false })); },
  setEndTurnAnimating: (v) => set({ endTurnAnimating: v }),
  stampReplayOdds: (odds) => {
    const s = get();
    if (s.replaying) return;
    if (s.run.phase === 'combat' && s.combatOdds?.wave !== s.run.wave) set({ combatOdds: { wave: s.run.wave, odds } }); // the announcer's mirror
    const frames = s.replayFrames;
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      if (f?.kind === 'combat') {
        if (f.wave !== s.run.wave || f.odds) return; // a stale probe (a frame already stamped, or a later round's)
        const next = frames.slice();
        next[i] = { ...f, odds };
        set({ replayFrames: next });
        return;
      }
    }
  },
  duelPreview: false,
  setDuelPreview: (v) => set({ duelPreview: v }),
  combatStaged: false,
  setCombatStaged: (v) => set({ combatStaged: v }),
  wipeIdle: true,
  setWipeIdle: (v) => set({ wipeIdle: v }),
  oppDmgDealt: 0,
  setOppDmgDealt: (n) => set({ oppDmgDealt: n }),
  setCombatEnemyDeaths: (n) => set({ combatEnemyDeaths: n }),
  setCombatBuffs: (b) => set({ combatBuffs: b }),
  setCombatQuestDelta: (d) => set({ combatQuestDelta: d }),
  setCombatTriggeredQuests: (ids) => set({ combatTriggeredQuests: ids }),
  setCombatRuneProgress: (player, enemy) => set({ combatPlayerRuneProgress: player, combatEnemyRuneProgress: enemy }),
  setCombatCompletedQuests: (ids) => set({ combatCompletedQuests: ids }),
  inspectCard: (view, from) => {
    sfx.inspect();
    set({ inspect: view, inspectFrom: { of: view, ...from } });
    // REPLAY V2: record the open into the inspect trail (literal 1:1 — the viewer sees the same panel open
    // on the same card at the same moment). Recruit only (inspect's only live surface), never while a replay
    // is itself the thing setting/reading `inspect`.
    const s = get();
    if (!s.replaying && s.run.phase === 'recruit') recordInspectEvent(view);
  },
  clearInspect: () => {
    const s = get();
    set({ inspect: null });
    if (!s.replaying && s.inspect) recordInspectEvent(null);
  },
  startHeroSelect: () => set(() => { const seed = randomSeed(); return { pendingSeed: seed, heroChoices: rollHeroChoices(tribesForSeed(seed)), heroReroll: null }; }),
  rerollHero: (slot) => {
    const s = get();
    if (!s.heroChoices || s.heroReroll || s.pendingSeed === undefined || s.pendingMode === 'versus') return;
    const r = rollHeroReroll(s.pendingSeed, s.heroChoices, slot, heroRerollPoolOf(s));
    if (!r) return;
    const heroChoices = applyHeroReroll(s.heroChoices, r);
    // THE RANKED ENTRY (R-RANK-06) carries the re-roll, so a restart on hero select reopens the SAME (re-rolled) heroes
    // with the re-roll spent: closing the game never refunds it.
    const entry = s.pendingMode === 'lobby' && s.rankedEntry && s.rankedEntry.seed === s.pendingSeed
      ? { ...s.rankedEntry, heroChoices, heroReroll: r } : null;
    if (entry) saveRankedEntry(entry);
    set({ heroChoices, heroReroll: r, ...(entry ? { rankedEntry: entry } : {}) });
  },
  pickHero: (heroId) => {
    // GAUNTLET: a stage that is gone by the time a hero is picked starts nothing — back to the title.
    const pre = get();
    if (pre.pendingMode === 'gauntlet' && !gauntletStage(pre.pendingGauntletStage ?? -1)) {
      set({ heroChoices: null, pendingSeed: undefined, pendingGauntletStage: undefined, showTitle: true, titleView: 'menu' });
      return;
    }
    dropBoardFx(); // outside the updater: `set`'s callback is a pure state derivation, not a place for effects
    // GOD MODE (owner 2026-10-08): a God Mode practice run. Nothing about it persists, so it never takes the save slot.
    const godPick = pre.pendingMode === 'practice' && pre.practiceDraft.godMode === true;
    // QUITTING COSTS RATING (R-RANK-05): the new run REPLACES the one saved save slot, so an unfinished
    // RATED save it overwrites is abandoned. Outside the updater (a queue write).
    // A God Mode run replaces nothing (it is never saved), so the player's real save is left alone.
    if (!godPick) settleAbandonedRun(get().savedRun);
    // Labelled (desktop jank pass 2026-10-18): building the lobby run is one synchronous block on the hero pick.
    perfMonitor.measure('run:start', () => set((s) => {
      // The run's par comes from the player's rating-derived Line (career skill pressure).
      // A lobby run needs its 8 seats built alongside it, so it goes through its own constructor.
      // The seed the hero offer was rolled against (`pendingSeed`) — so the tribes the picker filtered on are the
      // tribes this run gets. A picker opened without one (older flows, tests) rolls fresh here.
      const seed = s.pendingSeed ?? randomSeed();
      // Practice is a lobby too (2026-07-31): same seats + recorded opponents, its own rules on top. It
      // reads the shared board pool but never writes (every upload path is gated on mode !== 'practice').
      // THE LEGACY COURSE IS GONE FROM PLAY (owner 2026-09-30, R-PERSIST-01): every hero pick builds a LOBBY run.
      // Anything but Practice is a plain lobby; the old 'ascent' / 'rift' course branch (`createRun` with a
      // 17-round clock and a Line) is no longer reachable from any menu. GAUNTLET builds its stage run (spec §2).
      const stage = s.pendingMode === 'gauntlet' ? gauntletStage(s.pendingGauntletStage ?? -1) : undefined;
      const mode: 'lobby' | 'practice' = s.pendingMode === 'practice' ? 'practice' : 'lobby';
      // Practice carries the setup options chosen on the Practice screen (bots vs recorded opponents, health,
      // tribe surge); a plain lobby uses none.
      // GOD MODE (owner 2026-10-08): God Mode's own fixed config (every hero, Unlimited health, every tribe, no timer;
      // the player's Sandbox settings are untouched), no round cap, then stamped sandbox + godMode + 999 Gold.
      const god = mode === 'practice' && !stage && s.practiceDraft.godMode === true;
      // UNRANKED (R-UNRANKED-01): a trial picked on the Unranked tab. Seated like Ranked (the player's medal band, the
      // session's exclusions), with Unranked runs tried first (`createLobbyRun` reads the trial).
      const trial = mode === 'lobby' && !stage ? trialById(s.pendingTrial) : null;
      const built = stage ? createGauntletRun(seed, heroId, stage) : trial ? createLobbyRun(seed, heroId, {}, 'lobby', undefined, undefined, ratedSeatOptions(s.profile), { trialId: trial.id }) : createLobbyRun(seed, heroId, god ? { maxRounds: GOD_MODE_MAX_ROUNDS } : {}, mode,
        mode === 'practice' ? (god ? godPracticeConfig(s.practiceDraft) : practiceDraftForRun(s.practiceDraft)) : undefined, undefined,
        // MATCHMAKING BAND (R-LOBBY-09): a RATED lobby draws its recorded seats from the band of the player's medal.
        // Your own runs are seated like anyone else's (owner 2026-09-30). A PRACTICE game draws the band of the
        // Opponent Rank picked on its setup screen (R-PRACTICE-RANK-01; `createLobbyRun` reads it off the config, All
        // Ranks = none); God Mode keeps the pool on hand, as before.
        // OPPONENTS FIRST (R-RANKED-OPPONENTS-FIRST-01): a ranked entry's table (picked at Play) is the one it sits at.
        mode === 'lobby' ? { ...ratedSeatOptions(s.profile), ...(rankedTableFor(s, seed) ? { table: rankedTableFor(s, seed) } : {}) } : god ? {} : seatExclusionsFor(practiceStrengthBand(s.practiceDraft.rank), opponentPoolLoader()));
      const run = god ? makeGodModeRun(built) : built;
      // MEDAL RANK: a RATED lobby is minted its stable ranked identity HERE, once, and it travels with the save
      // — a retried settlement always names the same run. Practice (and every other mode) gets none.
      // THE RANKED ENTRY (R-RANK-06): the id was already minted at the Play confirmation, so the game that follows
      // carries it; an abandon and a finish can then never both settle for one entry.
      const entry = s.rankedEntry && s.rankedEntry.seed === seed ? s.rankedEntry : null;
      if (mode === 'lobby' && !stage && !trial) run.runId = entry?.runId ?? mintRunId(); // a Gauntlet stage or an Unranked game is never rated
      // RANK AT START (R-TELEMETRY-RANK-01): pin the medal + rank this rated game starts in, once; telemetry reads it.
      pinMedalAtStart(run, s.profile);
      // POOL TELEMETRY (fix 2026-09-28): note where the live pool came from when this table was seated.
      if (run.lobby?.poolAtStart) {
        const poolState = opponentPoolLoader()?.state();
        run.lobby.poolAtStart.source = poolState?.source ?? 'none';
        if (typeof poolState?.bandWidenings === 'number' && run.lobby.poolAtStart.band) run.lobby.poolAtStart.fetchWidenings = poolState.bandWidenings;
      }
      recordRunCosmetics(run);
      // THE HERO RE-ROLL (R-HERO-REROLL-01): the run records the re-roll its offer took (slot, old, new).
      if (s.heroReroll && s.heroChoices?.[s.heroReroll.slot] === s.heroReroll.to) run.heroReroll = { ...s.heroReroll };
      // Get the opponent seats built while the player reads their opening shop, not while they wait for it.
      if (run.lobby) warmLobbyDrivers(run);
      writeSave(run, []); // the new run is now the resumable save (a no-op for a God Mode run: `sandbox`)
      // GOD MODE: Continue keeps offering the player's real saved run, never the God Mode game.
      return { run, savedRun: god ? s.savedRun : run, lastRunBoards: 0, presentationTx: null, heroArmed: false, endTurnAnimating: false, sellTick: 0, inspect: null, heroChoices: null, heroReroll: null, pendingSeed: undefined, pendingGauntletStage: undefined, pendingTrial: undefined, lastHeroOffer: s.heroChoices ?? [heroId], showTitle: false, avatarPickerOpen: false, replayActions: [], capturedBoards: [], replayFrames: beginReplayCapture(run), replayPartial: false, ...freshObservers(run), ...RANK_SLICE_RESET, ...(run.runId ? { rankedEntry: null } : {}) };
    }));
    // A rated game now holds the entry's id (and is the save), so the entry record is spent. Outside the updater (storage).
    if (get().rankedEntry === null) clearRankedEntry();
  },
  startVersusRun: (run) => {
    dropBoardFx();
    get().cancelPresentationAction('start Versus');
    set({ run, lastRunBoards: 0, presentationTx: null, heroArmed: false, endTurnAnimating: false, sellTick: 0, inspect: null, heroChoices: null, pendingSeed: undefined, showTitle: false, avatarPickerOpen: false, replayActions: [], capturedBoards: [], replayFrames: [], replayPartial: false, ...PAGES_CLOSED, ...freshObservers(run), ...RANK_SLICE_RESET });
  },
  leaveVersusRun: () => {
    if (get().run.mode === 'versus') restoreSaveSlot();
    set({ showTitle: true, heroChoices: null, titleView: 'versus', ...PAGES_CLOSED });
  },
  newRun: (seed, heroId) => {
    dropBoardFx();
    settleAbandonedRun(get().savedRun); // R-RANK-05: replacing an unfinished rated save abandons it
    set((s) => {
      // A lobby run, like pickHero's (R-PERSIST-01) — never the retired course.
      const run = recordRunCosmetics(createLobbyRun(seed ?? randomSeed(), heroId ?? DEFAULT_HERO_ID, {}, 'lobby', undefined, undefined,
        ratedSeatOptions(s.profile))); // R-LOBBY-09 band; own runs seat like anyone's (owner 2026-09-30)
      pinMedalAtStart(run, s.profile); // R-TELEMETRY-RANK-01: the medal + rank this game starts in
      warmLobbyDrivers(run);
      writeSave(run, []);
      return { run, savedRun: run, lastRunBoards: 0, presentationTx: null, heroArmed: false, endTurnAnimating: false, sellTick: 0, inspect: null, heroChoices: null, showTitle: false, avatarPickerOpen: false, replayActions: [], capturedBoards: [], replayFrames: beginReplayCapture(run), replayPartial: false, ...freshObservers(run), ...RANK_SLICE_RESET };
    });
  },
  // Practice shows EVERY hero — but "every" still means every PICKABLE one. It was reading the raw registry, so
  // a disabled hero stayed selectable here after being pulled from the Ascent picker (owner 2026-07-28).
  // Practice now opens a SETUP screen first (owner ask 2026-08-24): opponents / health / time / tribe surge.
  // `confirmPracticeSetup` then opens the hero picker. The old direct-to-picker behaviour is that flow minus
  // the setup step.
  // SANDBOX MODE IS PRE-SELECTED every time Practice opens (owner 2026-10-08); the rest of the draft is kept.
  startPractice: () => set((s) => {
    const practiceDraft: PracticeConfig = { ...s.practiceDraft, godMode: false };
    savePracticeConfig(practiceDraft);
    return { showTitle: false, practiceSetupOpen: true, avatarPickerOpen: false, practiceDraft };
  }),
  setPracticeDraft: (partial) => set((s) => {
    const next = { ...s.practiceDraft, ...partial };
    savePracticeConfig(next);
    return { practiceDraft: next };
  }),
  confirmPracticeSetup: () => { set((s) => {
    // The chosen time multiplier IS the Practice shop-timer knob — apply it so the in-run clock and its dropdown
    // both start where the setup screen left them.
    try { localStorage.setItem('ascent.practicetimer', String(s.practiceDraft.timeMult)); } catch { /* ignore */ }
    const seed = randomSeed();
    // Practice is always vs players (2026-09-29); the bots option is gone from the setup screen.
    // The dev-only Set pick never survives into a player build (`practiceDraftForRun`).
    const draft: PracticeConfig = { ...practiceDraftForRun(s.practiceDraft), opponents: 'players' };
    // GOD MODE (owner 2026-10-08) offers every hero: the offer reads God Mode's fixed config, while `practiceDraft`
    // keeps the player's Sandbox Mode settings untouched (only the run uses the God Mode ones).
    const effective = draft.godMode === true ? godPracticeConfig(draft) : draft;
    // `practiceTimer` stays the player's own choice: God Mode never reads it (a sandbox run has no Practice clock),
    // and a 0 left in memory would make a Practice save resumed later this session silently untimed.
    return { practiceSetupOpen: false, practiceDraft: draft, practiceTimer: draft.timeMult, pendingMode: 'practice', pendingSeed: seed, heroChoices: practiceHeroChoiceIds(effective.heroes, practiceRunTribes(seed, effective)), heroReroll: null };
  });
    // OPPONENT RANK (R-PRACTICE-RANK-01): the pool may hold the player's own rank's sample, not the picked rank's.
    // Start fetching that one NOW, while the hero is being picked, so the launch rarely has to wait for it (the
    // curtain's gate waits for whatever is left). Nothing to do when the bands agree, and never for God Mode.
    if (pendingPracticeRank(get()) !== null) void opponentPoolLoader()?.matchBand();
  },
  cancelPracticeSetup: () => set({ practiceSetupOpen: false, showTitle: true, titleView: 'menu' }),
  // LOBBY: eight seats, elimination, no fixed round count. Uses the ASCENT offer — three heroes, not the whole
  // roster (owner 2026-07-29). A lobby is a real run you can lose, so the pick should be a decision made under
  // the same constraint as Ascent's; Practice's all-heroes list is a sandbox affordance and reads as one.
  // THE RANKED ENTRY (owner 2026-10-11, R-RANK-06): reached only through the Play card's confirmation. It commits
  // the entry (ranked id + seed + hero offer, persisted) and opens its picker. An entry still live (a session
  // closed on hero select, or the opponent wait cancelled) is RESUMED, never re-rolled: same id, same heroes.
  startLobby: () => {
    const open = (entry: RankedEntry): void => {
      set({ showTitle: false, pendingMode: 'lobby', pendingTrial: undefined, pendingSeed: entry.seed, heroChoices: entry.heroChoices, heroReroll: entry.heroReroll ?? null, rankedEntry: entry, avatarPickerOpen: false });
    };
    const live = get().rankedEntry;
    if (live) { open(live); return Promise.resolve(true); }
    // OPPONENTS FIRST (owner 2026-10-31, R-RANKED-OPPONENTS-FIRST-01): the table is picked NOW, before the offer, so
    // it needs the pool. Loaded (the usual case: it loads at startup) = dealt at once, behind the shut gate. Still
    // loading = the gate's crystal holds while "Finding opponents..." shows over it (`rankedEntryPoolGate`); Cancel goes
    // back to the menu with nothing owed (no entry was committed yet).
    const deal = (): void => {
      // Usually already dealt in idle time while the confirmation was on screen (`prepareRankedDeal`), so the gate's
      // slam never carries the table's build; dealt here only when that is missing or stale.
      const d = takePreparedDeal() ?? dealRankedTable(get().profile);
      const entry: RankedEntry = { runId: mintRunId(), seed: d.seed, heroChoices: d.offer, table: d.table, ...(d.toppedUp ? { toppedUp: true } : {}), at: new Date().toISOString() };
      saveRankedEntry(entry);
      open(entry);
    };
    const loader = opponentPoolLoader();
    if (!loader || loader.state().status === 'ready') { deal(); return Promise.resolve(true); }
    return rankedEntryPoolGate.run().then((outcome) => {
      if (outcome === 'cancel' || get().rankedEntry) return !!get().rankedEntry;
      deal();
      return true;
    });
  },
  abandonRankedEntry: () => {
    const entry = get().rankedEntry;
    if (entry) {
      clearRankedEntry();
      set({ rankedEntry: null });
      settleAbandonedEntry(entry);
    }
    get().openTitle();
  },
  // GAUNTLET: any hero (spec §1), so the picker gets Practice's full-roster list, not the 3-hero roll.
  startGauntlet: (stage) => {
    if (!isStagePlayable(stage, import.meta.env.DEV)) return;
    const seed = randomSeed();
    set({ showTitle: false, pendingMode: 'gauntlet', pendingGauntletStage: stage, pendingSeed: seed, heroChoices: practiceHeroChoiceIds('all', tribesForSeed(seed)), heroReroll: null, avatarPickerOpen: false });
  },
  // UNRANKED (owner 2026-12-02, R-UNRANKED-01): the trial's three-hero offer, rolled the way a lobby's is (playable heroes of
  // the run's tribes). The table is picked at the hero pick, behind the launch curtain's pool gate, like Practice's.
  startUnranked: (trialId) => {
    const trial = trialById(trialId);
    if (!trial || !UNRANKED_OPEN) return; // Unranked is not open yet (owner 2026-12-02): no door starts one
    const seed = randomSeed();
    const { offer } = rankedHeroOffer(runTribesForSeed(seed, trial.setId), new Set(), Math.random);
    set({ showTitle: false, pendingMode: 'lobby', pendingTrial: trial.id, pendingSeed: seed, heroChoices: offer, heroReroll: null, avatarPickerOpen: false });
    // THE TRIAL'S OWN POOL (R-UNRANKED-05): fetched while the hero picker is open, awaited under the launch curtain.
    void ensureTrialPool(trial.id);
  },
  startTutorial: (course) => {
    dropBoardFx();
    // A brand-new tutorial run starts fresh at wave 1, so the coaching cursor must start at step 0 too — clear
    // any saved step from a prior play (Continue resumes the SAME run and does NOT come through here).
    beginCourseFresh(course.id, course.version);
    settleAbandonedRun(get().savedRun); // R-RANK-05: the tutorial run replaces the save slot too
    set(() => {
      // Build the authored `tutorial` run directly — the course forces its own hero (Aster), so there is no
      // picker to route through (mirrors startSceneBuilder). The omen board table and the scripted shop are
      // derived from the course's turns; the run stamps the course id so a reload rehydrates the coaching.
      // A FIXED seed (not `randomSeed()`): the tutorial's combats must play out the SAME way every time so the
      // scripted lessons hold — e.g. the enemy's first swing must reliably kill the T-Rex to teach Echo. Shop is
      // scripted regardless of seed, so pinning it costs nothing.
      const seed = 20260817;
      const authoredBoards = course.turns.map((t) => t.omenBoard);
      const shopScript = course.turns.map((t) => t.shopRolls);
      const attackFirst = course.turns.map((t) => !!t.playerAttacksFirst);
      const forceEnemyTarget = course.turns.map((t) => t.forceEnemyFirstTargetCard ?? '');
      // The authored Runeforge offers, keyed by WAVE (the reducer reads `tutorialRuneScript[s.wave]`).
      const runeScript: Record<number, { runes: string[]; epic?: boolean }> = {};
      for (const t of course.turns) if (t.runeOffer) runeScript[t.turn] = t.runeOffer;
      // A MID-GAME course (Learn Ancients) starts on its own pinned seed, wave, board and table (`createCourseRun`).
      const run = course.midGame
        ? createCourseRun(course)
        : createTutorialRun(seed, course.heroId, course.id, authoredBoards, course.opponentNames, course.rounds, shopScript, attackFirst, forceEnemyTarget, course.discoverTribe, course.seatsRemaining);
      if (Object.keys(runeScript).length > 0) run.tutorialRuneScript = runeScript;
      recordRunCosmetics(run);
      if (run.lobby) warmLobbyDrivers(run); // authored drivers are cheap; keep the warm path uniform
      writeSave(run, []);
      return { run, savedRun: run, lastRunBoards: 0, presentationTx: null, heroArmed: false, endTurnAnimating: false, sellTick: 0, inspect: null, heroChoices: null, showTitle: false, avatarPickerOpen: false, replayActions: [], capturedBoards: [], replayFrames: beginReplayCapture(run), replayPartial: false, ...freshObservers(run), ...RANK_SLICE_RESET };
    });
  },
  startSceneBuilder: (heroId = 'warden', setId = activeSet().id, botLevel) => {
    dropBoardFx();
    set((s) => {
      // The sandbox is a LOBBY GAME AGAINST BOTS (owner ask 2026-09-09) — the same eight seats, pairing,
      // rail and elimination a real game has, so what you build is tested against the flow players meet.
      // It rides the practice-bots lobby with `health: 'unlimited'`: the player's seat is INVULNERABLE
      // regardless of the rules toggle (the reducer restores it every round), and `sandbox` exempts the run
      // from practice's round-15/17 curtains, so it ends only when the lobby does. It skips the hero picker —
      // it's a testing rig, not a scored climb. Re-creating the run per hero runs that hero's own createRun
      // setup (Chaos / Disco Dan / Brackus openers) and rebuilds the seats.
      // `setId` lets the rig play an UNRELEASED set without flipping the global switch and moving real
      // players onto it — the run pins it like any other, so nothing leaks into the live set.
      // GOD rules start on 999 Gold (the panel keeps it topped up); NORMAL rules start on the real opening Gold.
      const level = botLevel ?? s.sbBotLevel;
      const config: PracticeConfig = { opponents: 'bots', botDifficulty: level, health: 'unlimited', timeMult: 1, tribes: [] };
      // `ancients: false`: the rig ignores the release switch and applies ITS OWN toggle below (R-ANCIENTS-RELEASE-01).
      const base = createLobbyRun(randomSeed(), heroId, {}, 'practice', config, setId, undefined, { ...(s.sbDuos ? { duos: true } : {}), ancients: false });
      const plain: RunState = { ...base, sandbox: true, tier: 1, ...(s.sbRules === 'god' ? { embers: 999 } : {}) };
      // ANCIENTS (owner ruling 2026-09-25; Set 2 added 2026-11-16): Scene Builder, Sets 2 and 3, behind the rig's toggle.
      const run: RunState = recordRunCosmetics(s.sbAncients && sceneAncientsSet(setId) ? enableAncients(plain, ancientMeterOverride()) : plain);
      warmLobbyDrivers(run); // build the bot seats while the shop opens, not on the first End Turn
      if (level !== s.sbBotLevel) try { localStorage.setItem(SB_BOT_KEY, String(level)); } catch { /* ignore */ }
      return { run, sbBotLevel: level, savedRun: null, lastRunBoards: 0, presentationTx: null, heroArmed: false, endTurnAnimating: false, sellTick: 0, inspect: null, heroChoices: null, showTitle: false, avatarPickerOpen: false, replayActions: [], capturedBoards: [], replayFrames: beginReplayCapture(run), replayPartial: false, ...RANK_SLICE_RESET, sandboxReplay: false };
    });
  },
  startStageBuilder: async (stage) => {
    // DEV only: in a production build this folds to an early return, so the dynamic import (and its chunk) is dropped.
    if (!import.meta.env.DEV) return;
    get().startSceneBuilder();
    const { useStageBuilder } = await import('./stageBuilder/stageBuilderStore');
    await useStageBuilder.getState().openBuilder(stage ?? 1);
  },
  sbRules: loadSbRules(),
  setSbRules: (rules) => set((s) => {
    try { localStorage.setItem(SB_RULES_KEY, rules); } catch { /* ignore */ }
    if (rules === s.sbRules) return { sbRules: rules };
    // Flipping mid-run moves the Gold to where the new rules would have it: god tops up to the float, normal
    // clamps back to this turn's real budget (the reducer's turn-start value, `maxEmbers`). The clock follows
    // on its own — Recruit derives it from `sbRules`. Nothing else about the run changes.
    if (!s.run.sandbox) return { sbRules: rules };
    const embers = rules === 'god' ? 999 : Math.min(s.run.embers, s.run.maxEmbers + (s.run.maxGoldBonus ?? 0));
    return { sbRules: rules, run: { ...s.run, embers } };
  }),
  sbBotLevel: loadSbBotLevel(),
  sbAncients: loadSbAncients(),
  setSbAncients: (on) => {
    try { localStorage.setItem(SB_ANCIENTS_KEY, on ? '1' : '0'); } catch { /* ignore */ }
    set({ sbAncients: on });
    const run = get().run;
    if (run?.sandbox) get().startSceneBuilder(run.heroId, run.setId);
  },
  sbDuos: loadSbDuos(),
  setSbDuos: (on) => {
    try { localStorage.setItem(SB_DUOS_KEY, on ? '1' : '0'); } catch { /* ignore */ }
    set({ sbDuos: on });
    const run = get().run;
    if (run?.sandbox) get().startSceneBuilder(run.heroId, run.setId);
  },
  sbEditMode: false,
  setSbEditMode: (on) => set({ sbEditMode: on }),
  sbTavernShowsEnemy: false,
  setSbTavernShowsEnemy: (on) => set({ sbTavernShowsEnemy: on }),
  /**
   * Re-enter the combat phase on the CombatResult already stored, so `useCombatReplay` remounts and animates
   * it from beat 0. Byte-identical by construction rather than by luck: nothing re-simulates.
   *
   * Deliberately NOT a re-dispatch of the action that produced the fight. Resolving a real combat also
   * settles Resolve, the wave, quests, telemetry and the autosave; a second `faceOmen` would reach all of
   * that, and the run would silently advance behind a button labelled "watch that again".
   *
   * `combatSettled` is left exactly as it is (already `true` — a fight only reaches `recruit`, where this is
   * callable, once `settleCombat` has run). Recruit.tsx's own "settle once the replay finishes" effect
   * (~line 1422) and its loss-damage sequence (~line 1478) both re-check `!run.combatSettled` before doing
   * anything, so leaving it `true` is what stops the replay from RE-SETTLING. Closing the settle path is
   * only half the job, though: the combat view's exit (`endCombat` → `resolveCombat`) is guarded on
   * `phase === 'combat' && lastCombat` and NOT on `combatSettled`, so merely *leaving* a replay used to
   * settle the lobby round and advance the wave a second time. `sandboxReplay` is what closes that: the
   * exit reads it and calls `exitReplay` instead of dispatching. It is NOT what
   * restarts the animation: `useCombatReplay`'s beat index only resets on `[combat]` — i.e. on `run.lastCombat`
   * changing OBJECT IDENTITY, not on the phase flipping — so the fight is reshuffled into a shallow clone
   * below purely to trip that effect. Same events, same frames — a clone reads identically, it just isn't
   * `===` the last one.
   *
   * Sandbox-gated, and a no-op with no stored fight — the button is hidden in that state, but a store action
   * must not depend on its caller's guard.
   */
  sandboxReplay: false,
  replayLastCombat: () => {
    const s = get();
    // `phase === 'recruit'` is part of the guard, not just the button's: replaying from INSIDE a live fight
    // would swallow that fight's own resolution (the phase never changes, so nothing downstream notices).
    if (!s.run.sandbox || !s.run.lastCombat || s.run.phase !== 'recruit') return;
    set({ run: { ...s.run, phase: 'combat', lastCombat: { ...s.run.lastCombat } }, sandboxReplay: true });
  },
  exitReplay: () => {
    const s = get();
    if (!s.run.sandbox || !s.sandboxReplay) return;
    set({ run: { ...s.run, phase: 'recruit' }, sandboxReplay: false });
  },
  // Quitting mid-turn: persist first (while `showTitle` is still false, so flushSave's guard lets it through),
  // otherwise the turn in progress would roll back to the last phase boundary on Continue.
  // Returning to the title lands on the MAIN menu, not whatever sub-menu was open when the run started (owner
  // ask 2026-08-24: Save & Quit went back to the mode picker) — and with every ladder page closed, since the
  // menu sidebar can open Settings (Save & Quit / Leave replay, "back to the main menu") from any page.
  openTitle: () => {
    get().flushSave();
    // GOD MODE (owner 2026-10-08): leaving a God Mode game puts the save slot back behind the title exactly as a
    // boot would (the real save, or a throwaway when there is none), so Continue never resumes the God Mode game.
    if (get().run.godMode === true || get().run.mode === 'versus') restoreSaveSlot(); // VERSUS never holds the slot either
    set({ showTitle: true, heroChoices: null, titleView: 'menu', ...PAGES_CLOSED, gameMenuOpen: false });
    void syncCloudAtTitle();
  },
  titleView: 'menu',
  setTitleView: (view) => set({ titleView: view }),
  goTo: (dest) => {
    // Every ladder page closes first — the same set `startReplay` clears — so the destination is what paints.
    // The hop stamp lets the destination skip its entry fade (the sidebar it shares with the source stays put).
    const navHopAt = dest === 'menu' ? get().navHopAt : navClockNow();
    // The Practice setup wears the sidebar too (owner 2026-10-16: "add it"): a hop from there closes the setup and
    // brings the title back underneath, the way its Modes crumb does.
    const off = get().practiceSetupOpen ? { practiceSetupOpen: false, showTitle: true } : {};
    switch (dest) {
      case 'menu': set({ ...PAGES_CLOSED, ...off, titleView: 'menu' }); break;
      case 'modes': set({ ...PAGES_CLOSED, ...off, titleView: 'modes', navHopAt }); break;
      case 'career': set({ ...PAGES_CLOSED, ...off, showCareer: true, navHopAt }); break;
      case 'rankings': set({ ...PAGES_CLOSED, ...off, showRankings: true, navHopAt }); break;
      // Hidden Hall (hallFlag.ts): a request for it lands on the player Leaderboard.
      case 'hall': set({ ...PAGES_CLOSED, ...off, ...(HALL_VISIBLE ? { showLeaderboard: true } : { showRankings: true }), navHopAt }); break;
      case 'recent': set({ ...PAGES_CLOSED, ...off, showRecentGames: true, navHopAt }); break;
      case 'live': set({ ...PAGES_CLOSED, ...off, showLiveGames: true, navHopAt }); break;
      case 'collection': set({ ...PAGES_CLOSED, ...off, showCollection: true, navHopAt }); break;
      case 'settings': set({ ...PAGES_CLOSED, ...off, settingsOpen: true, navHopAt }); break;
      case 'patchnotes': set({ ...PAGES_CLOSED, ...off, showPatchNotes: true, navHopAt }); break;
      // The Friends page is gone (owner 2026-10-29, R-FRIENDS-DOCK-02): a request for it opens the dock in place.
      case 'friends': openDockOn('friends'); break;
    }
  },
  navHopAt: -1e9,
  settingsOpen: false,
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  gameMenuOpen: false,
  openGameMenu: () => set({ gameMenuOpen: true }),
  closeGameMenu: () => set({ ...PAGES_CLOSED, gameMenuOpen: false }),
  openLeaderboard: () => set(HALL_VISIBLE ? { showLeaderboard: true } : { showRankings: true }),
  closeLeaderboard: () => set({ showLeaderboard: false }),
  showRankings: false,
  openRankings: () => set({ showRankings: true }),
  closeRankings: () => set({ showRankings: false }),
  showRecentGames: false,
  showLiveGames: false,
  openLiveGames: () => set({ showLiveGames: true }),
  closeLiveGames: () => set({ showLiveGames: false }),
  openRecentGames: () => set({ showRecentGames: true }),
  closeRecentGames: () => set({ showRecentGames: false }),
  showPerf: false,
  openPerf: () => set({ showPerf: true }),
  closePerf: () => set({ showPerf: false }),
  showCareer: false,
  careerOf: null,
  openCareer: (of) => set({ showCareer: true, careerOf: of ?? null }),
  // Clear WHOSE career on close, so reopening your own from the title never inherits the last player viewed.
  closeCareer: () => set({ showCareer: false, careerOf: null }),
  showCollection: false,
  // Opened from the title plaque or the Career card: the plain open (no hop stamp), so the page fades in whole.
  // Like `openCareer` it leaves the page beneath open (the Collection mounts after Career, so it paints on top):
  // Back from a Collection opened on your Career returns to that Career.
  openCollection: () => set({ showCollection: true }),
  closeCollection: () => set({ showCollection: false }),
  careerCache: null,
  setCareerCache: (key, runs) => set({ careerCache: { key, runs } }),
  showBook: false,
  bookOpensTo: 'cards',
  bookTribe: null,
  bookFull: false,
  expandBook: () => set({ bookFull: true }),
  openBookTribe: (tribe, setId) => set({ showBook: true, bookOpensTo: 'cards', bookTribe: { tribe, setId }, bookFull: false }),
  toggleBook: () => set((s) => ({ showBook: !s.showBook, bookOpensTo: 'cards', bookTribe: null, bookFull: false })),
  closeBook: () => set({ showBook: false, bookOpensTo: 'cards', bookTribe: null, bookFull: false }),
  openRules: () => set({ showBook: true, bookOpensTo: 'rules' }),
  showBalance: false,
  openBalance: () => set({ showBalance: true }),
  closeBalance: () => set({ showBalance: false }),
  showPatchNotes: false,
  openPatchNotes: () => set({ showPatchNotes: true }),
  closePatchNotes: () => set({ showPatchNotes: false }),
  // ── BUG REPORTER (PR 1) ────────────────────────────────────────────────────────────────────────────────
  bugReportOpen: false,
  bugReportDraft: null,
  bugReportToast: null,
  bugReportFocusSeq: 0,
  openBugReport: () => {
    const s = get();
    // Repeated Ctrl+B while open FOCUSES the textarea, never closes/recaptures (§1.2).
    if (s.bugReportOpen) { set({ bugReportFocusSeq: s.bugReportFocusSeq + 1 }); return; }
    const availability = bugReportAvailability(s);
    if (availability === 'silent') return;
    if (availability === 'toast') {
      // §4.3: mid End-of-Turn choreography — never freeze a transaction that owns a deferred commit.
      set({ bugReportToast: BUG_REPORT_TX_TOAST });
      setTimeout(() => { if (get().bugReportToast === BUG_REPORT_TX_TOAST) set({ bugReportToast: null }); }, 2600);
      return;
    }
    // Capture SYNCHRONOUSLY, before the modal opens (§3.1) — the capsule is deep-frozen and never updates
    // while the player types. Capture dispatches nothing and touches neither the clock nor the replay log.
    // On the MAIN MENU (owner ask 2026-08-27) there is no run: capture the reduced no-run 'menu' capsule.
    const capsule = availability === 'menu' ? captureMenuCapsule(s) : captureIncidentCapsule(s);
    set({ bugReportOpen: true, bugReportDraft: { issueType: 'other', description: '', capsule } });
  },
  updateBugReportDraft: (partial) => {
    const draft = get().bugReportDraft;
    if (!draft) return;
    set({ bugReportDraft: { ...draft, ...partial } }); // the capsule rides along untouched (immutable)
  },
  // Cancel discards the description AND the captured capsule (§1.3); the recruit clock resumes from its
  // exact displayed value purely by `overlayOpen` flipping back — nothing here writes the clock.
  cancelBugReport: () => set({ bugReportOpen: false, bugReportDraft: null }),
  submitBugReport: async () => {
    const s = get();
    const draft = s.bugReportDraft;
    if (!draft) return;
    if (!validateBugReportDraft(draft).ok) return; // the modal disables Submit; belt-and-braces
    const envelope = buildBugReportEnvelope(
      draft.capsule,
      draft.description.trim(),
      draft.issueType,
      buildClientContext({ account: s.account, playerName: s.playerName, setId: draft.capsule.setId }),
    );
    // PR 2 (§6.2): persist to the durable IndexedDB queue FIRST — the modal only closes once the report is
    // safe locally — then resume play and upload asynchronously. The DEV JSON export stays: a tester's report
    // is a deserializable artifact even with the backend down.
    if (import.meta.env.DEV) exportBugReportJson(envelope);
    const durability = await enqueueBugReport(envelope);
    set({ bugReportOpen: false, bugReportDraft: null });
    void attemptBugReportUpload(envelope.reportId).then((outcome) => {
      // §1.3 confirmations + the §13 IndexedDB-unavailable warning (memory-only copy AND the immediate
      // upload failed → this report dies with the tab; say so, non-blocking).
      const msg = outcome.kind === 'success'
        ? 'Report sent. Thank you.'
        : durability === 'memory'
          ? 'Report could not be saved on this device. It will send only if you stay connected this session.'
          : 'Report saved. It will send when you reconnect.';
      set({ bugReportToast: msg });
      setTimeout(() => { if (get().bugReportToast === msg) set({ bugReportToast: null }); }, 3200);
    });
  },
  // ── BUG REPORTER (PR 4): the Scene Builder bug-scenario bridge ──────────────────────────────────────────
  bugScenario: null,
  loadBugScenario: (raw) => {
    const parsed = parseBugScenario(raw);
    if (!parsed.ok) return parsed;
    const sc = parsed.scenario;
    // parseBugScenario refuses menu reports (phase 'menu' — no run evidence) and requires a non-empty
    // serializedRun for everything else, so a null here is unreachable; the guard keeps it honest.
    if (sc.capsule.serializedRun === null) return { ok: false, errors: ['Menu report — no run evidence to load.'] };
    let run: RunState;
    try {
      run = deserialize(sc.capsule.serializedRun); // the game's supported serialization — heals older schemas
    } catch (e) {
      return { ok: false, errors: [`serializedRun failed to deserialize: ${e instanceof Error ? e.message : String(e)}`] };
    }
    const missing = missingCardIds(run);
    const loaded: LoadedBugScenario = {
      reportId: sc.reportId,
      description: sc.description,
      issueType: sc.issueType,
      capsule: sc.capsule,
      ...(sc.client ? { client: sc.client } : {}),
      readOnly: missing.length > 0,
      missingCardIds: missing,
    };
    if (missing.length > 0) {
      // §13 (content-revision mismatch): the capture references card ids this build no longer has. Entering
      // the run would white-screen on the first `CARD_INDEX[id]` deref deep in a render (the exact failure
      // the save loader refuses for) — so load READ-ONLY: the panel shows the description, context and event
      // chain off the CAPSULE, the banner names the missing ids, and the store's run is left untouched.
      set({ bugScenario: loaded });
      return { ok: true, errors: [] };
    }
    dropBoardFx();
    // Enter Scene Builder mode with the CAPTURED run — `sandbox: true` is the load-bearing flag: it is what
    // `writeSave` / `flushSave` / the dispatch autosave (saves), `runRecordsDraft` (replay drafts),
    // `bugReportAvailability` (no reports about reports), and the two dispatch upload gates (fight results +
    // the run-end board/rating/telemetry block) all key on. The run keeps its ORIGINAL mode so the incident
    // reproduces under the mechanics it happened in; the sandbox flag, not the mode, is the write barrier.
    const sandboxRun: RunState = { ...run, sandbox: true };
    if (sandboxRun.lobby) warmLobbyDrivers(sandboxRun); // a deserialized lobby has an empty driver cache
    set({
      run: sandboxRun,
      // The store-side per-run resets, exactly as `startSceneBuilder`: no held transaction, fresh capture
      // accumulators. `savedRun` is deliberately NOT cleared — the player's real Continue stays offered.
      presentationTx: null, heroArmed: false, endTurnAnimating: false, sellTick: 0, inspect: null,
      heroChoices: null, showTitle: false, avatarPickerOpen: false,
      replayActions: [], capturedBoards: [], replayFrames: beginReplayCapture(sandboxRun), replayPartial: false,
      telemetryLog: emptyTelemetryLog(), deriveState: beginDerive(sandboxRun),
      sandboxReplay: false,
      bugScenario: loaded,
    });
    return { ok: true, errors: [] };
  },
  clearBugScenario: () => set({ bugScenario: null }),
  // ── QA SCENARIO bridge (PR 2): import a QaScenarioV1 into the Scene Builder sandbox ─────────────────────
  loadQaScenario: (raw) => {
    const { scenario, errors } = parseQaScenario(raw);
    if (!scenario) return { ok: false, errors };
    let run: RunState;
    try {
      run = deserialize(scenario.state); // the game's ONE supported hydration — heals older run schemas
    } catch (e) {
      return { ok: false, errors: [`state failed to deserialize: ${e instanceof Error ? e.message : String(e)}`] };
    }
    // `parseQaScenario` already vetted board/hand/shop card ids structurally; this second check runs on the
    // HYDRATED state (tokens materialized, healed fields) — same belt-and-braces as the save loader, because
    // entering a run with a dead id white-screens on the first `CARD_INDEX` deref deep in a render.
    const missing = missingCardIds(run);
    if (missing.length > 0) {
      return { ok: false, errors: [`hydrated state references unknown card id${missing.length > 1 ? 's' : ''} ${missing.join(', ')} — the content was removed or renamed; regenerate the scenario`] };
    }
    // A combat scenario's authored opponent is authoritative: re-pin it for the state's wave so the fight the
    // player watches is the one the headless runner resolves (the runner does exactly this pin).
    if (scenario.combat?.opponent) {
      run.servedBoards = { ...(run.servedBoards ?? {}), [run.wave]: scenario.combat.opponent };
    }
    dropBoardFx();
    // Enter Scene Builder mode — `sandbox: true` is the load-bearing write barrier (see the interface note
    // and `loadBugScenario` above, whose entry sequence this mirrors field for field).
    const sandboxRun: RunState = { ...run, sandbox: true };
    if (sandboxRun.lobby) warmLobbyDrivers(sandboxRun); // a deserialized lobby has an empty driver cache
    set({
      run: sandboxRun,
      // Per-run store resets, exactly as `startSceneBuilder`/`loadBugScenario`: no held transaction, fresh
      // capture accumulators. `savedRun` is deliberately NOT cleared — the player's real Continue stays.
      presentationTx: null, heroArmed: false, endTurnAnimating: false, sellTick: 0, inspect: null,
      heroChoices: null, showTitle: false, avatarPickerOpen: false,
      replayActions: [], capturedBoards: [], replayFrames: beginReplayCapture(sandboxRun), replayPartial: false,
      telemetryLog: emptyTelemetryLog(), deriveState: beginDerive(sandboxRun),
      sandboxReplay: false,
    });
    return { ok: true, errors: [] };
  },
  liveReplay: false,
  startLiveReplay: (run) => {
    dropBoardFx();
    // The same entry as `loadQaScenario`: `sandbox: true` is the write barrier (no save, no Continue, no replay
    // draft, no uploads), and the per-run resets match field for field.
    const sandboxRun: RunState = { ...run, sandbox: true };
    if (sandboxRun.lobby) warmLobbyDrivers(sandboxRun);
    set({
      run: sandboxRun,
      presentationTx: null, heroArmed: false, endTurnAnimating: false, sellTick: 0, inspect: null,
      heroChoices: null, showTitle: false, avatarPickerOpen: false,
      replayActions: [], capturedBoards: [], replayFrames: beginReplayCapture(sandboxRun), replayPartial: false,
      telemetryLog: emptyTelemetryLog(), deriveState: beginDerive(sandboxRun),
      sandboxReplay: false,
      liveReplay: true,
    });
  },
  });
});

// BOARD STRENGTH FALLBACK (R-PERF-SIM-WORKER-01): boards are scored in the sim worker. Where there is none they are
// scored on this thread in idle time, and never in a forced slice while a fight is playing.
setStrengthHold(() => useGame.getState().run?.phase === 'combat');

// The autosave writes at turn boundaries (see `dispatch`), so leaving mid-turn needs an explicit flush or the
// shop turn in progress would roll back on Continue. Two events, deliberately both:
//   `pagehide`        — tab close, navigation, and bfcache entry. The reliable "the page is going away" signal.
//   `visibilitychange` (→ hidden) — tab switch, window minimise, and mobile backgrounding, where a browser may
//                       kill the page later without ever firing pagehide. This is the one iOS actually honours.
// Both can fire for a single departure; a duplicate write is harmless (same bytes) and only happens on the way
// out, never during play. Neither survives a hard crash or power loss — that remains a turn-boundary rollback.
// `beforeunload` is deliberately NOT used: it blocks bfcache and is unreliable on mobile.
if (typeof window !== 'undefined') {
  const flush = (): void => useGame.getState().flushSave();
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}

/** The server's `profiles` row is AUTHORITATIVE over the local rating (owner control 2026-07-31): at launch —
 *  and whenever the player (re)names themselves — a named player's server rating, if present, replaces the
 *  local one. Editing a row in Supabase therefore overrides any client on its next launch; a missing row (a
 *  fresh season, a new player, offline) leaves the local profile alone. Best-effort and deferred — never
 *  blocks startup. */
export function syncProfileFromServer(_name: string): void {
  // The NAME no longer selects the row — `fetchRankedProfile` reads this user's own profile. The parameter is
  // kept so callers (and the rename path) read unchanged, and because C2's handle model will want it back.
  // MEDAL RANK (2026-09-20): the read is the whole `RankedProfile` (division / points / highest / revision),
  // not a bare number; `profile.rating` re-derives as the scalar so the numeric surfaces keep working.
  // The chosen profile picture reaches the server once (a pick from before the column existed was local only).
  void backfillProfileAvatar(useGame.getState().playerAvatar);
  void fetchRankedProfile().then((server) => {
    // The reconciliation is PURE MATH in @game/sim (`resolveServerRank`), which owns the three-way ruling:
    // couldn't-ask keeps the local mirror silently, an answered "no row" resets to a fresh profile (so a
    // wiped/deleted `profiles` row actually reaches the client), a profile is adopted — unless it is OLDER
    // (by revision) than what a settlement already delivered, so a boot read racing a queued flush can't
    // roll the mirror back. `null` = no change.
    const next = resolveServerRank(useGame.getState().profile, server);
    if (!next) return;
    saveProfile(next);
    useGame.setState({ profile: next });
  });
}

/** MEDAL RANK — the slice a NEW run starts with. A run that begins (ranked, practice, tutorial, sandbox)
 *  clears the previous run's result so the post-game screen can never show a stale `rankResult` against the
 *  wrong run; a still-pending settlement of the PREVIOUS run keeps flushing through the queue regardless and
 *  its profile is still adopted (`applyRankOutcome` only skips the slice for a non-current run). The Gauntlet's
 *  `gauntletResult` rides here for the same reason: it is the last run's verdict and must never outlive it. */
const RANK_SLICE_RESET = { rankResult: null, rankSubmission: 'unrated' as const, rankSubmissionError: null, rankRunId: null, gauntletResult: null, gauntletReward: null, gauntletSaving: null, gauntletSaveDeferred: null };

/** THE OBSERVERS a NEW run starts with: the flat telemetry log and the live balance derivation, both primed
 *  against THIS run's opening state. Every door a run starts through (the hero picker, `newRun`, a tutorial,
 *  `clearRun`, the sandbox rigs) must spread this in — until 2026-09-22 only `clearRun` and the sandbox paths
 *  did, so one browser session stacked its runs into one `derived` payload (53 of 114 live rows carried an
 *  earlier run's `gold` / `offers` / `boards` in front of their own, the wave dropping back to 1 where the
 *  next run began). A RESUMED run keeps its saved observers (`continueRun` never comes through here). */
function freshObservers(run: RunState): Pick<GameStore, 'telemetryLog' | 'deriveState' | 'announced' | 'combatOdds'> {
  return { telemetryLog: emptyTelemetryLog(), deriveState: beginDerive(run), announced: emptyAnnounced(run.seed), combatOdds: null };
}

/** Mint a rated run's identity. `crypto.randomUUID` is universal in the browsers + Electron the game ships
 *  in; the fallback (older embedded runtimes) is a time + random string — uniqueness per account is all the
 *  ledger needs. UI-side randomness, never the seeded sim. */
function mintRunId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch { /* fall through */ }
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * MEDAL RANK — begin settling the run that just finished: persist the request (bound to this account), mark
 * the slice `pending`, and flush the queue. A run with nothing to bind to — no backend configured, or no
 * account at finish (the C2 rule: a run finished with no live session is unrated) — is reported `unrated`
 * with the reason, and nothing is queued.
 */
function beginRankSubmission(runId: string, placement: number, seed: number, seatKeys: readonly string[] = []): void {
  const item = enqueuePendingRank(rankRequestFor(runId, placement, seed, seatKeys, 'finish'));
  if (!item) {
    useGame.setState({ rankRunId: runId, rankResult: null, rankSubmission: 'unrated', rankSubmissionError: remoteEnabled() ? 'no_account' : 'no_backend', lastRating: null });
    return;
  }
  useGame.setState({ rankRunId: runId, rankResult: null, rankSubmission: 'pending', rankSubmissionError: null, lastRating: null });
  void flushPendingRanks(applyRankOutcome);
}

/**
 * QUITTING COSTS RATING (owner 2026-09-29, R-RANK-05): "quitting an official game should lose you MMR
 * relative to the lowest available place when you quit". Called by the doors that THROW AWAY the one saved run
 * (Clear on the title, and every door that starts a new run over it: `pickHero`, `newRun`, `startTutorial`).
 * An unfinished RATED lobby (see `rankedAbandonOf`) is settled as a finish in the lowest placement still open,
 * through the same durable queue + `submit-rating` path as a normal finish, so every rank rule (awards, gates,
 * demotion games, the server's all-generated refusal) applies unchanged. It is not the current run's result:
 * `applyRankOutcome` adopts the settled profile and leaves the post-game slice alone. Save & Quit and Continue
 * never come through here, so a resumed game settles normally at its real end. Nothing else is uploaded (no
 * career row, no fight ledger, no XP): only the Rating moves.
 *
 * Off from 2026-10-02 to 2026-10-11 behind `ABANDON_PENALTY_ENABLED` (rank/ratedRun.ts); back on with the Play
 * card's confirmation (R-RANK-06), which is the warning that was missing. While that constant is false,
 * `rankedAbandonOf` answers null and every door above simply drops the run.
 */
function settleAbandonedRun(abandoned: RunState | null | undefined): void {
  const quit = rankedAbandonOf(abandoned);
  if (!quit || !abandoned?.lobby) return;
  const st = useGame.getState();
  const author = st.playerName || tempHandle(st.account.userId);
  let seatKeys: string[] = [];
  try {
    seatKeys = opponentFightKeys(abandoned.lobby, { reporterKey: `${author}|${abandoned.heroId}|${abandoned.seed}`, patch: `${__APP_VERSION__}+${__BUILD_SHA__}` });
  } catch (e) {
    if (import.meta.env.DEV) console.warn('[abandon] the seat keys could not be assembled', e);
  }
  if (enqueuePendingRank(rankRequestFor(quit.runId, quit.placement, abandoned.seed, seatKeys, 'abandon'))) void flushPendingRanks(applyRankOutcome);
}

/** Seat selection for a RATED table (R-LOBBY-09): the band of the player's medal, minus the runs this session fetched
 *  only for another rank (a Practice game set to another rank, R-PRACTICE-RANK-01; or the rank before it changed). */
/** OPPONENTS FIRST (R-RANKED-OPPONENTS-FIRST-01): the table the open ranked entry was dealt around, for this seed. */
function rankedTableFor(s: Pick<GameStore, 'rankedEntry' | 'pendingMode'>, seed: number): RunLobby | null {
  return s.pendingMode === 'lobby' && s.rankedEntry?.seed === seed ? s.rankedEntry.table ?? null : null;
}

/** How long the last ranked table took to pick (ms), for the perf readout / tests. */
let lastRankedTableMs = 0;
export const lastRankedTableBuildMs = (): number => lastRankedTableMs;

/** OPPONENTS FIRST (R-RANKED-OPPONENTS-FIRST-01): one dealt table + offer, not yet committed to an entry. */
interface RankedDeal { seed: number; table: RunLobby; offer: string[]; toppedUp: boolean; poolSize: number; bandKey: string; at: number }
let preparedDeal: RankedDeal | null = null;
const PREPARED_DEAL_TTL_MS = 120_000;
const dealBandKey = (profile: Parameters<typeof lobbyBandFor>[0]): string => JSON.stringify(lobbyBandFor(profile) ?? null);

/** Pick a ranked table and deal the offer around it (no entry yet). */
function dealRankedTable(profile: Parameters<typeof lobbyBandFor>[0]): RankedDeal {
  const seed = randomSeed();
  const t0 = performance.now();
  const table = perfMonitor.measure('ranked:table', () => createLobbyTable(seed, {}, liveSetFor(seed), ratedSeatOptions(profile)));
  resetLobbyDrivers(table.seats);
  const { offer, toppedUp } = rankedHeroOffer(tribesForSeed(seed), lobbyTableHeroes(table), Math.random);
  lastRankedTableMs = performance.now() - t0;
  return { seed, table, offer, toppedUp, poolSize: OPPONENT_POOL.length, bandKey: dealBandKey(profile), at: Date.now() };
}

/** The prepared deal, once, if it still matches the pool and the player's band (else dropped). */
function takePreparedDeal(): RankedDeal | null {
  const d = preparedDeal;
  preparedDeal = null;
  if (!d) return null;
  const fresh = Date.now() - d.at < PREPARED_DEAL_TTL_MS && d.poolSize === OPPONENT_POOL.length && d.bandKey === dealBandKey(useGame.getState().profile);
  return fresh ? d : null;
}

/**
 * OPPONENTS FIRST: deal the ranked table in IDLE time while the ranked confirmation is on screen (the Title calls this
 * when it opens), so "Yes" only commits it. A table build is ~30 ms with a full pool (measured, 2026-10-31) and the gate
 * that follows "Yes" is animating, so the build is kept off it. Nothing is committed: "No" just leaves it unused. A no-op
 * while an entry is live or the pool is still loading (Play then deals once the pool lands).
 */
export function prepareRankedDeal(): void {
  const run = (): void => {
    const st = useGame.getState();
    if (st.rankedEntry) return;
    const loader = opponentPoolLoader();
    if (loader && loader.state().status !== 'ready') return;
    if (preparedDeal && Date.now() - preparedDeal.at < PREPARED_DEAL_TTL_MS && preparedDeal.poolSize === OPPONENT_POOL.length) return;
    try { preparedDeal = dealRankedTable(st.profile); } catch { preparedDeal = null; }
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 400 });
  else setTimeout(run, 0);
}

function ratedSeatOptions(profile: Parameters<typeof lobbyBandFor>[0]): LobbySeatOptions {
  const band = lobbyBandFor(profile);
  return { strengthBand: band, ...seatExclusionsFor(band, opponentPoolLoader()) };
}

/**
 * THE RANKED ENTRY ABANDONED (owner 2026-10-11, R-RANK-06): "even at the hero select screen, if they go back, they
 * should place as if they came in eighth place and lose the associated mmr". No run exists yet, so the entry's own
 * id settles as an 8th through the same durable queue + `submit-rating` path as `settleAbandonedRun` (no seat keys:
 * no table was seated, and an 8th earns no strength bonus). Only the Rating moves.
 *
 * OFFLINE = UNRATED still holds: with the opponent pool unreachable the game could only have been an all-generated,
 * unrated lobby, so backing out of it costs nothing either.
 */
function settleAbandonedEntry(entry: RankedEntry): void {
  if (!ABANDON_PENALTY_ENABLED) return;
  if (opponentPoolLoader()?.state().status === 'failed') return;
  if (enqueuePendingRank(rankRequestFor(entry.runId, RANKED_ENTRY_PLACEMENT, entry.seed, [], 'abandon'))) void flushPendingRanks(applyRankOutcome);
}

/**
 * GAUNTLET ACCOUNT PROGRESS (2026-09-29): one queued clear's server answer. `settleGauntletClear` queues a first
 * clear's crate in New Rewards and re-reads the crate list; its crate reaches the win screen through
 * `gauntletReward`. Any definite answer ends the "saving" state for that stage.
 */
function onGauntletSettled(item: PendingGauntletClear, outcome: GauntletSubmitOutcome): Promise<void> {
  if (useGame.getState().gauntletSaving === item.stage) {
    if (outcome.status === 'retryable') useGame.setState({ gauntletSaveDeferred: item.stage });
    else useGame.setState({ gauntletSaving: null, gauntletSaveDeferred: null });
  }
  return settleGauntletClear(item, outcome, (reward) => useGame.setState({ gauntletReward: reward }));
}

/** Send the account's queued Gauntlet clears now (run end, boot, sign-in). Never throws. */
function flushGauntlet(): Promise<void> {
  return flushGauntletAccount(onGauntletSettled).catch(() => { /* never throws */ });
}

/**
 * MEDAL RANK — one submission's answer lands in the store. The server's profile is adopted through
 * `adoptServerRank` (revision-compared: a late, older answer never rolls a newer profile back — but it is
 * still THAT run's result, so a queued older run that is the current `rankRunId` still shows its own
 * animation data). The legacy `lastRating` / replay `ratingDelta` are projected from the result so the
 * surfaces that still read numbers show the applied delta.
 */
function applyRankOutcome(item: Pick<PendingRank, 'runId'>, outcome: RankSubmitOutcome): void {
  // ACCOUNT PROGRESSION: a ranked run's XP waits in its own queue for exactly this answer (confirmed: the source
  // row now exists; rejected: the server will refuse it too). Deferred a tick so the rank queue has dropped it.
  if (outcome.status !== 'retryable') setTimeout(() => { void flushProgression(); }, 0);
  const st = useGame.getState();
  const isCurrent = st.rankRunId === item.runId;
  if (outcome.status === 'confirmed') {
    const adopted = adoptServerRank(st.profile, outcome.profile);
    if (adopted) saveProfile(adopted);
    const profile = adopted ?? st.profile;
    useGame.setState((cur) => ({
      ...(adopted ? { profile: adopted } : {}),
      ...(isCurrent
        ? {
            rankResult: outcome.result, rankSubmission: 'confirmed' as const, rankSubmissionError: null,
            lastRating: legacyRatingChangeOf(outcome.result, profile),
            lastReplay: cur.lastReplay
              ? { ...cur.lastReplay, result: { ...cur.lastReplay.result, ratingDelta: outcome.result.appliedDelta, rank: outcome.result } }
              : cur.lastReplay,
          }
        : {}),
    }));
    return;
  }
  // OFFLINE = UNRATED: the server refused to settle an all-generated lobby. That is not a failure to show.
  if (outcome.status === 'rejected' && outcome.reason === 'unrated_all_generated') {
    if (isCurrent) useGame.setState({ rankSubmission: 'unrated', rankSubmissionError: 'all_generated' });
    return;
  }
  if (isCurrent) useGame.setState({ rankSubmission: outcome.status, rankSubmissionError: outcome.reason });
}
// ── CROSS-DEVICE SAVES: the store side (owner ask 2026-09-30, R-PERSIST-CLOUD-01..03; see cloudSave.ts) ─────
/** Is the player at the title with no run open (the only moment a save may be swapped under them)? */
function atTitle(): boolean {
  const st = useGame.getState();
  return st.showTitle && st.heroChoices === null && !st.practiceSetupOpen && !st.replaying;
}

/**
 * Adopt a cloud copy into the local slot, exactly as a boot with that save would have loaded it: the save string
 * is written to `ascent.save` VERBATIM (so the resumed run is byte-for-byte the one the other device saved,
 * pinned opponents and lobby included), its seat recordings are registered, and the store is re-seated from it.
 * Continue then resumes it through the normal path. Returns false when the copy is unusable here (a card this
 * build doesn't have, a finished run), leaving the local slot alone.
 */
export function adoptCloudRun(row: CloudRow): boolean {
  const save = parseSave(row.payload.save);
  if (!save) return false;
  const st = useGame.getState();
  const previous = st.savedRun;
  // A DIFFERENT run is being replaced: the local one is given up, which is an abandonment (R-RANK-05). The rank
  // server settles a run id once, so a run that already finished or was settled elsewhere is not counted twice.
  if (previous && runKeyOf(previous) !== row.runKey) settleAbandonedRun(previous);
  try {
    localStorage.setItem(SAVE_KEY, row.payload.save);
    if (row.payload.seatRuns?.length || row.payload.seatHybrids?.length) localStorage.setItem(SEAT_RUNS_KEY, JSON.stringify({ runKey: row.runKey, runs: row.payload.seatRuns ?? [], hybrids: row.payload.seatHybrids ?? [] }));
    else localStorage.removeItem(SEAT_RUNS_KEY);
  } catch { /* storage full: the store still resumes it this session */ }
  cloudSave.adopted(row);
  const adoptedSeats = parseLobbySeatRecordings({ runs: row.payload.seatRuns ?? [], hybrids: row.payload.seatHybrids ?? [] });
  seatRunsMemo = adoptedSeats && (adoptedSeats.runs.length || adoptedSeats.hybrids.length)
    ? { runKey: row.runKey, rec: adoptedSeats, size: seatRecSize(adoptedSeats) } : null;
  // The snapshot seats resolve against the pool: register the recordings, and evict any driver this session
  // already built for those seats (it would be a fallback bot, or an older copy advanced to another round).
  if (adoptedSeats) restoreLobbySeatRecordings(adoptedSeats);
  if (save.run.lobby) resetLobbyDrivers(save.run.lobby.seats);
  dropBoardFx();
  const run = save.run;
  activePlay.restore(save.activeMs); // R-MATCH-LENGTH-01: continue the adopted run's length (never the time between)
  useGame.setState({
    run, savedRun: run, savedTurnRemaining: save.turnRemaining ?? null,
    replayActions: save.actions, capturedBoards: save.boards,
    telemetryLog: save.telemetry ?? emptyTelemetryLog(), deriveState: save.derive ?? beginDerive(run),
    announced: announcedFor(save.announced, run.seed), combatOdds: null,
    replayFrames: seedReplayFrames(run), replayPartial: true,
  });
  // Replay frames live in THIS device's IndexedDB. A copy another device wrote may have rounds this device never
  // saw, so its local draft (if any) would splice in with a hole: drop it and record from here (partial).
  // A copy this device wrote itself restores its frames as a boot would.
  if (row.deviceId !== deviceId()) {
    void replayDrafts.remove(draftRunId(run)).catch(() => undefined).then(() => hydrateReplayDraft(run));
  } else void hydrateReplayDraft(run);
  return true;
}

/**
 * GOD MODE (owner 2026-10-08): re-seat the store from the local save slot exactly as a boot would — the real saved
 * run (with its actions, boards, observers and replay draft), or a fresh throwaway when there is no save. A God
 * Mode game never writes the slot, so this is the player's real run, untouched. Used when leaving God Mode, so
 * the title's Continue (which resumes `run`) can never resume the God Mode game. Never writes storage.
 */
function restoreSaveSlot(): void {
  // Leaving mid-End-of-Turn: the God Mode fight is still prepared, and the unmounting Recruit's safety net would commit
  // it after its pad — on top of the real run if Continue is pressed inside that window. Drop it with the God Mode run.
  useGame.getState().cancelPresentationAction('leave God Mode');
  useGame.setState({ endTurnAnimating: false });
  dropBoardFx();
  const save = loadSave();
  if (!save) {
    const fresh = createRun(randomSeed());
    useGame.setState({ savedRun: null, savedTurnRemaining: null, run: fresh, replayActions: [], capturedBoards: [], replayFrames: [], replayPartial: false, ...freshObservers(fresh) });
    return;
  }
  // The God Mode table's drivers are not this run's; evict any cached for its seats so they rebuild from the save.
  if (save.run.lobby) resetLobbyDrivers(save.run.lobby.seats);
  const run = save.run;
  activePlay.restore(save.activeMs); // R-MATCH-LENGTH-01: back to the real run's length (the God Mode game reset it)
  useGame.setState({
    run, savedRun: run, savedTurnRemaining: save.turnRemaining ?? null,
    replayActions: save.actions, capturedBoards: save.boards,
    telemetryLog: save.telemetry ?? emptyTelemetryLog(), deriveState: save.derive ?? beginDerive(run),
    announced: announcedFor(save.announced, run.seed), combatOdds: null,
    replayFrames: seedReplayFrames(run), replayPartial: true,
  });
  void hydrateReplayDraft(run);
}

/** Drop a local save whose run ENDED on another device (its synced cloud row is gone). Not an abandonment:
 *  it already has its result. */
function dropEndedLocalRun(): void {
  clearSave();
  discardReplayDraft();
  dropBoardFx();
  const fresh = createRun(randomSeed());
  useGame.setState({ savedRun: null, run: fresh, replayActions: [], capturedBoards: [], replayFrames: [], replayPartial: false, ...freshObservers(fresh) });
}

/** The title reconcile: compare the local save with the account's cloud copy and act. Signed-in players only;
 *  a guest or an offline player keeps exactly today's local Continue. */
export async function syncCloudAtTitle(): Promise<void> {
  if (!cloudSave.active() || !atTitle()) return;
  const local = useGame.getState().savedRun;
  const { decision, row } = await cloudSave.checkAtTitle(local ? runKeyOf(local) : null);
  // Re-check: the player may have pressed Continue or Play while the read was in flight.
  if (!atTitle() || useGame.getState().savedRun !== local) return;
  if (decision === 'adopt' && row) adoptCloudRun(row);
  else if (decision === 'discard-local') dropEndedLocalRun();
  else if (decision === 'push') void cloudSave.requestUpload();
}

/** The server refused this device's write: the run moved (or ended) elsewhere. At the title that is just a
 *  reconcile; mid-run it locks saving and asks the player (CloudMovedModal). */
function onCloudMoved(current: CloudRowMeta | null): void {
  if (atTitle()) { void syncCloudAtTitle(); return; }
  if (useGame.getState().showTitle) return; // a menu over the title: the next title visit reconciles
  // TELEMETRY (R-SESSION-SAVE-MOVED-01): the screen opening is reported (`client_crash_reports`, kind `cloud_moved`) with
  // what this device knew, so a false "Your game moved" is visible without a player report. Ids never leave the device:
  // only whether the row was this device's and this run's.
  try {
    const run = useGame.getState().run;
    const lease = loadLease();
    const key = runKeyOf(run);
    reportEvent('cloud_moved', current ? 'moved' : 'ended', {
      ended: current === null,
      cloudRevision: current?.revision ?? -1,
      leaseRevision: lease?.runKey === key ? lease.revision : -1,
      sameDevice: !!current && current.deviceId === deviceId(),
      sameRun: !!current && current.runKey === key,
      sessionGame: sessionGameForRunKey(key) !== null,
      round: run.wave,
      phase: run.phase,
    });
  } catch { /* best-effort */ }
  cloudMovedLock = true;
  autosave.cancel();
  useGame.setState({ cloudMoved: { ended: current === null } });
}

if (typeof window !== 'undefined') {
  // Coming back to this tab (maybe after playing on another device): check before the player acts on a stale copy.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !cloudSave.active()) return;
    if (atTitle()) { void syncCloudAtTitle(); return; }
    if (useGame.getState().showTitle || cloudMovedLock) return;
    void cloudSave.movedElsewhere().then((m) => { if (m !== false && !atTitle()) onCloudMoved(m); });
  });
  window.addEventListener('online', () => { void cloudSave.requestUpload(); });
}

if (typeof window !== 'undefined') syncProfileFromServer(loadPlayerName());

// ACCOUNTS C1/C2 — identity boot, wired here (after `useGame` + `syncProfileFromServer` exist).
//   C1: establish the session (anonymous, no login screen) so every upload path has a `user_id`.
//   C2: mirror the identity into `account`, and subscribe to backend-driven changes — the magic-link upgrade
//       landing after the redirect, a token refresh, or a sign-out in another tab. The "check your inbox →
//       click the link" flow completes HERE: the click reloads the app, Supabase parses the session out of the
//       URL, `onChange` fires with the now-permanent user, and we pull that account's authoritative profile.
// SUPABASE CLEANUP P1.1 (2026-10-28): the startup work runs once per ACCOUNT, not once per auth event. Supabase
// re-fires `onChange` on every token refresh and tab refocus; each fire used to re-run the whole fan-out below
// (~87k progression probes in 16 days). `accountStartupGate` lets it through only when the user id, the anonymous
// flag or the email actually changes (or the session ends). DEV: `window.__ascentAuthStartup` counts both.
const accountStartupGate = createAccountStartupGate();
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __ascentAuthStartup?: unknown }).__ascentAuthStartup = accountStartupGate.counters;
function mirrorAccountTag(name: string): void {
  if (name) void claimHandle(name).then((h) => { if (h) useGame.setState((st) => ({ account: { ...st.account, discriminator: h.discriminator } })); });
}
/** Everything a newly signed-in account needs, run once per account change (never on a token refresh). */
function runAccountStartup(id: Identity | null): void {
  useGame.setState((st) => ({
    account: id
      ? { ...st.account, userId: id.userId, email: id.email, anonymous: id.anonymous }
      : { userId: null, email: null, anonymous: true, discriminator: null },
  }));
  void loadGuides(); // GUIDES: the Team Ascent guides under this identity (cleared when there is none)
  if (!id) return;
  void flushUploadQueue(); // a session now exists — replay anything queued while offline
  void flushPendingRanks(applyRankOutcome); // …and any rated result stranded pending under THIS account
  void probeProgression(); // ACCOUNT PROGRESSION: is the feature on? then the mirror + any XP stranded pending
  void refreshGauntletAccount().then(flushGauntlet); // GAUNTLET: the account's cleared stages + clears queued offline
  void flushBugReportQueue(); // …and any bug reports stranded offline / pre-handshake (§6.2 auth trigger)
  if (!id.anonymous) {
    void syncCloudAtTitle(); // CROSS-DEVICE SAVES: a real account just landed — offer its cloud Continue
    void settingsSync.sync(); // SETTINGS THAT FOLLOW THE ACCOUNT: take its settings, send this device's changes
    syncProfileFromServer(loadPlayerName()); // a real account just landed — pull its authoritative row
  }
  // Ensure this account carries a `#tag` (and its author/email are current), and mirror the tag back.
  mirrorAccountTag(loadPlayerName());
}
function initAccounts(): void {
  const name = loadPlayerName();
  void initIdentity(supabaseAuthProvider, name).then((id) => {
    if (!id) return;
    if (accountStartupGate.claim(id)) runAccountStartup(id);
  });
  supabaseAuthProvider.onChange((id) => {
    const changed = accountStartupGate.claim(id);
    if (import.meta.env.DEV) console.debug('[auth] identity event', changed ? 'account changed: startup runs' : 'same account: skipped', { ...accountStartupGate.counters });
    if (changed) runAccountStartup(id);
  });
}
initAccounts();
// MATCHMAKING BAND (R-LOBBY-09): the pool fetch asks for the band of the player's CURRENT rank, or, while a Practice
// game is being launched, for the band of the Opponent Rank picked on its setup screen (R-PRACTICE-RANK-01).
setPoolBandProvider(() => poolBandFor(useGame.getState()));
installRankRetryTriggers(applyRankOutcome); // MEDAL RANK: network return → retry pending settlements
installProgression(); // ACCOUNT PROGRESSION: network return → retry pending XP settlements
installGauntletClearRetryTriggers((item, outcome) => { void onGauntletSettled(item, outcome); }); // GAUNTLET: network return → retry queued clears

// BUG REPORTER (PR 2): wire the environment retry triggers — flush at app boot (reports stranded by a
// previous session) + on the browser `online` event. The auth trigger rides `initAccounts` above.
initBugReportUploads();

// REPLAY V2 (resume durability): a restored save's earlier rounds live in IndexedDB, not in `ascent.save`.
// Read them back and splice them in front of the resume keyframe. Fired here — at module init, while the
// player is still on the title screen with a Continue button to press — so the read has settled long before
// the first live action; `hydrateReplayDraft` is nevertheless written to be correct if it arrives late.
// Fire-and-forget by contract: replay capture must never gate the app booting.
if (BOOT_SAVE) void hydrateReplayDraft(BOOT_SAVE.run);

// CHOREOGRAPHER PR 21: hand the LIVE Beat-Lab draft to combat pacing through a provider — the clock module
// cannot import the store (cycle through the combat-timeline composition). DEV-only, like the draft itself.
if (import.meta.env.DEV) {
  setCombatDraftProvider(() => {
    const s = useGame.getState();
    return s.beatDraftLive && s.beatDraft ? (s.beatDraft as { timings: Record<string, { windupMs?: number; holdMs?: number; recoveryMs?: number }>; policies: Record<string, string> } as never) : null;
  });
  // The LIVE toggle is the SINGLE switch: when it's on, combat consumes Beat Lab timing too — not just End of
  // Turn — so flipping a combat row (Oona's onSummon → ownBeat, say) in the Lab re-paces real fights with no
  // console step. Off → fights are byte-identical to today. (Owner ask 2026-08-14.)
  setCombatLiveProvider(() => useGame.getState().beatDraftLive === true);
}

// DEV-only debug handle: stage arbitrary state from the console (e.g. useGame.setState to preview the
// Discover / game-over / End-of-Turn UI). Stripped from production builds. The `typeof window` guard matters:
// vitest runs with `DEV` true but in a Node (no-window) environment, so any test that transitively imports
// this module would otherwise crash here with `window is not defined`.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { useGame?: typeof useGame }).useGame = useGame;
}

// THE STORE IS NOT HOT-SWAPPABLE (owner report 2026-09-23: "the scene builder is broken for me ... i dont have
// infinite money in god mode and cannot add cards to the shop"). `create()` above runs once per EVALUATION of
// this module, so a Vite HMR patch that re-executes it (this file edited, or any module under it: `@game/sim`,
// the announcer slice, ...) mints a SECOND Zustand store, booted from the save / a throwaway run. Every module
// the patch re-executes binds to the new store; every module it does not (or one that failed mid-batch) keeps
// the old one. The tab then runs two games at once: the Scene Builder panel wrote its 999 Gold and its Library
// picks into the old store while the board and the Gold pill rendered the new one (the owner's screenshot: the
// panel on "round 1 · GOD", the pill on 4 Gold, a Library click changing nothing). Reproduced on 2026-09-23 by
// touching this file with the sandbox open: `window.useGame !== <the store the panel held>`.
// A full reload is the only honest outcome for an app-root singleton: accept the update and reload the page
// (the save survives in localStorage; a sandbox is disposable). `import.meta.hot.decline()` is a no-op on Vite
// 5+, so the reload is explicit. Absent in production (no `import.meta.hot`) and in vitest (same).
if (import.meta.hot) {
  import.meta.hot.accept(() => { window.location.reload(); });
}

/**
 * Is the player in the PRE-RUN flow rather than in a run?
 *
 * The board (Recruit, the FX canvas, the status bar, the end screen) must not render while this is true
 * (owner ruling 2026-08-30: *"no active game should be displayed or happening until the player actually
 * enters a lobby"*).
 *
 * ── Why this needs to be a predicate at all ───────────────────────────────────────────────────────────────
 *
 * `showTitle: false` was doing two jobs: "the title screen is closed" AND "a run is on screen". They are not
 * the same state, and every entry path proved it - `startPractice` and
 * `startLobby` both drop `showTitle` merely to OPEN a picker. The board sat mounted behind the title the whole
 * time (a deliberate "dormant throwaway run"), so dropping the title uncovered it for however long the next
 * overlay took to paint. That is the flash the owner saw pressing Practice.
 *
 * The three states below are every way to be pre-run: the title itself, the Practice options screen, and the
 * hero picker. Anything that opens OVER the title (leaderboard, career, patch notes, the account panel)
 * leaves `showTitle` true and is covered by the first term.
 *
 * NOTE it costs no extra mount: `Recruit` is keyed on run identity, so entering a run already remounts it.
 * This only stops the previous/dormant run's board painting in the gap between two menus.
 */
export const isPreRun = (
  s: Pick<GameStore, 'showTitle' | 'heroChoices' | 'practiceSetupOpen'>,
): boolean => s.showTitle || s.heroChoices !== null || s.practiceSetupOpen;

// ACTIVE PLAY TIME (owner bug 2026-10-09, R-MATCH-LENGTH-01). The clock counts only while the player is actually in
// the game: the app is visible + focused, and a started, unfinished, non-sandbox run is ON SCREEN (not the title,
// menus or hero picker (`isPreRun`), not a replay). Sampled (a) whenever that answer flips (the store subscription
// compares one boolean, so it costs nothing per state change), (b) on visibility/focus/blur, and (c) on a
// heartbeat, so every live step is far inside the 60 s gap cap and only a stall (sleep, suspend, a frozen tab) is
// ever clipped.
/** Is the player in a game right now? Exported for tests. */
export function activePlayLive(
  st: Pick<GameStore, 'run' | 'showTitle' | 'heroChoices' | 'practiceSetupOpen' | 'replaying'>,
  docActive: boolean = documentIsActive(),
): boolean {
  return docActive && !isPreRun(st) && !st.replaying && isResumableRun(st.run);
}
if (typeof window !== 'undefined') {
  let wasLive = activePlayLive(useGame.getState());
  const sample = (): void => { wasLive = activePlayLive(useGame.getState()); activePlay.tick(activeNow(), wasLive); };
  sample();
  useGame.subscribe((st) => {
    const live = activePlayLive(st);
    if (live !== wasLive) { wasLive = live; activePlay.tick(activeNow(), live); }
  });
  document.addEventListener('visibilitychange', sample);
  window.addEventListener('focus', sample);
  window.addEventListener('blur', sample);
  window.setInterval(sample, ACTIVE_HEARTBEAT_MS);
}
