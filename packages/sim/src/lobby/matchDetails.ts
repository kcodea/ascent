import type { BoardMinion, Keyword, MinionBuff, Tribe } from '@game/core';
import type { SetId } from '@game/content';
import { parseCosmeticSnapshot, type RunCosmeticSnapshot } from '@game/progression';
import type { BoardSnapshot } from '../snapshot';
import { driverFor, type LobbySeatState, type RunLobby } from './runLobby';
import type { PreparedBoard } from './types';
import { MID_GAME_LAST_ROUND, MID_GAME_ROUNDS, ROUND_SETS_LAST_ROUND, boardPctAtRound, finalBoardRoundOf, midGameStrengthOf, type StrengthHistogram } from './boardStrength';
import { ANCIENT_IDS, type AncientId } from '../ancients';
import { parseRuneLiveState, runeLiveStateOfSnapshot, type RuneLiveState } from '../runeLiveState';

/**
 * MATCH DETAILS (owner ask 2026-09-28; a player's Discord request: "i placed 6th but wanted to see what everyone
 * else looked like at the time of my loss").
 *
 * A compact, serializable record of the WHOLE table at the moment YOUR game ended: every seat's name, hero,
 * placement (or that it was still standing), health, and the board it had then. The end screen shows it, and the
 * same object rides into the run's saved record (the ranked `run_history.entry.match`, the practice
 * `practice_games.replay.match`) so the Career's match history can show it again on any device.
 *
 * THE BOARDS ARE RECORDED, NEVER RECOMPUTED. Each board is exactly what the lobby itself fielded for that seat
 * (`driver.prepare(round) ?? driver.finalBoard()`, the same call `settleRunLobbyRound` and `ghostFor` make), and it
 * is captured ONCE at run end and then stored. Reading it back later never touches a driver, a pool or `simulate`.
 *
 * WHICH ROUND ("the moment your game ended"): your elimination round, or the last round played when you won (or
 * when Practice's curtain fell). A seat still standing then shows its board from that round; a seat knocked out
 * EARLIER shows the board it was knocked out with (the same board the lobby raises as its ghost).
 *
 * Additive and optional everywhere it is stored: an older record simply has no `match`, and the UI says so.
 */

/** Bump only on a BREAKING shape change; `parseMatchDetails` drops anything it cannot read. */
export const MATCH_DETAILS_VERSION = 1;

/** Hard cap on the serialized record (bytes of JSON). A full 8-seat table measures ~5-9 KB without buffs; the capped
 *  buff breakdown (R-MATCH-BUFFS-01) adds up to ~15 KB more on a late-game table. Past the cap, other seats' buffs go
 *  first, then the card text (the card still renders its printed text), then your own buffs, then boards are trimmed.
 *  A client-side budget: `run_history.entry` has no server size check. */
export const MATCH_DETAILS_MAX_BYTES = 24_000;

/** Longest baked card text kept per minion. Live scaling text is short; anything longer is junk. */
const TEXT_CAP = 280;
const BOARD_CAP = 7;
const SEAT_CAP = 8;
const RUNE_CAP = 12;

/** Most buff rows a stored card keeps (R-MATCH-BUFFS-01). Past this, the biggest {@link BUFF_ROW_CAP} - 1 rows stay and
 *  the rest fold into ONE {@link MORE_BUFFS_SOURCE} row, so the panel still adds up to the card's stats. */
export const BUFF_ROW_CAP = 5;
/** The `source` of the folded "N more" row on a stored card; its `count` is how many sources it folds. */
export const MORE_BUFFS_SOURCE = '__more__';
/** Longest buff source label kept (they are card / rune / hero names). */
const BUFF_SOURCE_CAP = 48;

/** How big a buff row reads: its total stat swing. Ties keep their recorded order. */
const buffSize = (b: MinionBuff): number => Math.abs(b.attack) + Math.abs(b.health);

/**
 * A card's buff breakdown, made small enough to store (R-MATCH-BUFFS-01, owner 2026-10-31): sorted biggest first, so
 * when the list is cut the player still sees the buffs that matter most, and capped at {@link BUFF_ROW_CAP} rows with
 * the remainder summed into one "N more" row.
 */
export function compactBuffs(buffs: readonly MinionBuff[] | undefined): MinionBuff[] | undefined {
  if (!buffs || buffs.length === 0) return undefined;
  const rows = buffs
    .filter((b) => b && typeof b.source === 'string' && Number.isFinite(b.attack) && Number.isFinite(b.health))
    .map((b) => ({ source: b.source.slice(0, BUFF_SOURCE_CAP), attack: b.attack, health: b.health, count: Number.isFinite(b.count) ? b.count : 1 }))
    .map((b, i) => ({ b, i }))
    .sort((x, y) => buffSize(y.b) - buffSize(x.b) || x.i - y.i)
    .map((x) => x.b);
  if (rows.length === 0) return undefined;
  if (rows.length <= BUFF_ROW_CAP) return rows;
  const kept = rows.slice(0, BUFF_ROW_CAP - 1);
  const rest = rows.slice(BUFF_ROW_CAP - 1);
  kept.push({
    source: MORE_BUFFS_SOURCE,
    attack: rest.reduce((n, b) => n + b.attack, 0),
    health: rest.reduce((n, b) => n + b.health, 0),
    count: rest.length,
  });
  return kept;
}
const ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

/** One seat's board at the recorded moment: the fields a card needs to render, nothing the engine needs. */
export interface MatchBoard {
  /** The lobby round this board is from. */
  round: number;
  tier: number;
  minions: BoardMinion[];
  /** The seat's OWNED rune ids at that moment, in acquisition order (a duplicate rune legitimately repeats). Read off
   *  the board snapshot (`BoardSnapshot.runes`), capped. Absent = none owned, or a record from before runes rode it
   *  (2026-09-28); authored practice bots own none. */
  runes?: string[];
  /** The grown value of its self-improving runes at that moment (R-RUNE-LIVE-TEXT-01), so the rune hover prints the
   *  run's FINAL number. Absent on a record from before 2026-10-16, which then prints the base. */
  runeLive?: RuneLiveState;
}

export interface MatchSeat {
  /** Lobby seat id (`s0` is the player whose record this is). */
  id: string;
  /** Display name. For your own seat this is your handle at the time, not "You". */
  name: string;
  heroId: string;
  /** Present only on the record owner's own seat. */
  self?: true;
  /** The record owner's equipped title at the time (only known for your own seat). */
  titleId?: string;
  /** The seat's run key in the fight ledger (`author|heroId|seed`), for seats that ARE a real player's run: a
   *  recorded snapshot seat, and your own seat in a ranked game. What the Hall of Champions crown is looked up by.
   *  Absent for generated / bot seats and for your own practice seat (practice writes no ledger). */
  runKey?: string;
  /** A seat that presents as a bot (Practice's bot table). Generated `hybrid` seats are not tagged. */
  bot?: true;
  /** Final placement, when known at the recorded moment. Absent = still standing then. */
  placement?: number;
  eliminatedRound?: number;
  /** Resolve + Armor at the recorded moment (0 once knocked out). */
  health: number;
  armor: number;
  board: MatchBoard | null;
  /** The skins this seat's owner wore (display only; filtered through the opponent toggle by the UI). */
  cosmetics?: RunCosmeticSnapshot;
  /** BOARD STRENGTH (R-LOBBY-09, 2026-09-30): the run's strength percentile (1-100) as it stood when the game ended.
   *  An opponent seat carries its run's pool strength; your own seat the average of your rounds. Absent = not
   *  scored (generated seats, older records, a score that was not ready): the UI then shows nothing. */
  strength?: number;
  /** The strength of each round's board, in round order: your own seat's rounds, and a recorded opponent's rounds
   *  1..the round it was shown at. Absent for generated seats and unscored boards. */
  roundStrength?: MatchRoundStrength[];
  /** MID GAME STRENGTH (R-RESULTS-STRENGTH-MID-01, owner 2026-12-01), 0-100: each of the seat's boards on rounds 7, 8
   *  and 9 fought the 100 random boards of the Mid Game set for its round once; this is the fights won or tied,
   *  averaged over the three rounds (`midGameStrengthOf` over `midRounds`). A win count, not a rank. Your seat reads
   *  your own boards; a recorded opponent reads the boards its RECORDING fielded on those rounds, whatever round you
   *  last saw it, so like `strength` (Run Strength) it describes the recorded game. All three rounds are needed.
   *  Absent = the run did not reach round 9 (see `midShort`), a board was not scored in time, or the seat is generated. */
  midStrength?: number;
  /** The three round scores behind `midStrength`, in round order (7, 8, 9): fights won or tied out of 100. */
  midRounds?: number[];
  /** FINAL BOARD STRENGTH (R-RESULTS-STRENGTH-FINAL-01, owner 2026-12-01), 0-100: the board the recap SHOWS for this
   *  seat fought the 100 random boards of the round it was fielded in, once each; this is the fights it won or tied.
   *  A count of fights, not a rank. `finalRound` is the round whose board and whose 100 it was: the round shown
   *  (`board.round`), or 15 for a game that went past round 15 (then it is the seat's ROUND 15 board, not the one
   *  shown). Absent = not scored in time, no scorable board, or a record from before 2026-12-01. Always with `finalRound`. */
  finalStrength?: number;
  finalRound?: number;
  /** The seat's run ENDED BEFORE ROUND 9, so it has no Mid Game Strength and the recap shows the number greyed out
   *  (owner 2026-12-01: "a run that does not reach round 9 should not get a mid game strength. it should show as greyed
   *  out instead"). Only on a scored seat (one with a Run Strength or per-round strength), never beside `midStrength`.
   *  Your seat: your game ended before round 9. A recorded opponent: its RECORDING ended before round 9. */
  midShort?: true;
  /** The seat's picked ANCIENT (R-ANCIENTS-RELEASE-04): its id, the hero whose pairing it was, and the wave it was
   *  picked. Your own seat reads your run; another seat reads the board it fielded (`BoardSnapshot.ancient`). Absent =
   *  none picked, or a record from before 2026-11-16. */
  ancient?: MatchAncient;
}

/** A picked Ancient as a match record stores it. */
export interface MatchAncient { id: AncientId; heroId: string; wave?: number }

/** One round's board strength (a percentile, 1-100). */
export interface MatchRoundStrength { round: number; value: number }

export interface MatchDetails {
  v: 1;
  /** The round your game ended on. */
  endRound: number;
  /** Your finish (1 = won). */
  placement: number;
  /** Did your seat get knocked out (false = you won, or Practice ended the game)? */
  eliminated: boolean;
  /** Who you fought in `endRound`, when that fight knocked you out. */
  knockedOutBy?: string;
  /** Every seat, already in scoreboard order. */
  seats: MatchSeat[];
}

export interface MatchDetailsInput {
  /** Your display name (the seat's own label is "You"). */
  name: string;
  /** Your placement as the end screen shows it. */
  placement: number;
  /** Your board at the end (the end-state board the Career and the leaderboard show). */
  selfBoard: Pick<BoardSnapshot, 'minions' | 'tier' | 'runes' | 'wildHuntGrown' | 'questMods'> & Partial<Pick<BoardSnapshot, 'ancient'>> | null;
  selfCosmetics?: RunCosmeticSnapshot | null;
  titleId?: string | null;
  /** Your own run's ledger key (ranked only; see `MatchSeat.runKey`). */
  selfRunKey?: string | null;
  /** Your board strength, when it was scored by the time the record is built (see `MatchSeat.strength`). */
  selfStrength?: { value: number | null; rounds: readonly MatchRoundStrength[] } | null;
  /** The reference histogram recorded opponents' boards are ranked in, for their per-round strip. Without it (or on
   *  a ref mismatch) an opponent has no strip. */
  strengthHistogram?: StrengthHistogram | null | ((setId: SetId | undefined) => StrengthHistogram | null);
  /** MID GAME round scores by seat id (yours included): the fights won or tied out of 100 on rounds 7, 8 and 9, as
   *  the app's background scorer has them when the record is built (`midGameSeatBoards` names the boards to score).
   *  A seat missing here, or missing a round, gets no Mid Game Strength. */
  midRounds?: Readonly<Record<string, readonly MatchRoundStrength[]>> | null;
  /** FINAL BOARD scores by seat id (yours included): `round` the board was scored in and `value` the fights it won
   *  or tied out of 100 (`finalBoardSeatBoards` names the boards and rounds). An entry for another round than the
   *  seat's `finalBoardRoundOf` is refused. */
  finalWins?: Readonly<Record<string, MatchRoundStrength>> | null;
  /** Your picked Ancient (`ancientSnapshotOf(run)`); falls back to `selfBoard.ancient`. */
  selfAncient?: MatchAncient | null;
}

/** A stored / captured Ancient read back: a known id and a hero id, else undefined (a record from another build). */
export function parseMatchAncient(v: unknown): MatchAncient | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== 'string' || !(ANCIENT_IDS as readonly string[]).includes(o.id)) return undefined;
  if (typeof o.heroId !== 'string' || !o.heroId || o.heroId.length > 40) return undefined;
  const wave = typeof o.wave === 'number' && Number.isFinite(o.wave) && o.wave > 0 ? Math.floor(o.wave) : undefined;
  return { id: o.id as AncientId, heroId: o.heroId, ...(wave ? { wave } : {}) };
}

/** Fights won or tied out of 100 (Mid Game Strength and its round scores): a whole 0..100. 0 is a real score. */
const winsOf = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v) : undefined;
const pctOf = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 100 ? Math.round(v) : undefined;
const roundsOf = (v: unknown): MatchRoundStrength[] =>
  Array.isArray(v)
    ? v.map((r) => (r && typeof r === 'object' ? { round: (r as MatchRoundStrength).round, value: pctOf((r as MatchRoundStrength).value) } : null))
      .filter((r): r is MatchRoundStrength => !!r && typeof r.round === 'number' && Number.isFinite(r.round) && r.value !== undefined)
      .slice(0, 80)
    : [];

/** The round your game ended on: your knockout round, else the last settled round. */
export function matchEndRound(lobby: Pick<RunLobby, 'seats' | 'round'>): number {
  const me = lobby.seats[0];
  return me?.eliminatedRound ?? Math.max(1, lobby.round - 1);
}

/** Which round's board a seat shows: its knockout round if that came first, else your end round. */
export function seatBoardRound(seat: Pick<LobbySeatState, 'alive' | 'eliminatedRound'>, endRound: number): number {
  return seat.eliminatedRound !== undefined && seat.eliminatedRound < endRound ? seat.eliminatedRound : endRound;
}

/** Keep only what a card renders (`storedCardView`), capping text, plus the inspect breakdown (`buffs`) sorted and
 *  capped by {@link compactBuffs} when `keepBuffs` (R-MATCH-BUFFS-01). */
function compactMinion(m: BoardMinion, keepText: boolean, keepBuffs: boolean): BoardMinion {
  const out: BoardMinion = { cardId: m.cardId, attack: m.attack, health: m.health };
  if (m.golden) out.golden = true;
  if (m.keywords && m.keywords.length) out.keywords = [...m.keywords] as Keyword[];
  if (m.name) out.name = m.name;
  if (m.tribe) out.tribe = m.tribe;
  if (m.addedTribes && m.addedTribes.length) out.addedTribes = [...m.addedTribes] as Tribe[];
  if (keepText) {
    if (typeof m.text === 'string' && m.text) out.text = m.text.slice(0, TEXT_CAP);
    if (typeof m.goldenText === 'string' && m.goldenText) out.goldenText = m.goldenText.slice(0, TEXT_CAP);
  }
  if (keepBuffs) {
    const buffs = compactBuffs(m.buffs);
    if (buffs) out.buffs = buffs;
  }
  return out;
}

function runesOf(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string' && ID_RE.test(id)).slice(0, RUNE_CAP) : [];
}

function boardOf(minions: readonly BoardMinion[], tier: number, round: number, keepText: boolean, keepBuffs: boolean, runes?: readonly string[], snap?: Pick<BoardSnapshot, 'wildHuntGrown' | 'questMods'> | null): MatchBoard {
  const out: MatchBoard = { round, tier, minions: minions.slice(0, BOARD_CAP).map((m) => compactMinion(m, keepText, keepBuffs)) };
  const r = runesOf(runes);
  if (r.length) out.runes = r;
  if (r.length && snap) {
    const live = runeLiveStateOfSnapshot(snap);
    if (Object.keys(live).length) out.runeLive = live;
  }
  return out;
}

/** The board the lobby fielded for `seat` in `round` (the lobby's own call; recorded seats are pure lookups). */
function fieldedBoard(lobby: RunLobby, seat: LobbySeatState, round: number): PreparedBoard | null {
  const d = driverFor(seat, lobby.setId);
  try {
    return d?.prepare(round) ?? d?.finalBoard?.() ?? null;
  } catch {
    return null; // a seat that cannot be read back degrades to "no board", never breaks the end screen
  }
}

/**
 * A recorded opponent's board strength for each round it shared with you (1..`round`), ranked in `hist`. Only a seat
 * driven by a real recording is read (a generated seat has no scored boards, and rebuilding its driver per round is
 * costly); a round with no scored board is simply absent. Read-only: `prepare` on a recording is a pure lookup.
 */
function opponentRoundStrength(lobby: RunLobby, seat: LobbySeatState, round: number, hist: NonNullable<MatchDetailsInput['strengthHistogram']>): MatchRoundStrength[] {
  if (seat.kind !== 'snapshot' || !driverFor(seat, lobby.setId)?.realPlayer) return [];
  const out: MatchRoundStrength[] = [];
  for (let r = 1; r <= round; r++) {
    const snap = fieldedBoard(lobby, seat, r)?.snapshot;
    const h = snap ? (typeof hist === 'function' ? hist(snap.setId) : hist) : null;
    const pct = snap && h ? pctOf(boardPctAtRound(snap, r, h)) : undefined;
    if (pct !== undefined) out.push({ round: r, value: pct });
  }
  return out;
}

/**
 * The boards MID GAME STRENGTH is scored from (R-RESULTS-STRENGTH-MID-01): for every recorded opponent whose
 * RECORDING reached round 9, the board it fielded on each of rounds 7, 8 and 9. Only a board recorded FOR that round
 * counts: past the recording's end the lobby repeats the final board, and that stand-in is never scored (Run
 * Strength counts real rounds only too). A generated seat, a seat whose recording ended before round 9 and a seat
 * with a hole on one of the three rounds are left out. An empty board is listed (it scores 0 with no fight).
 * Read-only: `prepare` on a recording is a pure lookup. The app queues these in its background scorer.
 */
export function midGameSeatBoards(lobby: RunLobby): { seatId: string; boards: BoardSnapshot[] }[] {
  const out: { seatId: string; boards: BoardSnapshot[] }[] = [];
  for (const seat of lobby.seats.slice(1, SEAT_CAP)) {
    if (seat.kind !== 'snapshot') continue;
    let d: ReturnType<typeof driverFor>;
    try { d = driverFor(seat, lobby.setId); } catch { continue; }
    if (!d?.realPlayer) continue;
    const boards: BoardSnapshot[] = [];
    for (const r of MID_GAME_ROUNDS) {
      let snap: BoardSnapshot | undefined;
      try { snap = d.prepare(r)?.snapshot; } catch { snap = undefined; }
      if (snap && snap.wave === r) boards.push(snap);
    }
    if (boards.length === MID_GAME_ROUNDS.length) out.push({ seatId: seat.id, boards });
  }
  return out;
}

/**
 * The board FINAL BOARD STRENGTH is scored from, for every seat but yours (R-RESULTS-STRENGTH-FINAL-01): the board
 * the recap shows, in the round it was fielded (`seatBoardRound`), or the board the seat fielded in round 15 when
 * that round is past 15 (`finalBoardRoundOf`). `round` is the round to score it in: a board repeated past its
 * recording's end has an earlier `wave` and is scored as the table met it, in `round`. Every kind of seat is
 * listed when it fielded a board from a snapshot. Call it OFF the interaction path, like `buildMatchDetails`: a
 * generated seat's driver may need a rebuild. Seats in `skip` are left out (their board is already queued).
 */
export function finalBoardSeatBoards(lobby: RunLobby, skip: ReadonlySet<string> = new Set()): { seatId: string; board: BoardSnapshot; round: number }[] {
  const endRound = matchEndRound(lobby);
  const out: { seatId: string; board: BoardSnapshot; round: number }[] = [];
  for (const seat of lobby.seats.slice(1, SEAT_CAP)) {
    if (skip.has(seat.id)) continue; // already queued (a seat knocked out earlier: `knockedOutSeatBoards`)
    const round = finalBoardRoundOf(seatBoardRound(seat, endRound));
    const snap = fieldedBoard(lobby, seat, round)?.snapshot;
    if (snap && Array.isArray(snap.minions) && typeof snap.wave === 'number' && snap.wave <= round) out.push({ seatId: seat.id, board: snap, round });
  }
  return out;
}

/**
 * `finalBoardSeatBoards`, for the seats ALREADY KNOCKED OUT only, minus the ones in `skip` (R-PERF-RUN-END-RECORD-01).
 * A knocked-out seat's final board never changes again: it shows its knockout round's board, since your end round can
 * never come before it (`seatBoardRound`). So its Final Board Strength can be queued the round it falls, and the game
 * end is left with only the seats still standing to score, which is what the run-end record waits for.
 */
export function knockedOutSeatBoards(lobby: RunLobby, skip: ReadonlySet<string> = new Set()): { seatId: string; board: BoardSnapshot; round: number }[] {
  const out: { seatId: string; board: BoardSnapshot; round: number }[] = [];
  for (const seat of lobby.seats.slice(1, SEAT_CAP)) {
    if (seat.eliminatedRound === undefined || skip.has(seat.id)) continue;
    const round = finalBoardRoundOf(seat.eliminatedRound);
    const snap = fieldedBoard(lobby, seat, round)?.snapshot;
    if (snap && Array.isArray(snap.minions) && typeof snap.wave === 'number' && snap.wave <= round) out.push({ seatId: seat.id, board: snap, round });
  }
  return out;
}

/** Attach a seat's Final Board Strength: only a whole 0..100 scored in exactly the round the seat's final board is read in. */
function setFinal(out: MatchSeat, hit: MatchRoundStrength | null | undefined, round: number): void {
  if (!hit || hit.round !== round) return;
  const wins = winsOf(hit.value);
  if (wins === undefined) return;
  out.finalStrength = wins;
  out.finalRound = round;
}

/** A seat's three Mid Game round scores from the input, in round order, or null unless all three are whole 0..100. */
function midRoundsOfInput(v: readonly MatchRoundStrength[] | null | undefined): number[] | null {
  if (!Array.isArray(v)) return null;
  const out: number[] = [];
  for (const r of MID_GAME_ROUNDS) {
    const hit = v.find((x) => x && x.round === r);
    const n = hit ? winsOf(hit.value) : undefined;
    if (n === undefined) return null;
    out.push(n);
  }
  return out;
}

/** Attach a seat's Mid Game Strength and its three round scores (nothing when a round is missing). */
function setMid(out: MatchSeat, rounds: number[] | null): void {
  if (!rounds) return;
  const mid = midGameStrengthOf(rounds.map((value, i) => ({ round: MID_GAME_ROUNDS[i]!, value })));
  if (mid === null) return;
  out.midStrength = mid;
  out.midRounds = rounds;
}

/** Did a recorded opponent's RECORDING end before round 9 (`MatchSeat.midShort`)? Its driver has nothing to field for
 *  that round. False for a generated seat, and for a recording that reached round 9 with a hole in it. */
function recordingEndedBeforeMid(lobby: RunLobby, seat: LobbySeatState): boolean {
  if (seat.kind !== 'snapshot') return false;
  const d = driverFor(seat, lobby.setId);
  if (!d?.realPlayer) return false;
  try {
    return d.prepare(MID_GAME_LAST_ROUND) === null;
  } catch {
    return false;
  }
}

/**
 * Scoreboard order: placed seats by placement; seats still standing at the recorded moment by health. When YOU
 * were knocked out, everyone still standing finished above you, so they come first. When you won (or Practice
 * ended the game with you standing) you come first, then anyone else still standing, then the placed seats.
 */
export function orderMatchSeats<T extends Pick<MatchSeat, 'id' | 'placement' | 'health' | 'armor'>>(seats: readonly T[], selfId = 's0', eliminated = true): T[] {
  const standing = (s: T): boolean => s.placement === undefined;
  const hp = (s: T): number => s.health + s.armor;
  const byHealth = (a: T, b: T): number => hp(b) - hp(a) || a.id.localeCompare(b.id);
  const self = seats.find((s) => s.id === selfId);
  const others = seats.filter((s) => s !== self);
  const up = others.filter(standing).sort(byHealth);
  const placed = others.filter((s) => !standing(s)).sort((a, b) => a.placement! - b.placement! || byHealth(a, b));
  if (!self) return [...up, ...placed];
  if (eliminated) {
    // Everyone still standing, then every placed seat, with you slotted in by placement.
    const all = [...placed, self].sort((a, b) => (a.placement ?? 0) - (b.placement ?? 0) || (a === self ? -1 : b === self ? 1 : byHealth(a, b)));
    return [...up, ...all];
  }
  const ahead = placed.filter((s) => s.placement! < (self.placement ?? 1));
  const behind = placed.filter((s) => s.placement! >= (self.placement ?? 1));
  return [...ahead, self, ...up, ...behind];
}

/**
 * Build the match record from a finished lobby. Call ONCE at run end (off the interaction path): recorded seats are
 * cheap lookups, but a driver the session has not built yet costs a rebuild.
 */
export function buildMatchDetails(lobby: RunLobby, input: MatchDetailsInput): MatchDetails {
  const endRound = matchEndRound(lobby);
  const me = lobby.seats[0]!;
  const eliminated = !me.alive;
  const encounter = lobby.encounters.find((e) => e.round === endRound && e.fought && (e.a === me.id || e.b === me.id));
  const knockedOutBy = eliminated && encounter ? (encounter.a === me.id ? encounter.b : encounter.a) : undefined;

  // Each recorded opponent's per-round strength, computed ONCE (the size ladder below rebuilds the record several times).
  const oppStrength = new Map<string, { rs: MatchRoundStrength[] }>();
  // Which recorded opponents' recordings ended before round 9 (needs no histogram: it is a fact about the recording).
  const oppShort = new Set<string>();
  // The seats Mid Game Strength may be attached to: a real recording that reached round 9 with a board on each of
  // rounds 7, 8 and 9 (the same list the app scored from).
  const realRecording = new Set(input.midRounds ? midGameSeatBoards(lobby).map((x) => x.seatId) : []);
  for (const seat of lobby.seats.slice(0, SEAT_CAP)) {
    if (seat.id === me.id) continue;
    if (recordingEndedBeforeMid(lobby, seat)) oppShort.add(seat.id);
    if (!input.strengthHistogram) continue;
    const rs = opponentRoundStrength(lobby, seat, seatBoardRound(seat, endRound), input.strengthHistogram);
    if (rs.length) oppStrength.set(seat.id, { rs });
  }

  // Which seats keep their buff breakdown: everyone, only you, or nobody (the size ladder below steps down).
  const build = (keepText: boolean, buffs: 'all' | 'self' | 'none'): MatchDetails => {
    const seats: MatchSeat[] = lobby.seats.slice(0, SEAT_CAP).map((seat) => {
      const isSelf = seat.id === me.id;
      const placement = isSelf ? input.placement : seat.placement;
      const out: MatchSeat = {
        id: seat.id,
        name: isSelf ? input.name : seat.label,
        heroId: seat.heroId,
        health: Math.max(0, seat.resolve),
        armor: Math.max(0, seat.armor),
        board: null,
      };
      if (isSelf) out.self = true;
      if (isSelf && input.titleId) out.titleId = input.titleId;
      const runKey = isSelf ? input.selfRunKey : seat.kind === 'snapshot' ? seat.runKey : undefined;
      if (runKey && runKey.length <= 160) out.runKey = runKey;
      // Only a seat that PRESENTS as a bot (Practice's bot table, a balance bot) is tagged. A generated `hybrid` seat
      // sits at the table under a player-style handle, like a recorded run, and stays untagged here too.
      if (seat.kind === 'bot' || seat.kind === 'authored') out.bot = true;
      if (typeof placement === 'number' && placement > 0) out.placement = placement;
      if (seat.eliminatedRound !== undefined) out.eliminatedRound = seat.eliminatedRound;
      if (!seat.alive) { out.health = 0; out.armor = 0; }
      if (isSelf) {
        if (input.selfBoard) out.board = boardOf(input.selfBoard.minions, input.selfBoard.tier, endRound, keepText, buffs !== 'none', input.selfBoard.runes, input.selfBoard);
        const c = parseCosmeticSnapshot(input.selfCosmetics);
        if (c) out.cosmetics = c;
        const st = pctOf(input.selfStrength?.value);
        if (st !== undefined) out.strength = st;
        const rs = roundsOf(input.selfStrength?.rounds);
        if (rs.length) out.roundStrength = rs;
        setMid(out, midRoundsOfInput(input.midRounds?.[seat.id]));
        if (out.midStrength === undefined && endRound < MID_GAME_LAST_ROUND && (st !== undefined || rs.length > 0 || !!input.finalWins?.[seat.id])) out.midShort = true;
        if (out.board) setFinal(out, input.finalWins?.[seat.id], finalBoardRoundOf(endRound));
        const anc = parseMatchAncient(input.selfAncient ?? input.selfBoard?.ancient);
        if (anc) out.ancient = anc;
      } else {
        const round = seatBoardRound(seat, endRound);
        const b = fieldedBoard(lobby, seat, round);
        if (b) out.board = boardOf(b.minions, b.tier, round, keepText, buffs === 'all', b.snapshot?.runes, b.snapshot);
        const c = parseCosmeticSnapshot(seat.cosmetics ?? b?.snapshot?.cosmetics);
        if (c) out.cosmetics = c;
        // The run's pool strength, frozen here (a recorded seat's boards all carry it, stamped at pool load).
        const st = seat.kind === 'snapshot' ? pctOf(b?.snapshot?.runStrength) : undefined;
        if (st !== undefined) out.strength = st;
        const os = oppStrength.get(seat.id);
        if (os) out.roundStrength = os.rs;
        // Only a seat driven by a real recording has one, and never one whose recording ended before round 9.
        if (seat.kind === 'snapshot' && !oppShort.has(seat.id) && realRecording.has(seat.id)) setMid(out, midRoundsOfInput(input.midRounds?.[seat.id]));
        if (out.midStrength === undefined && oppShort.has(seat.id) && (st !== undefined || !!os?.rs.length)) out.midShort = true;
        if (out.board) setFinal(out, input.finalWins?.[seat.id], finalBoardRoundOf(round));
        const anc = parseMatchAncient(b?.snapshot?.ancient);
        if (anc) out.ancient = anc;
      }
      return out;
    });
    return {
      v: 1, endRound, placement: input.placement, eliminated,
      ...(knockedOutBy ? { knockedOutBy } : {}),
      seats: orderMatchSeats(seats, me.id, eliminated),
    };
  };

  // Over budget, drop detail in this order: other seats' buffs, then card text, then your own buffs.
  let details = build(true, 'all');
  if (matchDetailsBytes(details) > MATCH_DETAILS_MAX_BYTES) details = build(true, 'self');
  if (matchDetailsBytes(details) > MATCH_DETAILS_MAX_BYTES) details = build(false, 'self');
  if (matchDetailsBytes(details) > MATCH_DETAILS_MAX_BYTES) details = build(false, 'none');
  // Still over: other seats lose their per-round strength (their Mid Game Strength and yours stay).
  if (matchDetailsBytes(details) > MATCH_DETAILS_MAX_BYTES) {
    details = { ...details, seats: details.seats.map((s) => {
      if (s.self || !s.roundStrength) return s;
      const { roundStrength: _drop, ...rest } = s;
      return rest;
    }) };
  }
  // Last resort (never measured in practice): trim boards from the back of the table until it fits.
  for (let i = details.seats.length - 1; i >= 0 && matchDetailsBytes(details) > MATCH_DETAILS_MAX_BYTES; i--) {
    const s = details.seats[i]!;
    if (!s.self && s.board) s.board = { ...s.board, minions: [] };
  }
  return details;
}

/** The serialized size, in bytes (UTF-8 is close enough to the string length for this ASCII-heavy payload). */
export function matchDetailsBytes(d: MatchDetails): number {
  return JSON.stringify(d).length;
}

// ── Reading a stored record back ─────────────────────────────────────────────────────────────────────────────
// Tolerant by design: a stored record may come from an older or newer build, or be absent. Anything unreadable is
// dropped; a record with no readable seats is `null` (the UI then says the details were not recorded).

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);

function parseMinion(v: unknown): BoardMinion | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const cardId = str(o.cardId);
  const attack = num(o.attack);
  const health = num(o.health);
  if (!cardId || attack === undefined || health === undefined) return null;
  const m: BoardMinion = { cardId, attack, health };
  if (o.golden === true) m.golden = true;
  if (Array.isArray(o.keywords)) m.keywords = o.keywords.filter((k): k is Keyword => typeof k === 'string');
  if (str(o.name)) m.name = str(o.name);
  if (str(o.tribe)) m.tribe = str(o.tribe) as Tribe;
  if (Array.isArray(o.addedTribes)) m.addedTribes = o.addedTribes.filter((t): t is Tribe => typeof t === 'string');
  if (str(o.text)) m.text = str(o.text)!.slice(0, TEXT_CAP);
  if (str(o.goldenText)) m.goldenText = str(o.goldenText)!.slice(0, TEXT_CAP);
  const buffs = parseBuffs(o.buffs);
  if (buffs) m.buffs = buffs;
  return m;
}

/** A stored buff breakdown read back: well-formed rows only, re-capped (a record from another build is untrusted). */
function parseBuffs(v: unknown): MinionBuff[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const rows: MinionBuff[] = [];
  for (const r of v.slice(0, BUFF_ROW_CAP)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const source = str(o.source);
    const attack = num(o.attack);
    const health = num(o.health);
    if (!source || attack === undefined || health === undefined) continue;
    rows.push({ source: source.slice(0, BUFF_SOURCE_CAP), attack, health, count: num(o.count) ?? 1 });
  }
  return rows.length ? rows : undefined;
}

function parseBoard(v: unknown): MatchBoard | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o.minions)) return null;
  const minions = o.minions.slice(0, BOARD_CAP).map(parseMinion).filter((m): m is BoardMinion => m !== null);
  const out: MatchBoard = { round: num(o.round) ?? 0, tier: num(o.tier) ?? 1, minions };
  const runes = runesOf(o.runes);
  if (runes.length) out.runes = runes;
  const live = runes.length ? parseRuneLiveState(o.runeLive) : undefined;
  if (live) out.runeLive = live;
  return out;
}

function parseSeat(v: unknown): MatchSeat | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const id = str(o.id);
  const heroId = typeof o.heroId === 'string' ? o.heroId : undefined;
  if (!id || heroId === undefined) return null;
  const s: MatchSeat = {
    id, name: str(o.name) ?? 'Player', heroId,
    health: Math.max(0, num(o.health) ?? 0), armor: Math.max(0, num(o.armor) ?? 0),
    board: parseBoard(o.board),
  };
  if (o.self === true) s.self = true;
  if (str(o.titleId)) s.titleId = str(o.titleId);
  if (o.bot === true) s.bot = true;
  const rk = str(o.runKey);
  if (rk && rk.length <= 160) s.runKey = rk;
  const placement = num(o.placement);
  if (placement !== undefined && placement > 0) s.placement = placement;
  const er = num(o.eliminatedRound);
  if (er !== undefined) s.eliminatedRound = er;
  const c = parseCosmeticSnapshot(o.cosmetics);
  if (c) s.cosmetics = c;
  const st = pctOf(o.strength);
  if (st !== undefined) s.strength = st;
  const rs = roundsOf(o.roundStrength);
  if (rs.length) s.roundStrength = rs;
  // Mid Game Strength is read only WITH its three round scores, and must be their average: a record never carries
  // a number that its own rounds do not explain. (A record from before 2026-12-01 has neither.)
  const midRounds = Array.isArray(o.midRounds) && o.midRounds.length === MID_GAME_ROUNDS.length ? o.midRounds.map(winsOf) : [];
  const mid = midRounds.length === MID_GAME_ROUNDS.length && midRounds.every((n) => n !== undefined)
    ? midGameStrengthOf(midRounds.map((value, i) => ({ round: MID_GAME_ROUNDS[i]!, value: value! }))) : null;
  if (mid !== null && winsOf(o.midStrength) === mid) { s.midStrength = mid; s.midRounds = midRounds as number[]; }
  else if (o.midShort === true) s.midShort = true;
  const fin = winsOf(o.finalStrength);
  const finRound = num(o.finalRound);
  if (fin !== undefined && finRound !== undefined && Number.isInteger(finRound) && finRound >= 1 && finRound <= ROUND_SETS_LAST_ROUND) { s.finalStrength = fin; s.finalRound = finRound; }
  const anc = parseMatchAncient(o.ancient);
  if (anc) s.ancient = anc;
  return s;
}

/** Read a stored match record; `null` when absent or unreadable (older matches). Keeps the stored order. */
export function parseMatchDetails(v: unknown): MatchDetails | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (o.v !== MATCH_DETAILS_VERSION || !Array.isArray(o.seats)) return null;
  const seats = o.seats.slice(0, SEAT_CAP).map(parseSeat).filter((s): s is MatchSeat => s !== null);
  if (seats.length === 0) return null;
  const endRound = num(o.endRound) ?? 1;
  const placement = num(o.placement) ?? seats.find((s) => s.self)?.placement ?? 0;
  const out: MatchDetails = { v: 1, endRound, placement, eliminated: o.eliminated === true, seats };
  const k = str(o.knockedOutBy);
  if (k) out.knockedOutBy = k;
  return out;
}
