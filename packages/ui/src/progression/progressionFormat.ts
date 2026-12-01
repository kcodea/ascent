import type { ProgressionResult } from '@game/progression';

/**
 * Player-facing text for the Account XP surfaces. Plain short phrases, no em dashes (owner writing style
 * 2026-09-21).
 */

export const xpText = (xp: number): string => `+${xp} XP`;

/** "+190 Aether". Plain short phrase, like `xpText`. */
export const aetherText = (n: number): string => `+${n} Aether`;

/** 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 4.. -> "4th".. (a lobby is eight seats, so no 11th to 13th case to guard). */
export const placeOrdinal = (p: number): string => `${p}${p === 1 ? 'st' : p === 2 ? 'nd' : p === 3 ? 'rd' : 'th'}`;

export interface BreakdownLine { key: 'base' | 'topFour' | 'firstPlace' | 'comeback'; label: string; xp: number }

/** The breakdown rows for a settled result, in reading order, zero rows left out. */
export function breakdownLines(r: Pick<ProgressionResult, 'mode' | 'xp' | 'placement'>): BreakdownLine[] {
  const base = r.mode === 'tutorial' ? 'Tutorial complete'
    : r.mode === 'practice' ? (r.placement === null ? 'Practice complete' : 'Practice game complete')
    : r.mode === 'versus' ? 'Versus match complete'
    : r.mode === 'spectate' ? 'Watched to the end'
    : 'Game complete';
  // Versus (2026-10-24) is scored as the lobby place holding the same share of the table, so its bonuses read as the
  // Versus result: the top half, and the win.
  const versus = r.mode === 'versus';
  const lines: BreakdownLine[] = [{ key: 'base', label: base, xp: r.xp.base }];
  if (r.xp.topFour > 0) lines.push({ key: 'topFour', label: versus ? 'Top half' : 'Top 4', xp: r.xp.topFour });
  if (r.xp.firstPlace > 0) lines.push({ key: 'firstPlace', label: versus ? 'Win' : 'First place', xp: r.xp.firstPlace });
  if (r.xp.comeback > 0) lines.push({ key: 'comeback', label: 'Comeback', xp: r.xp.comeback });
  return lines;
}

export interface AetherLine { key: 'base' | 'result'; label: string; aether: number }

/**
 * The Aether rows for a settled result, in reading order: the flat part, then the result part when it paid.
 *  - Ranked: "Played", then the place ("1st place").
 *  - Versus pays the winner, not a lobby place: "Win", never "1st place".
 *  - Spectate (owner 2026-12-01, R-PROG-SPECTATE-AETHER-01): "Watched to the end", then "Player finished 1st". A watch
 *    result carries no placement of its own, so the bonus being paid is what says the player won.
 */
export function aetherLines(r: Pick<ProgressionResult, 'mode' | 'placement'>, a: { base: number; placement: number }): AetherLine[] {
  const spectate = r.mode === 'spectate';
  const lines: AetherLine[] = [{ key: 'base', label: spectate ? 'Watched to the end' : 'Played', aether: a.base }];
  if (a.placement <= 0) return lines;
  if (spectate) lines.push({ key: 'result', label: 'Player finished 1st', aether: a.placement });
  else if (r.placement !== null) lines.push({ key: 'result', label: r.mode === 'versus' ? 'Win' : `${placeOrdinal(r.placement)} place`, aether: a.placement });
  return lines;
}
