/**
 * The app's board-strength wiring (R-LOBBY-09, 2026-09-30): one background scorer for the session, the rank band
 * the player draws opponents from, and the frozen numbers a finished game records.
 */
import type { SetId } from '@game/content';
import { STRENGTH_REF_LAST_ROUND, strengthRefVersionOf, loadStrengthReference, runLongEnough, type RunState, normalizePracticeRank, practiceStrengthBand, strengthBandForDivision, type LobbySeatOptions, type PlayerProfile, type PracticeConfig, type PracticeRank, type RunMode, type StrengthBand } from '@game/sim';
import {
  MID_GAME_ROUNDS, ROUND_SETS_LAST_ROUND, finalBoardRoundOf, finalBoardSeatBoards, isMidGameRound, knockedOutSeatBoards, loadRoundSets, midGameSeatBoards, midGameWinsOf, roundWinsOf, winsOfRaw,
  type BoardSnapshot, type MatchRoundStrength, type RunLobby,
} from '@game/sim';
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
export function carriedUploadOf(lastWave: number, carried: ReadonlyMap<number, number>, setId?: SetId): { ref: string; rounds: Record<string, number> } | null {
  const rounds: Record<string, number> = {};
  for (let round = lastWave + 1; round <= STRENGTH_REF_LAST_ROUND; round++) {
    const raw = carried.get(round);
    if (typeof raw !== 'number') return null;
    rounds[String(round)] = raw;
  }
  return { ref: strengthRefVersionOf(setId), rounds };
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

// ── ROUND SCORES: MID GAME STRENGTH AND FINAL BOARD STRENGTH (owner 2026-12-01) ─────────────────────────────────
// R-RESULTS-STRENGTH-MID-01, R-RESULTS-STRENGTH-FINAL-01. A board fights the 100 boards of its round's set once each
// and scores the fights it won or tied. Mid Game Strength reads each seat's round 7, 8 and 9 boards (300 fights a
// seat); Final Board Strength reads the one board the recap shows for a seat (100 fights, none when that board is
// already scored). All of it runs in the background like every other strength fight (the sim worker; idle slices
// without one): each of YOUR boards as it is captured (100 fights a round, so your final board is ready whenever the
// game ends), the recorded opponents' round 7 to 9 boards from the first End Turn of the game, and the other seats'
// final boards when the game ends (which board a seat shows is not known before). The run-end record waits at most
// `ROUND_SCORES_RUN_END_WAIT_MS` for what is still running.
//
// UNDER THE TEST RUNNER round scoring is OFF unless a test installs a scorer (`resetRoundScoring(scorer)`): every
// store test that ends a game would otherwise run hundreds of real fights on the main thread and hold its run-end
// record for seconds. `roundScores.test.ts` and `runEndMatch.test.ts` install one and pin the real behaviour.

/** The longest the run-end record waits for round scores still running. After it, a seat still unscored simply has
 *  no number. */
export const ROUND_SCORES_RUN_END_WAIT_MS = 4000;
/** Your own seat's id in the books. */
export const MID_GAME_SELF = 's0';

let rounds: StrengthScorer | null = null;
/** Is round scoring on? Always in the app; under the test runner only once a test has installed a scorer. */
const ON_BY_DEFAULT = !import.meta.env.VITEST;
let roundsOn = ON_BY_DEFAULT;

/** The session's round scorer: the same scorer as the board strength one, pointed at the round sets. */
export function roundScorer(): StrengthScorer {
  rounds ??= createStrengthScorer({
    loadReference: loadRoundSets,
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
    remote: { score: (board, atRound, onProgress) => simWorker().strength(board, atRound, onProgress, 'rounds') },
    hold: () => fightPlaying(),
  });
  return rounds;
}
/** Tests: start from a clean scorer (optionally a given one). */
export function resetRoundScoring(next: StrengthScorer | null = null): void { rounds = next; books.clear(); roundsOn = next ? true : ON_BY_DEFAULT; }

/** The scorer's key for one seat of one game (it keys work by a number: one board per round per key). */
export function roundScoreKey(runSeed: number, seatId: string): number {
  let h = 0x811c9dc5 | 0;
  const s = `round|${runSeed}|${seatId}`;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h | 0;
}

/** What one game has queued: each seat's round 7 to 9 boards, each seat's final board, and whether the recorded
 *  opponents' mid game boards were queued. */
interface RoundBook {
  mid: Map<string, Map<number, BoardSnapshot>>;
  final: Map<string, { round: number; wave: number; empty: boolean }>;
  opponents: boolean;
}
const books = new Map<number, RoundBook>();
const bookOf = (runSeed: number): RoundBook => {
  let b = books.get(runSeed);
  if (!b) { b = { mid: new Map(), final: new Map(), opponents: false }; books.set(runSeed, b); }
  return b;
};
const seatIdsOf = (b: RoundBook | undefined): string[] => (b ? [...new Set([...b.mid.keys(), ...b.final.keys()])] : []);

/** Queue one board of a seat, if it is a round 7, 8 or 9 board (anything else is ignored). An empty board is noted
 *  and never fought: it scores 0. Safe to call again with the same board. */
export function queueMidGameBoard(runSeed: number, seatId: string, board: BoardSnapshot): void {
  if (!roundsOn || !board || !isMidGameRound(board.wave)) return;
  const book = bookOf(runSeed);
  const boards = book.mid.get(seatId) ?? new Map<number, BoardSnapshot>();
  if (boards.has(board.wave)) return;
  boards.set(board.wave, board);
  book.mid.set(seatId, boards);
  roundScorer().enqueue(roundScoreKey(runSeed, seatId), board);
}

/**
 * Queue one of YOUR boards as it is captured: any round that has a set (1..15) is fought now, so whichever round the
 * game ends on, your final board is already scored (and rounds 7, 8 and 9 are your Mid Game rounds). A round past 15
 * is ignored, and a board already queued is skipped.
 */
export function queueOwnBoard(runSeed: number, board: BoardSnapshot): void {
  if (!roundsOn || !board || typeof board.wave !== 'number' || !(board.wave >= 1 && board.wave <= ROUND_SETS_LAST_ROUND)) return;
  roundScorer().enqueue(roundScoreKey(runSeed, MID_GAME_SELF), board);
  queueMidGameBoard(runSeed, MID_GAME_SELF, board);
}

/** Queue every recorded opponent's round 7, 8 and 9 boards (`midGameSeatBoards`). Once per game per session. */
export function queueMidGameOpponents(runSeed: number, lobby: RunLobby): void {
  if (!roundsOn) return;
  const book = bookOf(runSeed);
  if (book.opponents) return;
  book.opponents = true;
  for (const { seatId, boards } of midGameSeatBoards(lobby)) for (const b of boards) queueMidGameBoard(runSeed, seatId, b);
}

/** Every seat's Mid Game round scores so far (fights won or tied out of 100), for `MatchDetailsInput.midRounds`. A
 *  round whose fights are not finished is absent, and the record then gives that seat no Mid Game Strength. */
export function midGameRoundsOf(runSeed: number): Record<string, MatchRoundStrength[]> {
  const out: Record<string, MatchRoundStrength[]> = {};
  const scorer = roundScorer();
  for (const [seatId, boards] of books.get(runSeed)?.mid ?? []) {
    const scores = scorer.scores(roundScoreKey(runSeed, seatId));
    const got: MatchRoundStrength[] = [];
    for (const round of MID_GAME_ROUNDS) {
      const board = boards.get(round);
      if (!board) continue;
      const wins = board.minions?.length ? midGameWinsOf(scores.get(round), round) : 0;
      if (wins !== null) got.push({ round, value: wins });
    }
    if (got.length) out[seatId] = got;
  }
  return out;
}

/**
 * Queue one seat's FINAL BOARD: `board` as it was fielded in `round` (1..15). A board of that very round is one
 * ordinary job (and none at all when it is a round 7 to 9 board the seat already has queued); a board repeated past
 * its recording's end is scored in `round`, as the table met it. An empty board scores 0 with no fight. The first
 * board queued for a seat stands.
 */
export function queueFinalBoard(runSeed: number, seatId: string, board: BoardSnapshot, round: number): void {
  if (!roundsOn || !board || typeof board.wave !== 'number' || !(round >= 1 && round <= ROUND_SETS_LAST_ROUND) || board.wave > round) return;
  const book = bookOf(runSeed);
  if (book.final.has(seatId)) return;
  const empty = !board.minions?.length;
  book.final.set(seatId, { round, wave: board.wave, empty });
  if (empty) return;
  const key = roundScoreKey(runSeed, seatId);
  if (board.wave === round) roundScorer().enqueue(key, board);
  else roundScorer().enqueueAt(key, board, round);
}

/**
 * Queue every seat's final board when a game ends: yours from the boards you captured (the board of your last round,
 * or your round 15 board when you went past round 15), everyone else's from `finalBoardSeatBoards`. Call it OFF the
 * interaction path: reading a generated seat's board can cost a driver rebuild.
 */
export function queueFinalBoards(runSeed: number, lobby: RunLobby | null | undefined, ownBoards: readonly BoardSnapshot[] | null | undefined): void {
  if (!roundsOn) return;
  const last = finalBoardOf(ownBoards);
  if (last) {
    const round = finalBoardRoundOf(last.wave);
    const own = (ownBoards ?? []).find((b) => b.wave === round);
    if (own) queueFinalBoard(runSeed, MID_GAME_SELF, own, round);
  }
  if (lobby) for (const { seatId, board, round } of finalBoardSeatBoards(lobby, new Set(books.get(runSeed)?.final.keys() ?? []))) queueFinalBoard(runSeed, seatId, board, round);
}

/**
 * Queue the final board of every seat knocked out so far (R-PERF-RUN-END-RECORD-01). A knocked-out seat's final board
 * never changes again (`knockedOutSeatBoards`), so it is scored in the background from the round it falls, and the
 * game end has only the seats still standing left to score: the run-end record waits for that. A seat already queued
 * is skipped. Call it OFF the interaction path (idle time): reading a seat's board can cost a driver rebuild.
 */
export function queueKnockedOutFinalBoards(runSeed: number, lobby: RunLobby | null | undefined): void {
  if (!roundsOn || !lobby) return;
  const queued = new Set(books.get(runSeed)?.final.keys() ?? []);
  if (!lobby.seats.some((seat, i) => i > 0 && seat.eliminatedRound !== undefined && !queued.has(seat.id))) return;
  for (const { seatId, board, round } of knockedOutSeatBoards(lobby, queued)) queueFinalBoard(runSeed, seatId, board, round);
}

/** Every seat's final board score so far, for `MatchDetailsInput.finalWins`. A board still being fought is absent. */
export function finalWinsOf(runSeed: number): Record<string, MatchRoundStrength> {
  const out: Record<string, MatchRoundStrength> = {};
  const scorer = roundScorer();
  for (const [seatId, f] of books.get(runSeed)?.final ?? []) {
    const key = roundScoreKey(runSeed, seatId);
    const wins = f.empty ? 0
      : f.wave === f.round ? roundWinsOf(scorer.scores(key).get(f.round), f.round)
        : winsOfRaw(scorer.carried(key).get(f.round) ?? Number.NaN);
    if (wins !== null) out[seatId] = { round: f.round, value: wins };
  }
  return out;
}

/**
 * YOUR OWN boards' round scores so far, by round (fights won or tied out of 100), for the upload (R-LOBBY-23): the
 * server derives your recorded game's Mid Game and Final Board Strength from them. Only boards that were fought are
 * here: an empty board has no entry (the server reads it as 0), and neither has a board still in the queue.
 */
export function ownRoundWinsOf(runSeed: number): Map<number, number> {
  const out = new Map<number, number>();
  if (!roundsOn) return out;
  for (const [round, score] of roundScorer().scores(roundScoreKey(runSeed, MID_GAME_SELF))) {
    const wins = roundWinsOf(score, round);
    if (wins !== null) out.set(round, wins);
  }
  return out;
}

/** Run a finished game's remaining round scoring now, and resolve when it is done or `maxWaitMs` has passed. */
export function roundScoresSettled(runSeed: number, maxWaitMs: number = ROUND_SCORES_RUN_END_WAIT_MS): Promise<void> {
  if (!roundsOn || !books.has(runSeed)) return Promise.resolve();
  const scorer = roundScorer();
  const keys = seatIdsOf(books.get(runSeed)).map((id) => roundScoreKey(runSeed, id));
  for (const k of keys) scorer.rush(k);
  return Promise.all(keys.map((k) => scorer.settled(k, maxWaitMs))).then(() => undefined);
}

/** Drop a finished game's round scoring and results. */
export function forgetRoundScores(runSeed: number): void {
  if (!books.has(runSeed)) return;
  const scorer = roundScorer();
  // Your own key is dropped too: your boards are queued at capture, before any book entry names your seat.
  for (const id of new Set([...seatIdsOf(books.get(runSeed)), MID_GAME_SELF])) scorer.forget(roundScoreKey(runSeed, id));
  books.delete(runSeed);
}

/** The matchmaking band a RATED lobby draws from, by the player's medal (Ascendant: none). */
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
