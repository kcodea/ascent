/**
 * THE SUMMARY BAR'S NUMBERS (Recent Games, both pages): the games shown at a glance. One shape for every tab, so the
 * Ranked / Practice tabs (a lobby of 8, top 4 a good finish) and the Duos tab (a table of up to 4 teams, top 2 a good
 * finish; owner 2026-12-03: "give duos recent games this same appearance with the top bar thing as well") draw the same
 * bar and the same placement chart. Pure.
 */
import { CARD_INDEX } from '@game/content';
import type { GameBand } from './GameCard';

/** One game's mark on the placement chart: where it finished and how that reads (gold win, good finish, loss). */
export interface PlaceMark { place: number; band: GameBand }

export interface GamesSummary {
  games: number;
  avgPlace: number | null;
  /** The share of placed games that finished in the good half (0..1). */
  top: number | null;
  /** The good half's name: "Top 4" in a lobby of 8, "Top 2" at a Duos table. */
  topLabel: string;
  wins: number;
  hero: { id: string; n: number } | null;
  tribe: { id: string; n: number } | null;
  /** Oldest first, so the chart reads left to right in time (the feeds are newest first). */
  marks: PlaceMark[];
  /** The chart's worst place (8 for a lobby, 4 for Duos) and the good-finish line (4, 2): the line is drawn under it. */
  scale: number;
  cut: number;
}

/** The biggest count in a tally (the first one met wins a tie). */
export function topCount(m: ReadonlyMap<string, number>): { id: string; n: number } | null {
  let best: { id: string; n: number } | null = null;
  for (const [id, n] of m) if (!best || n > best.n) best = { id, n };
  return best;
}

/** Add a board's tribes to a tally (neutral and unknown cards skipped). */
export function countTribes(minions: readonly { cardId: string }[] | null | undefined, into: Map<string, number>): void {
  for (const m of minions ?? []) {
    const t = CARD_INDEX[m.cardId]?.tribe;
    if (t && t !== 'neutral') into.set(t, (into.get(t) ?? 0) + 1);
  }
}

/** "1st", "2nd", "4th" and "8th" for the chart's axis: the best place, the good-finish line, the worst. */
export const axisPlaces = (s: Pick<GamesSummary, 'scale' | 'cut'>): number[] => [1, s.cut, s.scale];
