/**
 * The ONE rank-formatting helper (blueprint §8): every string a rank surface prints — the end screen, the
 * Title's Play card, Rankings rows, the Career card — comes from here, so no two surfaces can disagree about
 * an index → label, a points readout, or what a delta at a cap/floor says. Pure; no React, no store.
 */
import {
  isUncapped, POINTS_PER_DIVISION, rankLabel, rankScalar,
  type RankPosition, type RankResult,
} from './types';

export { rankLabel, rankScalar } from './types';

/** "76 / 250" (MMR into the division), or the uncapped "130 MMR" at Ascendant IV. */
export function pointsText(pos: RankPosition): string {
  return isUncapped(pos.divisionIndex) ? `${pos.points} MMR` : `${pos.points} / ${POINTS_PER_DIVISION}`;
}

/** A signed points delta: "+16 MMR" / "−40 MMR" / "0 MMR". Uses a real minus sign. The unit word is MMR
 *  (owner 2026-09-22: "just say +43 MMR"). */
export function signedRp(n: number): string {
  if (n > 0) return `+${n} MMR`;
  if (n < 0) return `−${Math.abs(n)} MMR`;
  return '0 MMR';
}

/** "VICTORY" for 1st, else the upper-case ordinal ("2ND", "3RD", "4TH"…). */
export function placementText(placement: number): string {
  if (placement === 1) return 'VICTORY';
  return ordinal(placement).toUpperCase();
}

/** 1st, 2nd, 3rd, 4th, 11th… */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

/** RETIRED with the gates (2026-11-28): the MMR ladder has no promotion or demotion games, so no standing ever
 *  prints a gate line. Kept as a null-returning seam so a surface that asks still compiles and prints nothing. */
export function standingGateText(_pos: RankPosition, _demotionReady = false): string | null {
  return null;
}

/** The primary delta line: the finish's award, signed (owner 2026-09-21: "just the +/- RP, the x/100, the bar
 *  and the rank"). No floor / cap / landing flavour: the bar and the points readout carry what actually moved.
 *  (A v1 result's `baseDelta` already carries its retired lobby-strength bonus.) */
export function deltaText(r: RankResult): string {
  return signedRp(r.baseDelta);
}

/** The resolve-beat outcome line — ONLY what the visuals don't already say (owner 2026-09-20). A promotion or
 *  demotion is told by the crest transition + the new label, so neither prints a line; under the MMR ladder
 *  (2026-11-28) there are no gates, so nothing else needs one either. A stored v1 result keeps its gate flags, but
 *  the next game is never a gate any more, so they are not announced. */
export function outcomeText(_r: RankResult): string | null {
  return null;
}

/** One sentence for the screen's live region, announced once when the sequence settles. */
export function announcement(placement: number, r: RankResult | null, submission: string): string {
  const place = placement === 1 ? 'Victory' : `Finished ${ordinal(placement)}`;
  if (!r) {
    if (submission === 'pending') return `${place}. Updating rank.`;
    if (submission === 'retryable') return `${place}. Rank update pending.`;
    if (submission === 'rejected') return `${place}. Rank update failed.`;
    return `${place}. Unrated.`;
  }
  // The live region is the one place a promotion / demotion is SAID — a screen reader can't see the crest change.
  const outcome = r.promoted ? `Promoted to ${rankLabel(r.after)}` : r.demoted ? `Demoted to ${rankLabel(r.after)}` : outcomeText(r)?.replace(/\.$/, '');
  return `${place}. ${deltaText(r)}. Now ${rankLabel(r.after)}, ${pointsText(r.after)}.${outcome ? ` ${outcome}.` : ''}`;
}

/** The fraction of a (capped) division bar a position fills — Ascendant IV reads as full. */
export function barFraction(pos: RankPosition): number {
  if (isUncapped(pos.divisionIndex)) return 1;
  return Math.min(1, Math.max(0, pos.points / POINTS_PER_DIVISION));
}

/** The scalar as a small caption ("1076") for the Career card. */
export function scalarCaption(pos: RankPosition): string {
  return String(rankScalar(pos));
}
