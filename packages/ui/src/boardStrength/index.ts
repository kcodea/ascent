/**
 * The app's board-strength wiring (R-LOBBY-09, 2026-09-30): one background scorer for the session, the rank band
 * the player draws opponents from, and the frozen numbers a finished game records.
 */
import { STRENGTH_REF_LAST_ROUND, STRENGTH_REF_VERSION, loadStrengthReference, runLongEnough, type RunState, normalizePracticeRank, practiceStrengthBand, strengthBandForDivision, type LobbySeatOptions, type PlayerProfile, type PracticeConfig, type PracticeRank, type RunMode, type StrengthBand } from '@game/sim';
import { MID_GAME_ROUNDS, isMidGameRound, loadMidGameReference, midGameSeatBoards, midGameWinsOf, type BoardSnapshot, type MatchRoundStrength, type RunLobby } from '@game/sim';
import { perfMonitor } from '../perfMonitor';
import { simWorker } from '../simWorker/client';
import { createStrengthScorer, STRENGTH_SLICE_TIMEOUT_MS, type StrengthScorer } from './strengthScorer';

export { createStrengthScorer } from './strengthScorer';

/** The longest the end screen's "Calculating Score" lock (and the run-end record: Career row, rank, replay) waits for
 *  the run's scores: its boards and, since strength v2 (2026-11-16), its final board's carried rounds, at most 8 x 160
 *  fights. Owner 2026-11-16: Continue is greyed out while this runs; after 5 seconds it unlocks regardless. It must
 *  never stay locked. The BOARDS of a game still being scored then follow later (`STRENGTH_LATE_UPLOAD_WAIT_MS`). */
export const STRENGTH_RUN_END_WAIT_MS = 5000;

/**
 * Is this finished game SCORED IN FULL before it uploads (strength v2, owner 2026-11-16)? A lobby game (rated, or
 * unrated because no recorded player sat at the table: its boards go to the pool either way) that reached round 7,
 * the floor for a run to ever be an opponent. Its final board is then scored against every later reference round, and
 * the end screen holds Continue behind "Calculating Score" until that is done. Practice, the tutorial, Gauntlet,
 * Versus, a sandbox run and a game that ended before round 7 are never held.
 */
export function shouldScoreRunEnd(run: Pick<RunState, 'mode' | 'sandbox'>, boards: readonly { wave: number }[] | null | undefined): boolean {
  if (run.mode !== 'lobby' || run.sandbox || !boards?.length) return false;
  return runLongEnough(boards.reduce((m, b) => Math.max(m, b.wave), 0));
}

/** The run's final captured board (the first one of its highest round), or null. */
export function finalBoardOf<T extends { wave: number }>(boards: readonly T[] | null | undefined): T | null {
  let best: T | null = null;
  for (const b of boards ?? []) if (!best || b.wave > best.wave) best = b;
  return best;
}

/** What rides on the final board's row: its carried scores, ONLY when every round from its own + 1 to the last
 *  reference round is there (an incomplete map would make the run look complete to nobody: the SQL treats a run with
 *  a missing round as unscored either way, so send nothing). */
export function carriedUploadOf(lastWave: number, carried: ReadonlyMap<number, number>): { ref: string; rounds: Record<string, number> } | null {
  const rounds: Record<string, number> = {};
  for (let round = lastWave + 1; round <= STRENGTH_REF_LAST_ROUND; round++) {
    const raw = carried.get(round);
    if (typeof raw !== 'number') return null;
    rounds[String(round)] = raw;
  }
  return { ref: STRENGTH_REF_VERSION, rounds };
}

/**
 * Run `fn` as its own task as soon as the browser has had a turn. A MessageChannel, not `setTimeout(0)`: nested zero
 * timers are clamped to 4 ms, which idles the scorer for almost half of every 10 ms, and not requestAnimationFrame,
 * which stops in a hidden tab (the game would then upload unscored). Rendering still runs between tasks. Falls back
 * to a zero timer where there is no MessageChannel.
 */
export function rushSoon(fn: () => void): () => void {
  if (typeof MessageChannel !== 'function') { const t = setTimeout(fn, 0); return () => clearTimeout(t); }
  let cancelled = false;
  const ch = new MessageChannel();
  ch.port1.onmessage = () => { ch.port1.close(); if (!cancelled) fn(); };
  ch.port2.postMessage(0);
  return () => { cancelled = true; ch.port1.close(); };
}

/** How long a game's BOARDS wait for its scoring once Continue has unlocked (owner 2026-11-16: "Yes, finish
 *  scoring"). A device too slow to finish inside `STRENGTH_RUN_END_WAIT_MS` keeps scoring behind the unlocked screen
 *  and uploads its boards when done, so its game is scored like anyone else's. After this long they go up with what
 *  is ready (the run is then unscored). */
export const STRENGTH_LATE_UPLOAD_WAIT_MS = 60_000;

let scorer: StrengthScorer | null = null;

/** Is a fight playing? The store answers (it cannot be imported here: it imports this module). Only the main-thread
 *  fallback asks: while a fight plays it never works in a slice the browser had to force. */
let fightPlaying: () => boolean = () => false;
export function setStrengthHold(fn: () => boolean): void { fightPlaying = fn; }

/** The session scorer. Boards are scored in the sim worker (R-PERF-SIM-WORKER-01); the idle-slice path below is the
 *  fallback for where there is no worker (requestIdleCallback; a timer where there is none). */
export function boardStrengthScorer(): StrengthScorer {
  scorer ??= createStrengthScorer({
    loadReference: loadStrengthReference,
    requestSlice: (fn) => {
      if (typeof requestIdleCallback === 'function') {
        const id = requestIdleCallback((d) => fn(d), { timeout: STRENGTH_SLICE_TIMEOUT_MS });
        return () => cancelIdleCallback(id);
      }
      const t = setTimeout(() => fn(), 32);
      return () => clearTimeout(t);
    },
    requestRush: rushSoon,
    setTimer: (fn, ms) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); },
    measure: (label, fn) => perfMonitor.measure(label, fn),
    remote: { score: (board, atRound, onProgress) => simWorker().strength(board, atRound, onProgress) },
    hold: () => fightPlaying(),
  });
  return scorer;
}

// ── MID GAME STRENGTH (R-RESULTS-STRENGTH-MID-01, owner 2026-12-01) ──────────────────────────────────────────────
// Each seat's boards on rounds 7, 8 and 9 fight the 100 boards of the Mid Game set for their round, once each. That
// is 300 fights a seat, 2,400 for a full table, so it is scored in the background like every other strength fight
// (the sim worker; idle slices without one): your own boards as each is captured, the recorded opponents' boards
// from the first End Turn of the game (their recordings are known from the start). By the time a game ends the
// work is long done; the run-end record reads it and waits at most `MID_GAME_RUN_END_WAIT_MS` for a straggler.

/** The longest the run-end record waits for Mid Game scores still running (a game that ended on rounds 7 to 9, or one
 *  resumed from a save late). After it, a seat still unscored simply has no Mid Game Strength. */
export const MID_GAME_RUN_END_WAIT_MS = 4000;
/** Your own seat's id in the Mid Game books. */
export const MID_GAME_SELF = 's0';

let midScorer: StrengthScorer | null = null;

/** The session's Mid Game scorer: the same scorer as the board strength one, pointed at the Mid Game set. */
export function midGameScorer(): StrengthScorer {
  midScorer ??= createStrengthScorer({
    loadReference: loadMidGameReference,
    requestSlice: (fn) => {
      if (typeof requestIdleCallback === 'function') {
        const id = requestIdleCallback((d) => fn(d), { timeout: STRENGTH_SLICE_TIMEOUT_MS });
        return () => cancelIdleCallback(id);
      }
      const t = setTimeout(() => fn(), 32);
      return () => clearTimeout(t);
    },
    requestRush: rushSoon,
    setTimer: (fn, ms) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); },
    measure: (label, fn) => perfMonitor.measure(label, fn),
    remote: { score: (board, atRound, onProgress) => simWorker().strength(board, atRound, onProgress, 'mid') },
    hold: () => fightPlaying(),
  });
  return midScorer;
}
/** Tests: start from a clean scorer (optionally a given one). */
export function resetMidGameScoring(next: StrengthScorer | null = null): void { midScorer = next; midSeats.clear(); }

/** The scorer's key for one seat of one game (it keys work by a number: one board per round per key). */
export function midGameKey(runSeed: number, seatId: string): number {
  let h = 0x811c9dc5 | 0;
  const s = `mid|${runSeed}|${seatId}`;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h | 0;
}

/** The boards each seat of a game is scored from (round 7, 8, 9), by run seed then seat id. */
const midSeats = new Map<number, Map<string, Map<number, BoardSnapshot>>>();
const seatsOf = (runSeed: number): Map<string, Map<number, BoardSnapshot>> => {
  let m = midSeats.get(runSeed);
  if (!m) { m = new Map(); midSeats.set(runSeed, m); }
  return m;
};

/** Queue one board of a seat, if it is a round 7, 8 or 9 board (anything else is ignored). An empty board is noted
 *  and never fought: it scores 0. Safe to call again with the same board. */
export function queueMidGameBoard(runSeed: number, seatId: string, board: BoardSnapshot): void {
  if (!board || !isMidGameRound(board.wave)) return;
  const seats = seatsOf(runSeed);
  const boards = seats.get(seatId) ?? new Map<number, BoardSnapshot>();
  if (boards.has(board.wave)) return;
  boards.set(board.wave, board);
  seats.set(seatId, boards);
  midGameScorer().enqueue(midGameKey(runSeed, seatId), board);
}

/** Queue every recorded opponent's round 7, 8 and 9 boards (`midGameSeatBoards`). Once per game per session. */
export function queueMidGameOpponents(runSeed: number, lobby: RunLobby): void {
  const seats = seatsOf(runSeed);
  if (seats.has('#opponents')) return;
  seats.set('#opponents', new Map());
  for (const { seatId, boards } of midGameSeatBoards(lobby)) for (const b of boards) queueMidGameBoard(runSeed, seatId, b);
}

/** Every seat's round scores so far (fights won or tied out of 100), for `MatchDetailsInput.midRounds`. A round whose
 *  fights are not finished is absent, and the record then gives that seat no Mid Game Strength. */
export function midGameRoundsOf(runSeed: number): Record<string, MatchRoundStrength[]> {
  const out: Record<string, MatchRoundStrength[]> = {};
  const scorer = midGameScorer();
  for (const [seatId, boards] of midSeats.get(runSeed) ?? []) {
    if (seatId === '#opponents') continue;
    const scores = scorer.scores(midGameKey(runSeed, seatId));
    const rounds: MatchRoundStrength[] = [];
    for (const round of MID_GAME_ROUNDS) {
      const board = boards.get(round);
      if (!board) continue;
      const wins = board.minions?.length ? midGameWinsOf(scores.get(round), round) : 0;
      if (wins !== null) rounds.push({ round, value: wins });
    }
    if (rounds.length) out[seatId] = rounds;
  }
  return out;
}

/** Run a finished game's remaining Mid Game work now, and resolve when it is done or `maxWaitMs` has passed. */
export function midGameSettled(runSeed: number, maxWaitMs: number = MID_GAME_RUN_END_WAIT_MS): Promise<void> {
  const scorer = midGameScorer();
  const keys = [...(midSeats.get(runSeed)?.keys() ?? [])].filter((id) => id !== '#opponents').map((id) => midGameKey(runSeed, id));
  for (const k of keys) scorer.rush(k);
  return Promise.all(keys.map((k) => scorer.settled(k, maxWaitMs))).then(() => undefined);
}

/** Drop a finished game's Mid Game work and results. */
export function forgetMidGame(runSeed: number): void {
  const scorer = midGameScorer();
  for (const id of midSeats.get(runSeed)?.keys() ?? []) if (id !== '#opponents') scorer.forget(midGameKey(runSeed, id));
  midSeats.delete(runSeed);
}

/** The matchmaking band a RATED lobby draws from, by the player's medal (Platinum: none). */
export function lobbyBandFor(profile: Pick<PlayerProfile, 'rank'> | null | undefined): StrengthBand | null {
  const division = profile?.rank?.position?.divisionIndex;
  return typeof division === 'number' ? strengthBandForDivision(division) : null;
}

/** What the launch seams read off the store: the mode a hero picker is open for, its Practice setup, the profile. */
export interface LaunchBandState {
  pendingMode: RunMode;
  heroChoices: readonly string[] | null;
  practiceDraft: Pick<PracticeConfig, 'rank' | 'godMode'>;
  profile: Pick<PlayerProfile, 'rank'> | null | undefined;
}

/** The Practice game an open hero picker is about to start: its Opponent Rank (R-PRACTICE-RANK-01). Null when no such
 *  game is pending: no picker open, another mode, or God Mode (which ignores the Sandbox options and keeps the pool
 *  on hand). */
export function pendingPracticeRank(s: Pick<LaunchBandState, 'pendingMode' | 'heroChoices' | 'practiceDraft'>): PracticeRank | null {
  if (s.pendingMode !== 'practice' || !s.heroChoices || s.practiceDraft.godMode === true) return null;
  return normalizePracticeRank(s.practiceDraft.rank);
}

/** The band the opponent pool is sampled for NOW: the Opponent Rank of the Practice game about to start, else the
 *  band of the player's own medal (a rated lobby, and every moment nothing is being launched). */
export function poolBandFor(s: LaunchBandState): StrengthBand | null {
  const rank = pendingPracticeRank(s);
  return rank !== null ? practiceStrengthBand(rank) : lobbyBandFor(s.profile);
}

/** Seat selection for a table of `band`: runs this session fetched only for another rank are not candidates
 *  (`LobbySeatOptions.excludeRuns`, see `PoolLoader.foreignRuns`). */
export function seatExclusionsFor(band: StrengthBand | null, loader: { foreignRuns(band: StrengthBand | null): Set<string> } | null | undefined): Pick<LobbySeatOptions, 'excludeRuns'> {
  const foreign = loader?.foreignRuns(band);
  return foreign && foreign.size > 0 ? { excludeRuns: foreign } : {};
}
