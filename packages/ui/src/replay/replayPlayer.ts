/**
 * REPLAY V2 — the playback core (Phase B of docs/replay-v2-handoff.md).
 *
 * State replay: the recording IS the ground truth and this module is a PURE RENDERER over it. It holds the
 * expanded frame list + a cursor + a clock, and renders each frame by feeding the store a synthetic `run`
 * (shop frames, via `synthRunFromShopView`) or a synthetic `lastCombat` (combat frames, which the arena
 * animates verbatim). There is NO `reduce()` and NO `simulate()` anywhere in playback — accuracy is true by
 * construction and old recordings are immune to content drift (§3).
 *
 * The replay screen (ReplayTheater) drives it by points on one timeline (replayTimeline.ts): `replayPlayheadMs`
 * says where the game is, `seekReplayTo` puts it anywhere, inside a fight too (fightSeek.ts).
 */
import { gameArtReady, whenGameArtReady } from '../gameArt';
import type { CombatResult } from '@game/core';
import {
  cursorAt, expandFrames, GAUNTLET_LOSS_CAPS, oddsInputFromCombatFrame, rollupRounds, roundLossCap, roundMarks,
  type RunMode,
  type Action, type CombatFrame, type CursorSample, type DragPath, type InspectEvent, type ReplayV2, type RoundMark, type RoundStat, type ShopFrame, type ShopView,
} from '@game/sim';
import { CARD_INDEX } from '@game/content';
import type { CardView } from '../Card';
import { actionSfx, useGame } from '../store';
import { dragStore } from '../dragStore';
import { NO_DRAG_DECISION, type DragDecision, type DragSource, type Zone } from '../dragDecision';
import { captureRuneLockIn, chosenRuneIndex } from '../runeLockInCapture';
import { skipRuneforgeEntrance } from '../runeforgeEntrance/entrance';
import { forgeStage } from '../runeforgeBreak/stage';
import { badgeCenterOf } from '../runeTriggerFx';
import type { RuneLockInCard } from '../RuneLockIn';
import { synthRunFromShopView } from './synthRun';
import { runBackgroundOdds } from '../simWorker/backgroundOdds';
import { presentHeldDrop } from '../versus/spectate';
import { noteReplayAuthor } from '../friends/friendsPrefs';
import { currentUserId } from '../identity';
import { clampReplaySpeed, setFxSlowRate, setScrubHush } from './replayRate';
import { beatAtMs, buildReplayTimeline, FIGHT_JUMP_LEAD_MS, FIGHT_LEAD_MS, momentStart, msOfBeat, roundAt, segAt, stepMoment, type ReplayTimeline } from './replayTimeline';
import { dropFightWish, fightNow, fightWish, wantFightBeat } from './fightSeek';
import { seekStream, startStreamPlayback, stopStreamPlayback, streamFightShown } from './replayStreamPlayer';

/** Shop-frame pacing bounds (before the speed divisor) — salvaged from the killed v1 driver. A FLOOR so a
 *  fast run is still legible beat-by-beat rather than blipping past; a DEFAULT when a delta is missing or
 *  zero; a CAP so one long player pause (AFK, a phone call) doesn't stall the replay. Combat frames are
 *  paced by the arena's own clock, not these. */
export const MIN_STEP_MS = 350;
export const DEFAULT_STEP_MS = 900;
export const MAX_STEP_MS = 5000;
/** 1:1 pacing floor — a rendering-sanity minimum only, NOT a legibility clamp: two buys 100 ms apart replay
 *  100 ms apart. 50 ms keeps React/FX from being asked to render faster than a frame can land. */
export const TRUE_MIN_STEP_MS = 50;
/** How long the terminal "Final" state lingers before the replay closes itself (owner ask 2026-08-19:
 *  leaving the replay should close the overlay automatically — reaching the end IS leaving). */
export const TERMINAL_LINGER_MS = 2500;
/** A short breath after a fight's animation finishes before the next shop frame lands (v1's post-combat beat). */
const POST_COMBAT_BEAT_MS = 500;
/** Safety net: if the arena's done bridge never fires (an FX stall, a hidden tab throttling rAF), the
 *  replay moves on anyway rather than hanging forever on one fight. */
const COMBAT_SAFETY_MS = 120_000;
/** The same safety net for a recorded End of Turn (`CombatFrame.eot`): if Recruit never reports the beats done,
 *  the fight renders anyway. Generous, because a long gilded chain legitimately runs tens of seconds. */
const EOT_SAFETY_MS = 90_000;

type Frame = ShopFrame | CombatFrame;

/** Clamp one recorded frame-to-frame delta into a legible step (before the speed divisor). Pure — tested. */
export function clampStepMs(deltaMs: number | undefined): number {
  if (deltaMs === undefined || !(deltaMs > 0)) return DEFAULT_STEP_MS;
  return Math.max(MIN_STEP_MS, Math.min(deltaMs, MAX_STEP_MS));
}

/** The LIVE pacing rule: literal 1:1, NO idle condensing of any kind (owner ruling 2026-08-19, second pass:
 *  "i dont want any idle gap condensing at all") — each step is exactly the recorded delta, floored only at
 *  the 50 ms rendering-sanity minimum. A five-minute AFK plays back as five minutes at 1× (the speed slider
 *  and the scrub bar are the viewer's tools for it). A missing/zero delta (a scripted or degenerate capture)
 *  falls back to the legibility default rather than machine-gunning frames. `clampStepMs` above is RETIRED
 *  from the live clock; kept for the fixed beats + its tests. */
export function paceStepMs(deltaMs: number | undefined): number {
  if (deltaMs === undefined || !(deltaMs > 0)) return DEFAULT_STEP_MS;
  return Math.max(TRUE_MIN_STEP_MS, deltaMs);
}

/** Binary search: the index of the frame ACTIVE at `tMs` — the greatest i with frames[i].tMs <= tMs,
 *  clamped to [0, frames.length-1]. O(log n). Pure — tested. */
export function frameIndexAt(frames: readonly { tMs: number }[], tMs: number): number {
  if (frames.length === 0) return 0;
  let lo = 0, hi = frames.length - 1, ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid]!.tMs <= tMs) { ans = mid; lo = mid + 1; }
    else hi = mid - 1;
  }
  return ans;
}

// ── Module state (one replay at a time; the store's `replaySession` is the reactive projection of this) ────
let frames: Frame[] = [];
let marks: RoundMark[] = [];
let idx = 0;
let speed = 1;
let playing = false;
let authorName: string | undefined;
/** The recorded round RANGE, set only when the recording doesn't begin at round 1 — see `ReplaySession.partial`. */
let partial: { firstWave: number; lastWave: number } | undefined;
/** Invalidates every pending timer/subscription across start/seek/end — a stale callback checks it and bails. */
let token = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let unsubCombat: (() => void) | null = null;
/**
 * THE RECORDED END OF TURN (owner report 2026-10-02: "when watching this back, the end of turn with lasting cadence
 * etc wasnt showing any animation or beats at all"). The step from a round's last shop frame INTO its fight is
 * split in two when the fight carries `eot`: the shop world holds until `eot.atMs` (when End Turn was pressed),
 * then Recruit plays the recorded batch (`replayEotCue`) and the fight renders once it reports done
 * (`replayEotDone`). `eotPhase` is that step's progress: 'idle' (not started), 'playing', 'done'. Any frame render
 * resets it; a pause keeps it (the beats finish under the pause, and resume picks up from the phase).
 */
let eotPhase: 'idle' | 'playing' | 'done' = 'idle';
let eotKey = 0;
let unsubEot: (() => void) | null = null;
/** The recording's inspect trail (open/close events of the card-inspect overlay, same clock as the frames).
 *  Playback re-opens the recorded panel at its literal in-step offset — the 1:1 experience includes hovers. */
let inspectTrail: InspectEvent[] = [];
/** Pending in-step inspect timers — cleared alongside the frame timer (a seek/pause must not fire a stale open). */
let inspectTimers: ReturnType<typeof setTimeout>[] = [];
/** The recording's free-cursor trail (2026-09-19), same clock as the frames. Empty on older recordings. */
let cursorTrail: CursorSample[] = [];
/**
 * THE RECORDED SPECTATOR STREAM IS PLAYING (R-REPLAY-PLAYBACK-01): the recording carries `stream`, so the hand, the held
 * card and its drop gap, the aim, the hovers, the overlays and Skip play through the watch screen's own pipeline
 * (`replayStreamPlayer.ts`). Then a drag frame lands at its recorded moment with no ghost flight (the stream's hand
 * carried the card there) and the old cursor trail is not drawn. False for an older recording: everything as before.
 */
let streamOn = false;

// ── Viewer toggles (2026-09-19): shop sounds + the cursor sprite. Persisted per browser, default ON. ──────
const SOUNDS_KEY = 'ascent.replay.sounds';
const CURSOR_KEY = 'ascent.replay.cursor';
function readToggle(key: string): boolean {
  try { return localStorage.getItem(key) !== '0'; } catch { return true; }
}
let sounds = readToggle(SOUNDS_KEY);
let cursorOn = readToggle(CURSOR_KEY);
export function setReplaySounds(v: boolean): void {
  sounds = v;
  try { localStorage.setItem(SOUNDS_KEY, v ? '1' : '0'); } catch { /* ignore */ }
  patchSession({ sounds: v });
}
export function setReplayCursor(v: boolean): void {
  cursorOn = v;
  try { localStorage.setItem(CURSOR_KEY, v ? '1' : '0'); } catch { /* ignore */ }
  patchSession({ cursor: v });
}

/** What plays: the whole game, only its fights, or only its Shops (R-REPLAY-TOOLS-01). Starts at `all` every time. */
export type ReplayShow = 'all' | 'fights' | 'shops';
let show: ReplayShow = 'all';
const shown = (i: number): boolean => show === 'all' || (frames[i]?.kind === 'combat') === (show === 'fights');
/** The next frame the filter lets through, from `i` on (`dir` -1: back from `i`); -1 when there is none. */
function shownFrom(i: number, dir: 1 | -1 = 1): number {
  for (let k = i; k >= 0 && k < frames.length; k += dir) if (shown(k)) return k;
  return -1;
}
export function setReplayShow(v: ReplayShow): void {
  if (!snapshot) return;
  show = v;
  patchSession({ show });
  if (shown(idx)) return;
  const next = shownFrom(idx + 1), to = next >= 0 ? next : shownFrom(idx, -1);
  if (to >= 0) seekReplayTo(frameStart(to));
}
/** SKIP WAITS (R-REPLAY-TOOLS-01): off by default, because the recording plays word for word (owner 2026-08-19: no idle gap
 *  condensing). On, a long think jumps to just before the next action, and a result stays up for a moment only. */
const WAITS_KEY = 'ascent.replay.skipwaits';
let skipWaits = ((): boolean => { try { return localStorage.getItem(WAITS_KEY) === '1'; } catch { return false; } })();
/** A shop step longer than this is a wait; what is left of it when skipped. */
const WAIT_OVER_MS = 2400;
const WAIT_LEFT_MS = 1300;
/** How long a fight's result stays up when waits are skipped or only fights play. */
const SHORT_RESULT_MS = 1200;
export function setReplaySkipWaits(v: boolean): void {
  skipWaits = v;
  try { localStorage.setItem(WAITS_KEY, v ? '1' : '0'); } catch { /* ignore */ }
  patchSession({ skipWaits: v });
  if (snapshot && playing) { markStepProgress(); scheduleNext(token); }
}

// ── Per-round info for the rail's Win % column (2026-09-19; the Power column was removed the same day — owner:
// "this stat is not great right now". `boardPowerOf` stays in the sim for the balance tools.) ─────────────
export interface RoundInfo {
  wave: number;
  /** Win chance of the round's fight, 0..100. null = not yet known (a backfill still running) or no fight. */
  winPct: number | null;
  /** True when `winPct` was BACKFILLED from the recorded rosters (an older recording without stamped odds)
   *  — an estimate the rail prints with a `~`. False when it is the exact number the player saw. */
  winApprox: boolean;
}
let roundInfo: RoundInfo[] = [];
/** The per-round Win % table — seeded once per `startReplay` from the stamped odds and filled in by the
 *  idle-time odds backfill (older recordings); `replaySession.roundInfoTick` bumps when a value lands. */
export function replayRoundInfo(): readonly RoundInfo[] {
  return roundInfo;
}

/** Build the per-round table from the marks: the win chance straight off a stamped `odds` when the recording
 *  has one, null otherwise (the backfill fills those in). Pure over the frames — tested. */
export function roundInfoOf(fr: readonly Frame[], mk: readonly RoundMark[]): RoundInfo[] {
  return mk.map((m) => {
    const combat = m.combatIndex !== undefined ? fr[m.combatIndex] : undefined;
    const odds = combat?.kind === 'combat' ? combat.odds : undefined;
    return { wave: m.wave, winPct: odds ? Math.round(odds.win * 100) : null, winApprox: false };
  });
}

let cancelBackfillJob: (() => void) | null = null;
function cancelBackfill(): void {
  cancelBackfillJob?.();
  cancelBackfillJob = null;
}

/**
 * ODDS BACKFILL for recordings made before the capture layer stamped `odds` (2026-09-19): re-run the odds probe
 * over each round's recorded rosters, one round at a time, never on the render path (it is ~200 sims per round).
 * Since 2026-11-18 (R-PERF-SIM-WORKER-01) the sims run in the sim worker, like the live Combat Summary's; where
 * there is no worker they run in idle slices (`simWorker/backgroundOdds.ts`). Each finished round lands in
 * `roundInfo` and bumps `roundInfoTick` so the rail re-renders that row. Cancelled by seek-free `endReplay`;
 * a stale result checks the epoch and bails.
 */
let replayEpoch = 0; // bumps on start/end only — a SEEK must not cancel a running backfill (`token` does)
function scheduleOddsBackfill(myEpoch: number, seed: number, mode: RunMode): void {
  // The recording's mode picks the cap table (a replay carries no lobby rules): the Gauntlet's own, else the normal one.
  const capRules = mode === 'gauntlet' ? { lossCaps: [...GAUNTLET_LOSS_CAPS] } : undefined;
  const pending = roundInfo
    .map((info, i) => ({ info, mark: marks[i]! }))
    .filter(({ info, mark }) => info.winPct === null && mark.combatIndex !== undefined);
  let cursor = 0;
  const next = (): void => {
    cancelBackfillJob = null;
    if (myEpoch !== replayEpoch) return;
    const cur = pending[cursor++];
    if (!cur) return;
    const combat = frames[cur.mark.combatIndex!];
    const shop = cur.mark.lastShopIndex !== undefined ? frames[cur.mark.lastShopIndex] : undefined;
    let input: ReturnType<typeof oddsInputFromCombatFrame>;
    try {
      if (combat?.kind !== 'combat') throw new Error('no combat frame');
      input = oddsInputFromCombatFrame(combat, shop?.kind === 'shop' ? shop.view : null);
    } catch {
      next(); // a roster this build can no longer instantiate (a retired card): leave the cell blank, move on
      return;
    }
    cancelBackfillJob = runBackgroundOdds({ input, seed, wave: cur.mark.wave, cap: roundLossCap(capRules, cur.mark.wave) }, (odds) => {
      if (myEpoch !== replayEpoch) return;
      const i = roundInfo.indexOf(cur.info);
      if (i >= 0) {
        roundInfo = roundInfo.slice();
        roundInfo[i] = { ...cur.info, winPct: Math.round(odds.win * 100), winApprox: true };
        patchSession({ roundInfoTick: (useGame.getState().replaySession?.roundInfoTick ?? 0) + 1 });
      }
      next();
    }, { onError: () => next() }); // a sim threw mid-fight on drifted content: skip the round
  };
  next();
}

/** Every store key the player writes while rendering — snapshotted on start, restored verbatim on exit, so
 *  the viewer's real in-progress run (and whatever screen they came from) survives watching a replay. */
const SNAPSHOT_KEYS = [
  'run', 'showTitle', 'heroChoices', 'inspect', 'heroArmed', 'endTurnAnimating',
  'combatEnemyDeaths', 'combatBuffs', 'combatQuestDelta', 'combatTriggeredQuests', 'combatCompletedQuests',
  'showLeaderboard', 'showRankings', 'showRecentGames', 'showLiveGames', 'showCareer', 'careerOf', 'showCollection', 'titleView',
] as const;
type SnapshotKey = (typeof SNAPSHOT_KEYS)[number];
type StoreState = ReturnType<typeof useGame.getState>;
type Snapshot = Pick<StoreState, SnapshotKey>;
let snapshot: Snapshot | null = null;

/** The round rail's index — derived once per `startReplay` (one pass over the frames). Empty when idle. */
export function replayRoundMarks(): RoundMark[] {
  return marks;
}

/** The metrics drawer's per-round fold (§7.4) — `rollupRounds` over the expanded frames, computed ONCE per
 *  `startReplay` and cached here (never per render). Empty when idle. */
let stats: RoundStat[] = [];
export function replayRoundStats(): RoundStat[] {
  return stats;
}

/** The whole game on one line (`replayTimeline.ts`): the bars' geometry and every seek map through it. Built once per
 *  `startReplay`. Null when idle. */
let timeline: ReplayTimeline | null = null;
export function replayTimeline(): ReplayTimeline | null {
  return timeline;
}
/** How the recorded game ended, for the round list's head. */
let result: { placement: number | null; heroId: string } = { placement: null, heroId: '' };
export const replayResult = (): typeof result => result;
/** A recorded frame, by its place on the timeline (read only: the previews draw from it). */
export const replayFrame = (i: number): Frame | undefined => frames[i];
/** Where a jump to frame `i` lands: its start, or for a fight the moment just before its first hit. */
function frameStart(i: number): number {
  const s = timeline?.segs[i];
  return !s ? 0 : s.kind === 'combat' ? s.start + FIGHT_LEAD_MS - FIGHT_JUMP_LEAD_MS : s.start;
}

function clearPending(): void {
  if (timer !== null) { clearTimeout(timer); timer = null; }
  if (unsubCombat) { unsubCombat(); unsubCombat = null; }
  if (unsubEot) { unsubEot(); unsubEot = null; }
  for (const t of inspectTimers) clearTimeout(t);
  inspectTimers = [];
}

/** The inspect events that fall STRICTLY inside one shop step (t0, t1) — an event at exactly `t1` coincides
 *  with the next action, whose frame render closes the panel anyway (live, every action closes inspect).
 *  Pure — tested. */
export function inspectEventsBetween(events: readonly InspectEvent[], t0: number, t1: number): InspectEvent[] {
  return events.filter((e) => e.tMs > t0 && e.tMs < t1);
}

/** Index of the latest inspect event at-or-before `tMs`, or -1 when none — the seek rule. The trail records
 *  every close (explicit AND the implicit action-close), so this is always the true panel state at `tMs`,
 *  never a resurrected stale open. Pure — tested. */
export function latestInspectAt(events: readonly InspectEvent[], tMs: number): number {
  let lo = 0, hi = events.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid]!.tMs <= tMs) { ans = mid; lo = mid + 1; }
    else hi = mid - 1;
  }
  return ans;
}

/** Apply one recorded inspect state to the store — the panel renders the recorded CardView verbatim (no uid
 *  lookup against the frame, so a coalesced/stale target can never miss or crash). */
function applyInspect(view: InspectEvent['inspect']): void {
  useGame.setState({ inspect: view as CardView | null });
}

/** Arm the in-step inspect timers for the shop step from `f.tMs` to `t1`. Offsets are LITERAL (1:1 pacing:
 *  event-time minus frame-time is the real offset), divided by the speed like every other delay. */
function scheduleInspects(myToken: number, t0: number, t1: number): void {
  for (const ev of inspectEventsBetween(inspectTrail, t0, t1)) {
    const at = Math.max(0, ev.tMs - t0) / speed;
    inspectTimers.push(setTimeout(() => { if (myToken === token) applyInspect(ev.inspect); }, at));
  }
}

function patchSession(patch: Partial<NonNullable<StoreState['replaySession']>>): void {
  const s = useGame.getState().replaySession;
  if (!s) return;
  useGame.setState({ replaySession: { ...s, ...patch } });
}

/** The session fields every frame render (re)asserts — the constant-per-replay ones, so the two render
 *  branches can't drift on which flags they carry. */
function sessionBase(i: number, f: Frame): NonNullable<StoreState['replaySession']> {
  const prev = useGame.getState().replaySession;
  return {
    index: i, total: frames.length, playing, speed, round: f.wave, authorName, partial,
    phase: f.kind === 'combat' ? 'combat' : 'shop',
    show, skipWaits, sounds, cursor: cursorOn, hasCursorTrail: !streamOn && cursorTrail.length > 0, hasStream: streamOn,
    roundInfoTick: prev?.roundInfoTick ?? 0,
  };
}

/** Lift a ghost's HELD card out of its zone (owner report 2026-09-19: "the Chipper remains on board until he
 *  places it in the new position"). Sets the SAME drag slice the live drag sets — the rows dim the source
 *  through their existing `isDragging` read, and the drop gap opens at the recorded destination through the
 *  same decision fields — flagged `ghost` so the floating-card overlay and the sell/buy zones stay out (the
 *  ghost layer is the moving card). Cleared by `releaseGhostHold` when the frame lands or anything else
 *  renders. Pure over its inputs apart from the store write — tested through `ghostHoldFor`. */
export function holdGhostCard(prevView: ShopView | null, nextView: ShopView, cause: ShopFrame['cause'], drag: DragPath, view: CardView | undefined): void {
  const hold = ghostHoldFor(prevView, nextView, cause, drag);
  if (!hold) return;
  // The rows read `view.cardId` / `view.target` / `view.spell` off the drag; a card this build no longer
  // knows still gets lifted, with a bare plate standing in for the view.
  const plate: CardView = view ?? {
    name: drag.cardId, cardId: drag.cardId, tribe: 'neutral', attack: 0, health: 0, keywords: [], text: '', tier: 1,
    baseAttack: 0, baseHealth: 0,
  };
  dragStore.set({
    drag: {
      uid: hold.uid, source: hold.source, view: plate, active: true, ghost: true,
      ox: 0, oy: 0, grabOx: 0, grabOy: 0, w: 0, h: 0, startX: 0, startY: 0, x: 0, y: 0,
    },
    overZone: hold.overZone, decision: hold.decision, castingSpell: false, snapping: false, magSlide: false,
  });
}
export function releaseGhostHold(): void {
  if (dragStore.get().drag?.ghost) dragStore.endDrag();
}

/** Which card a recorded drag held, where it came from, and the decision that opens its destination gap.
 *  `uid` comes off the path when recorded (2026-09-19+); older paths derive it from the frame diff (the card
 *  that left the source zone) or, for a same-zone reorder, the first card of that id in the zone. Pure. */
export function ghostHoldFor(prevView: ShopView | null, nextView: ShopView, cause: ShopFrame['cause'], drag: DragPath):
  { uid: string; source: DragSource; overZone: Zone | null; decision: DragDecision } | null {
  const source: DragSource | null =
    cause === 'buy' || cause === 'reorderShop' ? 'shop'
    : cause === 'play' || cause === 'reorderHand' ? 'hand'
    : cause === 'sell' || cause === 'reposition' ? 'board'
    : null;
  if (!source || !prevView) return null;
  const zoneOf = (v: ShopView, z: DragSource): readonly { uid: string; cardId: string }[] =>
    z === 'shop' ? (v.shop ?? []).filter((o): o is NonNullable<typeof o> => !!o) : z === 'hand' ? v.hand : v.board;
  const before = zoneOf(prevView, source);
  const after = zoneOf(nextView, source);
  let uid = drag.uid;
  if (!uid) {
    const gone = before.find((c) => !after.some((d) => d.uid === c.uid) && c.cardId === drag.cardId)
      ?? before.find((c) => !after.some((d) => d.uid === c.uid));
    uid = (gone ?? before.find((c) => c.cardId === drag.cardId))?.uid;
  }
  if (!uid) return null;
  const decision: DragDecision = { ...NO_DRAG_DECISION };
  let overZone: Zone | null = null;
  const at = (list: readonly { uid: string }[]): number => list.findIndex((c) => c.uid === uid);
  switch (cause) {
    case 'reposition': { const i = at(nextView.board); if (i >= 0) decision.gapIndex = i; overZone = 'warband'; break; }
    case 'reorderShop': { const i = at(zoneOf(nextView, 'shop')); if (i >= 0) decision.shopGapIndex = i; overZone = 'tavern'; break; }
    case 'reorderHand': { const i = at(nextView.hand); if (i >= 0) decision.handGapIndex = i; overZone = 'hand'; break; }
    case 'play': {
      const i = at(nextView.board);
      if (i >= 0) { decision.gapIndex = i; decision.overWarband = true; overZone = 'warband'; }
      else decision.collapsedLift = true; // a spell / a hand card that never landed on the board
      break;
    }
    case 'buy': decision.collapsedLift = true; overZone = 'hand'; break;
    case 'sell': decision.collapsedLift = true; overZone = 'tavern'; break;
    default: break;
  }
  return { uid, source, overZone, decision };
}

/** The action a recorded shop frame stands for — enough of one for `actionSfx` (its `type`, and the `uid` /
 *  `index` the cue table reads). The uid: the drag path's when recorded, else the card that LEFT the source
 *  zone (a play leaves the hand, a sell the board, a buy the shop). Pure — tested. */
export function frameAction(prev: ShopFrame, f: ShopFrame): Action | null {
  if (f.cause === 'turnStart') return null;
  const type = f.cause;
  let uid = f.drag?.uid;
  if (!uid) {
    const left = (a: readonly { uid: string }[], b: readonly { uid: string }[]): string | undefined =>
      a.find((c) => !b.some((d) => d.uid === c.uid))?.uid;
    if (type === 'play') uid = left(prev.view.hand, f.view.hand);
    else if (type === 'sell') uid = left(prev.view.board, f.view.board);
    else if (type === 'buy') {
      const shop = (v: ShopView): { uid: string }[] => (v.shop ?? []).filter((o): o is NonNullable<typeof o> => !!o);
      uid = left(shop(prev.view), shop(f.view));
    }
  }
  return {
    type,
    ...(uid ? { uid } : {}),
    ...(typeof f.causeIndex === 'number' ? { index: f.causeIndex } : {}),
  } as unknown as Action;
}

/** Fire the live action cue for a frame playback just APPLIED (advance only — a seek is a jump, not an
 *  action). `prevRun`/`nextRun` are the store's run before and after the render — the same synthetic runs
 *  the recruit tree draws, so the cue table reads the same hand/board it reads live. Honours the viewer's
 *  Sounds toggle; the mixer / mute apply inside `sfx` as always. */
function fireFrameSfx(prevF: Frame | undefined, f: Frame, prevRun: StoreState['run'], nextRun: StoreState['run']): void {
  if (!sounds || f.kind !== 'shop' || prevF?.kind !== 'shop') return;
  const action = frameAction(prevF, f);
  if (!action) return;
  try { actionSfx(action, prevRun, nextRun); } catch { /* a cue must never break playback */ }
}

/** The store slices a frame render must reset — combat bridges and interaction chrome the previous frame
 *  (or the viewer's own pre-replay screen) may have left populated. `combatSettled` itself is run state and
 *  comes from the frame's recorded view. */
function frameResets(): Partial<StoreState> {
  return {
    heroArmed: false,
    endTurnAnimating: false,
    inspect: null,
    replayDragGhost: null,
    // A scrub away from a rune purchase must not leave the ceremony hanging on screen. The frame that ARMS
    // one re-adds it after this spread.
    runeLockInCue: null,
    combatEnemyDeaths: 0,
    combatBuffs: null,
    combatQuestDelta: null,
    combatTriggeredQuests: {},
    combatCompletedQuests: [],
    combatReplayDone: false,
    // A seek / step away from a recorded End of Turn drops its cue (Recruit stops caring; its late completion
    // no longer matches the key).
    replayEotCue: null,
  };
}

/** The most recent shop view at or before frame `i` (a combat frame renders inside the world of the shop
 *  turn that produced it), falling back forward for a pathological recording that opens on a combat. */
function nearestShopView(i: number): ShopView | null {
  for (let j = i; j >= 0; j--) {
    const f = frames[j];
    if (f && f.kind === 'shop') return f.view;
  }
  for (let j = i + 1; j < frames.length; j++) {
    const f = frames[j];
    if (f && f.kind === 'shop') return f.view;
  }
  return null;
}

/** Render frame `i` into the store. Shop frame → synthetic recruit run; combat frame → the surrounding shop
 *  world flipped to `phase: 'combat'` with the recorded fight as `lastCombat` (the arena animates it verbatim). */
/**
 * Measure the forge row and arm the ceremony for a recorded `buyRune`, if we can tell which rune it was.
 *
 * Silent no-op when anything is missing — an old recording without `causeIndex` whose purchase was a
 * DUPLICATE (so the owned-rune diff is ambiguous), a forge row that is not on screen because the viewer
 * scrubbed rather than played into it. A missing flourish is a fair trade for never crowning the wrong rune.
 */
function armReplayRuneLockIn(f: ShopFrame): RuneLockInCard[] | null {
  const prev = useGame.getState().run;
  const offer = prev.runeforgeOffer;
  if (!offer?.length) return null;
  const idx = chosenRuneIndex(f.causeIndex, offer, prev.ownedRunes, f.view.ownedRunes);
  if (idx < 0) return null;
  // The forge that breaks through the board plays the pick itself (R-RUNEFORGE-BREAK-01): the rune flies to its new badge.
  const id = offer[idx]!, nth = f.view.ownedRunes?.filter((r) => r === id).length ?? 1;
  if (forgeStage.pick(idx, { target: () => badgeCenterOf(id, nth - 1), onSlam: () => {} })) return null;
  // A fast replay can reach the buy while the forge ENTRANCE is still dropping the tablets in. Settle it first,
  // so the ceremony is measured from the tablets' resting rects, not from mid-fall.
  skipRuneforgeEntrance();
  return captureRuneLockIn(offer, prev.runeforgeDiscounts, idx);
}

function renderFrame(i: number): void {
  stepElapsedSourceMs = 0; // a rendered frame starts a fresh step for the ledger
  eotPhase = 'idle';       // …and any recorded End of Turn belongs to the step that just ended
  stepArmedAtReal = null;
  if (frames[i]?.kind === 'combat') combatShownAtReal = performance.now();
  // A fight rendered while paused (a seek) holds at its start until play resumes.
  combatFrozenMs = !playing && frames[i]?.kind === 'combat' ? frames[i]!.tMs : null;
  ghostLandPending = false; // any render supersedes an in-flight ghost (frameResets clears the layer too)
  ghostFlightStartedAtReal = null;
  dropFightWish();
  lead = { from: 0, at: performance.now(), rate: 1 };
  tail = null;
  eotStartedAtReal = null;
  heldAt = playing ? null : timeline?.segs[i]?.start ?? 0;
  releaseGhostHold(); // …and the held card returns — in its NEW slot, since the landing frame renders now
  const f = frames[i];
  if (!f) return;
  if (f.kind === 'shop') {
    // THE RUNE LOCK-IN CEREMONY (owner ask 2026-08-30: it "doesnt appear to play during the replays which it
    // absolutely should"). It is measured HERE, and nowhere else, because this is the last instant at which
    // it CAN be: the forge row on screen belongs to the previous frame, and the `setState` below replaces it
    // with a view whose `runeforgeOffer` is gone. One line later there is nothing left to measure.
    //
    // Live play cannot share this hook — there the click handler owns the moment, because only it knows
    // which element was clicked. Both paths converge on `captureRuneLockIn`, so they produce one ceremony.
    // Measured BEFORE the setState below (the row it measures is about to be replaced), applied INSIDE it —
    // one render, and it lands after `frameResets()` so the reset that clears a stale ceremony cannot clear
    // the one we just armed.
    const lockInCue = f.cause === 'buyRune' ? armReplayRuneLockIn(f) : null;
    useGame.setState({
      run: synthRunFromShopView(f.view),
      ...frameResets(),
      ...(lockInCue ? { runeLockInCue: lockInCue } : {}),
      replaySession: sessionBase(i, f),
    });
  } else {
    const view = nearestShopView(i);
    if (!view) return; // a replay with no shop frame at all — nothing renderable
    const base = synthRunFromShopView(view);
    useGame.setState({
      // The CombatFrame IS a `lastCombat` (a recorded CombatResult plus identity fields the arena ignores).
      // `combatSettled: false` so the arena treats it as a fight to play, not one already resolved.
      run: { ...base, phase: 'combat', wave: f.wave, combatSettled: false, lastCombat: f as unknown as CombatResult },
      ...frameResets(),
      replaySession: sessionBase(i, f),
    });
  }
}

function finish(): void {
  clearPending();
  playing = false;
  // Terminal snap: the bar reads full + "Final" — then the replay CLOSES ITSELF after a short linger
  // (owner ask 2026-08-19: leaving the replay should close the overlay automatically; reaching the end is
  // the common way out, and requiring a ✕ click after "Final" read as the overlay being stuck). A seek
  // during the linger bumps `token`, so the pending close is cancelled and the viewer can scrub back.
  patchSession({ index: frames.length, playing: false, ended: true });
  const myToken = token;
  timer = setTimeout(() => { if (myToken === token) endReplay(); }, TERMINAL_LINGER_MS);
}

/** A recorded drag path playback can actually ghost: at least two points and a real duration. A malformed
 *  path (0/1 points, non-positive duration) skips the ghost and the frame lands normally. Pure — tested. */
export function playableDragPath(d: DragPath | undefined): DragPath | null {
  if (!d || !Array.isArray(d.pts) || d.pts.length < 2 || !(d.durMs > 0)) return null;
  return d;
}

/** The CardView the drag ghost renders — the REAL card plate, looked up in the PREVIOUS frame's recorded
 *  view so the ghost carries the stats/golden state the card actually had when the player grabbed it (owner
 *  report 2026-08-19: the first ghost was a tiny generic tile, "not what the card actually looks like").
 *  Falls back to the printed base card when the id isn't found (edge of coalescing / a consumed offer). */
export function ghostCardView(prevView: ShopView | null, cardId: string, uid?: string): CardView | undefined {
  const def = CARD_INDEX[cardId];
  if (!def) return undefined;
  const base: CardView = {
    name: def.name, cardId: def.id, tribe: def.tribe, tribe2: def.tribe2,
    attack: def.attack, health: def.health, keywords: [...def.keywords], text: def.text,
    goldenText: def.goldenText, tier: def.tier, spell: def.spell, cost: def.cost,
    baseAttack: def.attack, baseHealth: def.health,
  };
  if (!prevView) return base;
  // THE EXACT COPY (owner 2026-10-20, R-SPECTATE-HELDCOPY-01: "the held copy when dragged shows dif art / etc
  // sometimes"): with the held card's uid, the view is THAT instance, never the first card sharing its id (a golden copy
  // on the board used to dress a plain copy being dragged). The cardId lookup is only for an older path with no uid.
  const exactOffer = uid ? prevView.shop?.find((o) => o?.uid === uid && o.cardId === cardId) : undefined;
  if (exactOffer) return { ...base, attack: def.attack + (exactOffer.atk ?? 0), health: def.health + (exactOffer.hp ?? 0), golden: exactOffer.golden };
  const exactInst = uid ? (prevView.hand?.find((c) => c.uid === uid) ?? prevView.board?.find((c) => c.uid === uid)) : undefined;
  if (exactInst && exactInst.cardId === cardId) return { ...base, attack: exactInst.attack, health: exactInst.health, golden: exactInst.golden, keywords: [...exactInst.keywords] };
  // The held uid is not in the frame (a spell slot, a card already moved): the printed card, never another copy's look.
  if (uid) return base;
  const offer = prevView.shop?.find((o) => o?.cardId === cardId);
  if (offer) {
    return { ...base, attack: def.attack + (offer.atk ?? 0), health: def.health + (offer.hp ?? 0), golden: offer.golden };
  }
  const inst = prevView.hand?.find((c) => c.cardId === cardId) ?? prevView.board?.find((c) => c.cardId === cardId);
  if (inst) {
    return { ...base, attack: inst.attack, health: inst.health, golden: inst.golden, keywords: [...inst.keywords] };
  }
  return base;
}

/** Monotonic key so back-to-back ghosts retrigger the layer's animation. */
let ghostKey = 0;

// THE STEP-PROGRESS LEDGER (owner report 2026-08-19: "the speed mod definitely breaks"). The clock used to
// re-arm the CURRENT step from zero on every speed change and every pause/resume. Under literal 1:1 pacing a
// step can be a 30-second think, so dragging the slider through five notches re-armed the full think five
// times and playback appeared frozen. The ledger tracks how much of the current step's SOURCE time has
// actually elapsed, so a re-arm continues from where it was.
let stepElapsedSourceMs = 0;
let stepArmedAtReal: number | null = null;
let speedAtArm = 1;
/** Bank the source-time progress of the in-flight step (call before any clearPending re-arm). */
function markStepProgress(): void {
  if (stepArmedAtReal !== null) {
    stepElapsedSourceMs += Math.max(0, performance.now() - stepArmedAtReal) * speedAtArm;
    stepArmedAtReal = null;
  }
}
/** When the CURRENT combat frame's arena started (real clock). The recorded fight-to-settle gap is honored
 *  on top of it (owner report 2026-08-19: "ending combat seems a bit fast" was accurate - playback advanced
 *  500ms after the arena finished, discarding the recorded watch/settle time). */
let combatShownAtReal = 0;
/** The replay clock held while a COMBAT frame is paused (null: running). The fight's clock runs from
 *  `combatShownAtReal` at the replay speed (R-SPECTATE-COMBATCURSOR-01: the recorded hand plays through the fight). */
let combatFrozenMs: number | null = null;
/** True while a ghost is flying and its frame has NOT landed yet — a pause mid-ghost lands the frame
 *  immediately (the ghost dissolves with it), so the paused world is never stuck one frame behind. */
let ghostLandPending = false;
/** Real-clock start of the in-flight ghost, for the cursor sprite's clock (`replayClockMs`). */
let ghostFlightStartedAtReal: number | null = null;

/**
 * The replay's CURRENT source time in ms — the frames' clock, read between frames (2026-09-19, for the cursor
 * sprite, which moves on this clock rather than on frame boundaries). Playing: the rendered frame's time plus
 * the step's banked + live progress at the armed speed. Mid-ghost: the flight covers the recorded delta's
 * tail, so it counts back from the landing frame. Paused / seeking: the rendered frame's time. No layout, no
 * allocation — safe to call per animation frame.
 */
export function replayClockMs(): number {
  const f = frames[idx];
  if (!f) return 0;
  if (ghostLandPending && ghostFlightStartedAtReal !== null) {
    const drag = f.kind === 'shop' ? f.drag : undefined;
    const dur = drag?.durMs ?? 0;
    return Math.min(f.tMs, f.tMs - dur + Math.max(0, performance.now() - ghostFlightStartedAtReal) * speed);
  }
  const next = frames[idx + 1];
  if (f.kind === 'combat') {
    // A FIGHT runs on its own clock (no step is armed while the arena plays): the recorded hand and emotes of the fight
    // play along it, capped at the next frame (R-SPECTATE-COMBATCURSOR-01). Held while paused.
    if (combatFrozenMs !== null) return combatFrozenMs;
    const t = f.tMs + Math.max(0, performance.now() - combatShownAtReal) * speed;
    return next ? Math.min(t, next.tMs) : t;
  }
  const live = stepArmedAtReal !== null ? Math.max(0, performance.now() - stepArmedAtReal) * speedAtArm : 0;
  const t = f.tMs + stepElapsedSourceMs + live;
  return next ? Math.min(t, next.tMs) : t;
}

/** The cursor sprite's position at the replay's current time (viewport fractions), or null when there is
 *  nothing to show: no trail, the toggle off, a combat frame (the trail is recruit-only), or a ghost in
 *  flight (its closed fist IS the hand). `hint` threads the last sample index back in for O(1) advance. */
export function replayCursorAt(hint?: number): { x: number; y: number; index: number } | null {
  if (streamOn || !cursorOn || cursorTrail.length === 0) return null;
  const f = frames[idx];
  if (!f || f.kind === 'combat' || ghostLandPending) return null;
  return cursorAt(cursorTrail, replayClockMs(), hint);
}

// ── THE PLAYHEAD (R-REPLAY-SCRUB-01) ────────────────────────────────────────────────────────────────────────
/** The spot held while paused or dragging: exactly where it was put, never snapped back to the last action. */
let heldAt: number | null = null;
/** A fight's entrance on the playhead: from `from`, since `at` (real), `rate` timeline ms a source ms. A jump into a fight
 *  has only the arena's short settle left, so the handle covers the rest of the entrance in that time. */
let lead = { from: 0, at: 0, rate: 1 };
const leadRate = (from: number): number => Math.max(1, (FIGHT_LEAD_MS - from) / FIGHT_JUMP_LEAD_MS);
/** The result after a fight: the playhead runs from `from` to the fight's end over `wait` real ms. */
let tail: { from: number; at: number; wait: number } | null = null;
let eotStartedAtReal: number | null = null;

/** Where the replay is on the timeline, ms. Safe per animation frame: no layout, no store, no allocation to speak of. */
export function replayPlayheadMs(): number {
  const seg = timeline?.segs[idx];
  if (!timeline || !seg) return 0;
  if (useGame.getState().replaySession?.ended) return timeline.total;
  if (!playing && heldAt !== null) return heldAt;
  const end = seg.start + seg.len;
  if (seg.kind === 'shop') {
    const eot = eotStartedAtReal !== null ? Math.max(0, performance.now() - eotStartedAtReal) * speed : 0;
    return Math.max(0, Math.min(end, seg.start + (replayClockMs() - seg.tMs) + eot));
  }
  if (tail) return Math.min(end, tail.from + (end - tail.from) * Math.min(1, (performance.now() - tail.at) / Math.max(1, tail.wait)));
  const now = fightNow();
  const fight = seg.fight!;
  const wish = now ? null : fightWish();
  if (wish) return Math.min(end, seg.start + FIGHT_LEAD_MS + msOfBeat(fight, wish)); // the handle waits where it was dropped
  if (!now) return seg.start + Math.min(FIGHT_LEAD_MS, lead.from + Math.max(0, performance.now() - lead.at) * speed * lead.rate);
  const at = msOfBeat(fight, now.beat);
  return seg.start + FIGHT_LEAD_MS + Math.min(at + now.sinceMs, Math.max(at, msOfBeat(fight, now.beat + 1)));
}

/**
 * GO TO A POINT ON THE TIMELINE, and stay exactly there. In the Shop that is the action before it plus the time since; in
 * a fight it is the beat on screen then. Moving inside the frame already on screen (the same think, the same fight)
 * redraws nothing else, which is what makes a drag smooth.
 */
export function seekReplayTo(target: number): void {
  if (!snapshot || !timeline) return;
  const at = Math.max(0, Math.min(timeline.total - 1, target));
  const seg = segAt(timeline, at);
  if (!seg) return;
  token += 1;
  clearPending();
  const f = frames[seg.index]!;
  const same = seg.index === idx && !ghostLandPending && eotPhase === 'idle';
  if (!same) {
    idx = seg.index;
    useGame.setState((st) => ({ replaySeekEpoch: st.replaySeekEpoch + 1 }));
    renderFrame(idx);
  }
  const off = at - seg.start;
  stepArmedAtReal = null;
  tail = null;
  if (f.kind === 'shop') {
    stepElapsedSourceMs = off;
    const real = f.tMs + off;
    const ei = latestInspectAt(inspectTrail, real);
    applyInspect(ei >= 0 ? inspectTrail[ei]!.inspect : null);
    if (streamOn) seekStream(real);
  } else {
    const fight = seg.fight!;
    const into = off - FIGHT_LEAD_MS;
    const from = Math.min(off, FIGHT_LEAD_MS);
    lead = { from, at: performance.now(), rate: leadRate(from) };
    if (into < fight.arenaMs) useGame.setState({ combatReplayDone: false });
    if (into > 0 || same) wantFightBeat(beatAtMs(fight, Math.max(0, into)));
    // A fight the recorded player cut short is squeezed into the time they gave it.
    const real = seg.gap ? off * Math.min(1, seg.gap / seg.len) : off;
    combatShownAtReal = performance.now() - real / Math.max(0.01, speed);
    combatFrozenMs = playing ? null : f.tMs + real;
    // The recorded player's own Skip is not played back on a fight the viewer chose to open.
    if (streamOn) seekStream(f.tMs + real);
  }
  heldAt = playing ? null : at;
  patchSession({ ended: false });
  if (playing) scheduleNext(token);
}

/** A DRAG: the game holds still under the hand and plays on from where it is let go. */
let resumeAfterScrub = false;
export function beginReplayScrub(): void {
  if (!snapshot) return;
  resumeAfterScrub = playing;
  pauseReplay();
  setScrubHush(true);
}
export function endReplayScrub(): void {
  setScrubHush(false);
  if (resumeAfterScrub) resumeReplay();
  resumeAfterScrub = false;
}

/** ONE STEP: the next or last action in the Shop, the next or last beat in a fight. Stepping pauses. */
export function stepReplay(dir: 1 | -1): void {
  if (!snapshot || !timeline) return;
  const here = replayPlayheadMs();
  const wasEnded = !!useGame.getState().replaySession?.ended;
  pauseReplay();
  const seg = timeline.segs[idx]!;
  if (seg.fight) {
    const now = fightNow();
    const k = wasEnded ? seg.fight.beatAt.length : now ? now.beat : 0;
    const to = k + dir;
    if (to >= 0 && to < seg.fight.beatAt.length) { seekReplayTo(seg.start + FIGHT_LEAD_MS + msOfBeat(seg.fight, to) + (to ? 0 : 0.5)); return; }
  }
  const i = dir === -1 && here - seg.start > 600 && seg.kind === 'shop' ? idx : shownFrom(idx + dir, dir);
  if (i < 0) return;
  // A step forward in the Shop is the action itself: it lands the way it did, with no jump.
  if (dir === 1 && i === idx + 1 && seg.kind === 'shop' && frames[i]!.kind === 'shop' && eotPhase === 'idle') {
    token += 1;
    clearPending();
    const prevRun = useGame.getState().run, prevF = frames[idx];
    idx = i;
    renderFrame(i);
    fireFrameSfx(prevF, frames[i]!, prevRun, useGame.getState().run);
    if (streamOn) seekStream(frames[i]!.tMs);
    return;
  }
  seekReplayTo(frameStart(i));
}

/** The round before or after: its Shop, or its fight when only fights play. Back from well into a round is its own start. */
export function stepReplayRound(dir: 1 | -1): void {
  if (!timeline) return;
  const at = replayPlayheadMs();
  const r = roundAt(timeline, at);
  if (!r) return;
  const k = timeline.rounds.indexOf(r);
  const own = show === 'fights' && r.fightStart !== undefined ? r.fightStart + FIGHT_LEAD_MS : r.start;
  const to = timeline.rounds[dir === -1 && at - own > 2500 ? k : k + dir];
  if (!to) return;
  seekReplayTo(show === 'fights' && to.fightStart !== undefined ? to.fightStart + FIGHT_LEAD_MS - FIGHT_JUMP_LEAD_MS : to.start);
}

/** The next or last key moment: a higher Tier, a triple, a rune, an Ancient, Health lost. */
export function stepReplayMoment(dir: 1 | -1): void {
  if (!timeline) return;
  const m = stepMoment(timeline, replayPlayheadMs(), dir);
  if (m) seekReplayTo(momentStart(timeline, m));
}

function advance(myToken: number): void {
  if (myToken !== token) return;
  // FIGHTS ONLY / SHOPS ONLY: what the filter leaves out is jumped over.
  const go = shownFrom(idx + 1);
  if (show !== 'all' && go !== idx + 1) {
    if (go < 0) finish(); else seekReplayTo(frameStart(go));
    return;
  }
  if (idx >= frames.length - 1) { finish(); return; }
  const nf = frames[idx + 1];
  // A stream replay never flies a ghost: the recorded hand already carried the card to where it was let go.
  const drag = !streamOn && nf && nf.kind === 'shop' ? playableDragPath(nf.drag) : null;
  if (drag) {
    // DRAG GHOST (owner ask 2026-08-19, "1:1 hands"): the clock has advanced INTO a frame produced by a
    // drag. Instead of the result snapping in, replay the hand first — a ghost of the card flies the
    // recorded path over the REAL recorded drag duration (÷ speed), over the PREVIOUS frame's world, and the
    // frame lands when the ghost does. The step's own delta already elapsed to get here; the ghost's durMs
    // is the literal 1:1 addition (the live drag took exactly that long between the two states too). Seeks
    // never come through `advance`, so they skip ghosts entirely.
    const prevView = frames[idx]?.kind === 'shop' ? (frames[idx] as ShopFrame).view : null;
    const prevF = frames[idx];
    idx += 1;
    ghostKey += 1;
    ghostLandPending = true;
    ghostFlightStartedAtReal = performance.now();
    const view = ghostCardView(prevView, drag.cardId, drag.uid);
    const fromBoard = ghostHoldFor(prevView, (nf as ShopFrame).view, (nf as ShopFrame).cause, drag)?.source === 'board';
    useGame.setState({ replayDragGhost: { ...drag, durMs: drag.durMs / speed, key: ghostKey, view, ...(fromBoard ? { fromBoard: true } : {}) } });
    // The source card LIFTS for the flight (owner report 2026-09-19) — the ghost is the only copy on screen.
    holdGhostCard(prevView, (nf as ShopFrame).view, (nf as ShopFrame).cause, drag, view);
    timer = setTimeout(() => {
      if (myToken !== token) return;
      ghostLandPending = false;
      const prevRun = useGame.getState().run;
      renderFrame(idx); // frameResets clears the ghost in the same set (and the hold releases with it)
      fireFrameSfx(prevF, frames[idx]!, prevRun, useGame.getState().run);
      scheduleNext(myToken);
    }, drag.durMs / speed);
    return;
  }
  const prevF = frames[idx];
  idx += 1;
  const prevRun = useGame.getState().run;
  // THE STREAM'S DROP (R-REPLAY-PLAYBACK-01): the card the recorded hand holds (or parked where it was let go) slides
  // home from where it is as the frame lands, the watch screen's own drop (`presentHeldDrop`). Before the render.
  const landed = frames[idx]!;
  if (streamOn && prevF?.kind === 'shop' && landed.kind === 'shop') {
    const act = frameAction(prevF, landed);
    if (act) presentHeldDrop([{ t: act.type, ...('uid' in act && typeof act.uid === 'string' ? { uid: act.uid } : {}) }], prevRun, landed.view);
  }
  renderFrame(idx);
  fireFrameSfx(prevF, frames[idx]!, prevRun, useGame.getState().run);
  if (streamOn && landed.kind === 'combat') streamFightShown(landed.wave, landed.tMs, frames[idx + 1]?.tMs ?? Number.POSITIVE_INFINITY);
  scheduleNext(myToken);
}

/** Arm the delay (or the arena-done wait) that advances past the CURRENT frame. */
function scheduleNext(myToken: number): void {
  clearPending();
  if (!playing || myToken !== token) return;
  const f = frames[idx];
  if (!f) return;
  if (f.kind === 'combat') {
    // A combat frame advances on the ARENA's done signal: Recruit bridges `replay.done` into the store's
    // `combatReplayDone` while `replaying` (the same bridge v1 used), and we advance one post-combat beat
    // after it fires — with a safety timeout so one stalled fight can't hang the whole replay.
    const onDone = (): void => {
      clearPending();
      // Honor the RECORDED fight-to-settle gap, not just a fixed beat: the live player watched this fight
      // (and its summary) for recordedGap ms; the viewer's arena may play faster or slower (their own
      // combat-speed setting drives it), so wait out whatever of the recorded gap remains, floored at the
      // old post-combat beat so a slower arena never yields a negative pause.
      const nextF = frames[idx + 1];
      const recordedGap = nextF ? Math.max(0, nextF.tMs - f.tMs) : 0;
      const elapsedSource = Math.max(0, performance.now() - combatShownAtReal) * speed;
      const full = Math.max(POST_COMBAT_BEAT_MS, recordedGap - elapsedSource);
      const waitMs = (skipWaits || show === 'fights' ? Math.min(SHORT_RESULT_MS, Math.max(full, SHORT_RESULT_MS)) : full) / speed;
      tail = { from: replayPlayheadMs(), at: performance.now(), wait: waitMs };
      timer = setTimeout(() => advance(myToken), waitMs);
    };
    if (useGame.getState().combatReplayDone) { onDone(); return; }
    unsubCombat = useGame.subscribe((st) => { if (st.combatReplayDone && myToken === token) onDone(); });
    timer = setTimeout(() => { if (myToken === token) { clearPending(); advance(myToken); } }, COMBAT_SAFETY_MS / Math.min(1, speed)); // a slowed fight honestly takes longer
  } else {
    const next = frames[idx + 1];
    if (!next) {
      // The LAST frame: let it display for one default beat before the terminal snap, so reaching (or
      // seeking to) the end shows the final world rather than instantly flipping the bar to "Final".
      timer = setTimeout(() => { if (myToken === token) finish(); }, DEFAULT_STEP_MS / speed);
      return;
    }
    // Recorded hovers replay at their literal in-step offsets (the panel closes with the next frame's
    // render, exactly as the live action closed it). Combat steps schedule none — inspect is a recruit-only
    // surface, so no trail event can fall inside a fight.
    // A step INTO a drag frame is armed SHORT by the drag's duration - the recorded delta CONTAINS the
    // drag (the player was dragging during that gap), and the ghost flight plays that remainder; step +
    // flight = the literal recorded delta, never delta-plus-durMs twice over. The ledger offset keeps a
    // resumed/re-armed step from re-firing hovers that already showed.
    // INTO A FIGHT WITH A RECORDED END OF TURN: hold the shop until End Turn was pressed, then play the beats.
    const eot = next.kind === 'combat' ? next.eot : undefined;
    if (eot && eotPhase !== 'idle') { awaitEot(myToken); return; }
    const stepDrag = !streamOn && next.kind === 'shop' ? playableDragPath(next.drag) : null;
    const stepEndMs = eot ? Math.min(next.tMs, Math.max(f.tMs, eot.atMs)) : next.tMs;
    const paced = paceStepMs(stepEndMs - f.tMs);
    const total = Math.max(0, paced - (stepDrag ? Math.min(stepDrag.durMs, paced) : 0));
    if (skipWaits && total - stepElapsedSourceMs > WAIT_OVER_MS) {
      stepElapsedSourceMs = total - WAIT_LEFT_MS;
      if (streamOn) seekStream(f.tMs + stepElapsedSourceMs);
    }
    const remaining = Math.max(0, total - stepElapsedSourceMs);
    scheduleInspects(myToken, f.tMs + stepElapsedSourceMs, next.tMs);
    stepArmedAtReal = performance.now();
    speedAtArm = speed;
    timer = setTimeout(() => (eot ? startEot(myToken) : advance(myToken)), remaining / speed);
  }
}

/** Hand the upcoming fight's recorded End of Turn to Recruit and wait for it (see `eotPhase`). */
function startEot(myToken: number): void {
  if (myToken !== token) return;
  const next = frames[idx + 1];
  const eot = next?.kind === 'combat' ? next.eot : undefined;
  if (!eot) { advance(myToken); return; }
  eotPhase = 'playing';
  eotKey += 1;
  markStepProgress();
  eotStartedAtReal = performance.now();
  // the step's shop part is spent; the beats run on Recruit's clock
  useGame.setState({ replayEotCue: { key: eotKey, eot, speed } });
  awaitEot(myToken);
}

/** Wait for Recruit to finish the cued End of Turn (or the safety net), then render the fight. Re-entered by a
 *  resume when the beats were still playing (or already done) at pause time. */
function awaitEot(myToken: number): void {
  clearPending();
  if (!playing || myToken !== token) return;
  const key = eotKey;
  const onDone = (): void => {
    clearPending();
    eotPhase = 'done';
    if (myToken === token && playing) advance(myToken);
  };
  if (eotPhase === 'done' || useGame.getState().replayEotDone === key) { onDone(); return; }
  unsubEot = useGame.subscribe((st) => { if (st.replayEotDone === key && myToken === token) onDone(); });
  timer = setTimeout(() => { if (myToken === token) onDone(); }, EOT_SAFETY_MS / Math.min(1, speed));
}

/**
 * Start playing a recorded run. Snapshots the pre-replay store slice (restored verbatim by `endReplay`),
 * flips the store into replay mode (input guards arm on `replaying`), renders frame 0 and starts the clock.
 * `expandFrames` runs ONCE here — delta frames become full views up front, so every later render and seek
 * is a plain array index.
 */
export function startReplay(replay: ReplayV2, meta?: { authorName?: string; authorId?: string | null }): void {
  const expanded = expandFrames(replay.frames);
  if (expanded.length === 0) return;
  if (snapshot) endReplay(); // a replay is already running — exit it cleanly first (restores its snapshot)
  const s = useGame.getState();
  const snap = {} as Record<SnapshotKey, unknown>;
  for (const k of SNAPSHOT_KEYS) snap[k] = s[k];
  snapshot = snap as unknown as Snapshot;
  frames = expanded;
  marks = roundMarks(expanded);
  stats = rollupRounds(expanded);
  timeline = buildReplayTimeline(expanded, marks, paceStepMs);
  show = 'all';
  result = { placement: replay.result?.placement ?? null, heroId: replay.heroId };
  inspectTrail = replay.inspectTrail ?? []; // absent on recordings made before the trail existed
  cursorTrail = replay.cursorTrail ?? [];   // likewise (2026-09-19)
  roundInfo = roundInfoOf(expanded, marks);
  idx = 0;
  speed = 1;
  setFxSlowRate(1);
  playing = true;
  token += 1;
  // The recorded spectator stream (2026-10-22): played through the watch screen's pipeline on this replay's clock.
  streamOn = startStreamPlayback(replay.stream, replayClockMs, () => speed, () => sounds);
  authorName = meta?.authorName ?? replay.author;
  // WHOSE REPLAY, for the friends presence (R-FRIENDS-ACTIVITY-01): no meta is a Rewatch of my own last game.
  const me = currentUserId();
  noteReplayAuthor({ name: authorName ?? null, id: meta?.authorId ?? null, own: !meta || (!!me && meta.authorId === me) });
  // A recording that doesn't reach back to round 1 advertises its RANGE, so the rail can say what it has
  // instead of letting the viewer infer that rounds were dropped. Derived from the marks rather than trusted
  // from the payload — a recording from before `firstRecordedWave` existed still labels correctly.
  const firstWave = marks[0]?.wave ?? 1;
  const lastWave = marks[marks.length - 1]?.wave ?? firstWave;
  partial = firstWave > 1 || replay.partial === true ? { firstWave, lastWave } : undefined;
  useGame.setState({
    replaying: true,
    combatReplayDone: false,
    // Close every launcher overlay so exiting the replay lands back where the viewer came from (the
    // snapshot restores the flags), and nothing floats above the playback.
    showTitle: false, heroChoices: null, inspect: null,
    showLeaderboard: false, showRankings: false, showRecentGames: false, showLiveGames: false, showCareer: false, careerOf: null, showCollection: false,
    // Bump the seek epoch on ENTRY too: rewatching your OWN run keeps the same seed+hero mount key, so
    // without this the recruit FX refs would diff the live run's sequence counters against frame 0's and
    // fire a stale burst.
    replaySeekEpoch: s.replaySeekEpoch + 1,
  });
  renderFrame(0);
  // The board waits for this game's pictures (gameArt.ts), so the recording's clock waits with it.
  const first = useGame.getState().run;
  if (gameArtReady(first)) scheduleNext(token);
  else { const mine = token; void whenGameArtReady(first).then(() => { if (mine === token && playing) scheduleNext(mine); }); }
  // Older recordings carry no stamped odds — estimate them in idle time, one round per slice, off the render path.
  cancelBackfill();
  replayEpoch += 1;
  scheduleOddsBackfill(replayEpoch, replay.seed, replay.mode);
}

export function pauseReplay(): void {
  if (!snapshot) return;
  const at = replayPlayheadMs();
  if (playing && frames[idx]?.kind === 'combat' && combatFrozenMs === null) combatFrozenMs = replayClockMs();
  playing = false;
  markStepProgress(); // bank the in-flight step so resume continues it rather than restarting it
  clearPending();
  // Pausing mid-ghost lands the ghost's frame NOW (and dissolves the ghost) — otherwise the paused world
  // would sit one frame behind the transport position and resume would skip the landing entirely.
  if (ghostLandPending) renderFrame(idx);
  else heldAt = at;
  tail = null;
  patchSession({ playing: false });
}

export function resumeReplay(): void {
  if (!snapshot || playing) return;
  const session = useGame.getState().replaySession;
  if (session?.ended) return; // finished — seek somewhere to rewind, exit to leave
  playing = true;
  if (heldAt !== null) { const from = Math.min(FIGHT_LEAD_MS, heldAt - (timeline?.segs[idx]?.start ?? 0)); lead = { from, at: performance.now(), rate: leadRate(from) }; }
  heldAt = null;
  // A fight paused mid-way resumes its clock where it was held.
  rebaseCombatClock(combatFrozenMs, speed);
  patchSession({ playing: true });
  scheduleNext(token);
}

/** Re-anchor a combat frame's clock so it reads `at` now and runs at `atSpeed` (a resume, a speed change). */
function rebaseCombatClock(at: number | null, atSpeed: number): void {
  const f = frames[idx];
  if (at === null || !f || f.kind !== 'combat') { combatFrozenMs = null; return; }
  combatShownAtReal = performance.now() - Math.max(0, at - f.tMs) / Math.max(0.01, atSpeed);
  combatFrozenMs = null;
}

export function setReplaySpeed(v: number): void {
  if (!snapshot) return;
  markStepProgress(); // bank at the OLD speed first - the ledger converts real elapsed to source elapsed
  const combatAt = frames[idx]?.kind === 'combat' && playing ? replayClockMs() : null;
  speed = clampReplaySpeed(v); // owner 2026-12-17: 0.25 to 5x (was 0.5)
  setFxSlowRate(speed);
  if (combatAt !== null) rebaseCombatClock(combatAt, speed); // a fight keeps its place on the clock
  patchSession({ speed });
  // Re-arm the current step at the new speed (a full step, not the remainder — a simplification that costs
  // at most one step of drift, invisible against the clamped pacing). A speed change mid-ghost lands the
  // ghost's frame first — `scheduleNext` arms the NEXT step, so the landing must not be skipped.
  if (ghostLandPending) renderFrame(idx);
  if (playing) scheduleNext(token);
}

/** Jump to a moment of the RECORDING's own clock (the timeline's clock is `seekReplayTo`). */
export function seekReplay(tMs: number): void {
  const seg = timeline?.segs[frameIndexAt(frames, tMs)];
  if (seg) seekReplayTo(seg.start + Math.max(0, Math.min(tMs - seg.tMs, seg.len - 1)));
}

/**
 * SEEK TO A ROUND'S PHASE (the rail's two cells, 2026-09-19): `'shop'` lands on the round's shop opening
 * (its `turnStart` frame — the first shop frame of the round); `'combat'` lands on its combat frame, and the
 * fight plays from its start (the arena treats a freshly rendered combat frame as unresolved). A round with no
 * frame of that phase (a partial recording's open final round) is a no-op.
 */
export function seekReplayPhase(wave: number, phase: 'shop' | 'combat'): void {
  const mark = marks.find((m) => m.wave === wave);
  if (!mark) return;
  const i = phase === 'shop' ? mark.shopIndex : mark.combatIndex;
  if (i !== undefined) seekReplayTo(frameStart(i));
}

/** Exit the replay and restore the snapshotted store slice — the viewer's real in-progress run, screen
 *  flags and combat bridges all return exactly as they were before `startReplay`. */
export function endReplay(): void {
  if (!snapshot) return;
  token += 1;
  clearPending();
  setFxSlowRate(1);
  const restore = snapshot;
  snapshot = null;
  frames = [];
  marks = [];
  stats = [];
  timeline = null;
  setScrubHush(false);
  inspectTrail = [];
  cursorTrail = [];
  stopStreamPlayback();
  streamOn = false;
  noteReplayAuthor(null);
  roundInfo = [];
  cancelBackfill();
  replayEpoch += 1;
  releaseGhostHold();
  partial = undefined;
  playing = false;
  ghostLandPending = false;
  ghostFlightStartedAtReal = null;
  eotPhase = 'idle';
  useGame.setState({
    ...restore,
    replaying: false,
    replaySession: null,
    replayDragGhost: null, // the ghost layer unmounts with the replay — never outlives it
    combatReplayDone: false,
    replayEotCue: null,
    replaySeekEpoch: 0, // back to the idle epoch — also remounts Recruit onto the restored run
  });
}

// DEV convenience: watch any ReplayV2 from the console (`__startReplay(replayObject)`), matching the killed
// driver's window handle. Stripped from production builds.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __startReplay?: typeof startReplay }).__startReplay = startReplay;
}
