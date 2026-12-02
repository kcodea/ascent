import { ROUND_SETS_LAST_ROUND, type MatchDetails, type MatchSeat } from '@game/sim';

/**
 * MATCH DETAILS (owner ask 2026-09-28): the words the scoreboard prints. Pure, so the tests pin them. Every string
 * a player reads here follows the house writing rule: short plain sentences, no em dash.
 */

/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th. */
export function ordinalOf(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

/** Nobody else standing and you on 1st: a real win (not Practice's curtain with the table still full). */
export function youWon(d: Pick<MatchDetails, 'eliminated' | 'placement' | 'seats'>): boolean {
  return !d.eliminated && d.placement === 1 && d.seats.every((s) => s.self || s.placement !== undefined);
}

/** The placement badge: the ordinal, or "Top N" for a seat still standing when you were knocked out. */
export function placeLabel(seat: Pick<MatchSeat, 'placement' | 'self'>, d: Pick<MatchDetails, 'eliminated' | 'placement'>): string {
  if (seat.placement !== undefined) return ordinalOf(seat.placement);
  if (d.eliminated && d.placement > 1) return `Top ${d.placement - 1}`;
  return '';
}

/** How the seat stood at the recorded moment: "Winner", "Out in round 7" or "Still in". */
export function statusText(seat: MatchSeat, d: MatchDetails): string {
  if (seat.self) {
    if (d.eliminated) return `Out in round ${seat.eliminatedRound ?? d.endRound}`;
    return youWon(d) ? 'Winner' : 'Still in';
  }
  if (seat.placement === 1) return 'Winner';
  if (seat.eliminatedRound !== undefined) return `Out in round ${seat.eliminatedRound}`;
  return 'Still in';
}

/** Which moment the shown board is from, in words ("Their board when you were knocked out, round 11"). */
export function boardCaption(seat: MatchSeat, d: MatchDetails): string {
  const round = seat.board?.round || d.endRound;
  if (seat.self) {
    if (d.eliminated) return `Your board when you were knocked out, round ${round}`;
    return youWon(d) ? `Your board when you won, round ${round}` : `Your board when the game ended, round ${round}`;
  }
  const out = seat.eliminatedRound;
  if (out !== undefined && d.eliminated && out === d.endRound) return `Their board when you were both knocked out, round ${round}`;
  if (out !== undefined) return `Their board when they were knocked out, round ${round}`;
  if (d.eliminated) return `Their board when you were knocked out, round ${round}`;
  return youWon(d) ? `Their board when you won, round ${round}` : `Their board when the game ended, round ${round}`;
}

/** The line under the scoreboard's title: "You placed 6th. Round 11." */
export function summaryText(d: MatchDetails): string {
  if (d.placement <= 0) return `Round ${d.endRound}.`;
  return youWon(d) ? `You won in round ${d.endRound}.` : `You placed ${ordinalOf(d.placement)}. Round ${d.endRound}.`;
}

/** The label a RUN's strength (R-LOBBY-09) is shown under, wherever the player sees it: Career, Recent Games and
 *  Match details (owner 2026-09-30: "game strength for the display"). Per-round numbers stay BOARD percentiles. */
export const GAME_STRENGTH_LABEL = 'Game strength';
/** Its hover bubble (the game's `.gtip` data-tip, never a native tooltip). The round-weighted number again since
 *  2026-10-06 (R-LOBBY-12; the final board's from 2026-10-03 to 2026-10-06). */
export const GAME_STRENGTH_TIP = "How strong your board was across the whole game, compared with everyone else's. Later rounds count more.";

/** MID GAME STRENGTH (R-RESULTS-STRENGTH-MID-01, owner 2026-12-01: "each round is simulated against 100 random boards
 *  of the same round ... the strength will simply be how many wins or ties they get for each of the three rounds and
 *  averaged"): a seat's boards on rounds 7, 8 and 9 each fought 100 random boards of the same round; the number is
 *  the fights won or tied, averaged over the three rounds. Shown first. It replaced Relevant Strength (2026-11-20 to
 *  2026-12-01), which no screen shows any more. */
export const MID_GAME_STRENGTH_LABEL = 'Mid Game Strength';
export const MID_GAME_STRENGTH_TIP = 'On rounds 7, 8 and 9 this board fought 100 random boards from the same round. This is how many of those fights it won or tied, averaged over the three rounds.';
/** The tip for one seat: the explanation, then that seat's three round scores when the record has them
 *  ("Round 7: 50. Round 8: 90. Round 9: 100."), so the number can be checked by eye. */
export function midGameTip(seat: Pick<MatchSeat, 'midRounds'>): string {
  const r = seat.midRounds;
  if (!r || r.length !== 3) return MID_GAME_STRENGTH_TIP;
  return `${MID_GAME_STRENGTH_TIP} Round 7: ${r[0]}. Round 8: ${r[1]}. Round 9: ${r[2]}.`;
}
/** A run that did not reach round 9 has no Mid Game Strength: the recap shows the label greyed out with this in place
 *  of the number (owner 2026-12-01: "it should show as greyed out instead"). A plain hyphen, the game's "no value". */
export const MID_GAME_NONE_VALUE = '-';
export const MID_GAME_NONE_LABEL = `No ${MID_GAME_STRENGTH_LABEL}`;
export const MID_GAME_NONE_TIP = 'This run ended before round 9, so it has no Mid Game Strength.';
/** FINAL BOARD STRENGTH (R-RESULTS-STRENGTH-FINAL-01, owner 2026-12-01): the board the recap shows for a seat fought
 *  100 random boards of the round it was fielded in; the number is the fights it won or tied. Shown second. It took
 *  Run Strength's place on the recap (owner: "Replace Run Strength"); the whole-run number stays on the Career and
 *  Recent Games lists as "Game strength". */
export const FINAL_BOARD_STRENGTH_LABEL = 'Final Board Strength';
/** The tip for one seat. It names the round, and says so when the number is not for the board on screen: a game that
 *  went past round 15 is scored by its round 15 board (owner: "whatever the board was at 15"). */
export function finalBoardTip(seat: Pick<MatchSeat, 'finalRound' | 'board'>): string {
  const round = seat.finalRound;
  if (typeof round !== 'number') return 'This board fought 100 random boards from the same round. This is how many of those fights it won or tied.';
  if (round === ROUND_SETS_LAST_ROUND && (seat.board?.round ?? 0) > round) return `This game went past round ${round}, so this is for its round ${round} board. That board fought 100 random boards from round ${round}. This is how many of those fights it won or tied.`;
  return `This board fought 100 random boards from round ${round}. This is how many of those fights it won or tied.`;
}
/** The selected seat's strip, one number per round. */
export const ROUND_STRENGTH_LABEL = `${GAME_STRENGTH_LABEL} by round`;
export const ROUND_STRENGTH_TIP = "How strong each round's board was, compared with everyone else's board that round.";

/** What a seat shows: Mid Game Strength (`midStrength`: fights won or tied out of 100 on rounds 7, 8 and 9), or
 *  `midShort` when its run ended before round 9 (shown greyed out, no number), and Final Board Strength
 *  (`finalStrength`: the shown board's fights won or tied out of 100). 0 is a real score for both. A missing number
 *  is null; neither is ever put in the other's place, and Run Strength is not shown on the recap. */
export function seatStrengthParts(seat: Pick<MatchSeat, 'midStrength' | 'midShort' | 'finalStrength'>): { mid: number | null; midShort: boolean; final: number | null } {
  const mid = typeof seat.midStrength === 'number' ? seat.midStrength : null;
  return { mid, midShort: mid === null && seat.midShort === true, final: typeof seat.finalStrength === 'number' ? seat.finalStrength : null };
}

/** "Mid Game Strength 90 · Final Board Strength 40" (a missing part dropped; "No Mid Game Strength" for a run that
 *  ended before round 9), or null when the seat shows nothing. */
export function strengthLabel(seat: Pick<MatchSeat, 'midStrength' | 'midShort' | 'finalStrength'>, sep = ' · '): string | null {
  const { mid, midShort, final } = seatStrengthParts(seat);
  const bits = [
    mid !== null ? `${MID_GAME_STRENGTH_LABEL} ${mid}` : midShort ? MID_GAME_NONE_LABEL : '',
    final !== null ? `${FINAL_BOARD_STRENGTH_LABEL} ${final}` : '',
  ].filter(Boolean);
  return bits.length ? bits.join(sep) : null;
}

/** The game page's header facts: the record's own seat's Mid Game Strength (greyed out, `muted`, when the game ended
 *  before round 9), then its Final Board Strength. */
export function headerStrengthFacts(record: MatchDetails | null | undefined): { label: string; value: number | string; tip: string; muted?: true }[] {
  const self = record?.seats.find((s) => s.self);
  if (!self) return [];
  const parts = seatStrengthParts(self);
  return [
    ...(parts.mid !== null ? [{ label: MID_GAME_STRENGTH_LABEL, value: parts.mid, tip: midGameTip(self) }] : []),
    ...(parts.midShort ? [{ label: MID_GAME_STRENGTH_LABEL, value: MID_GAME_NONE_VALUE, tip: MID_GAME_NONE_TIP, muted: true as const }] : []),
    ...(parts.final !== null ? [{ label: FINAL_BOARD_STRENGTH_LABEL, value: parts.final, tip: finalBoardTip(self) }] : []),
  ];
}

/** Shown where a stored match has no details (recorded before this feature, or never uploaded). */
export const NO_DETAILS_TEXT = 'Details weren’t recorded for this match.';

/** The seat the scoreboard opens on: whoever knocked you out, else the highest-placed OTHER seat (your own board
 *  is already on the screen beside it), else the top row. */
export function defaultSeatId(d: MatchDetails): string {
  if (d.knockedOutBy && d.seats.some((s) => s.id === d.knockedOutBy)) return d.knockedOutBy;
  return (d.seats.find((s) => !s.self) ?? d.seats[0])?.id ?? '';
}
