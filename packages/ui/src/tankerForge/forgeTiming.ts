import { isCardOrFork } from '@game/core';
/**
 * TANKERCHIEF, FRESH FROM THE FORGE (R-TANKERCHIEF-FORGE-01, owner 2027-01-02): what the clocks need to know, with nothing drawn behind it.
 * He heats up and swells, then lets go in one burst of forge sparks, and his numbers go up on the burst. All ms at 1x.
 */
export const TANKERCHIEF_ID = 'dw3_tankerchief';
/** Tankerchief or his Season 1 fork. */
export const isTankerchief = (cardId: string | null | undefined): boolean => isCardOrFork(cardId, TANKERCHIEF_ID);

/** Time 0: he starts to heat up. `hit`: the burst, and his numbers go up. `end`: all of it is gone. `gap`: triggers closer together than
 *  this share one burst. */
export const FORGE = { hit: 280, end: 840, gap: 460 } as const;

/** The moments (ms) he is to burst. A new one too close to one already coming shares that burst: a fast chain of triggers is a few whole
 *  bursts, never a pile. */
export function addHit(hits: readonly number[], at: number): number[] {
  if (hits.some((t) => Math.abs(t - at) < FORGE.gap)) return [...hits];
  return [...hits, at].sort((a, b) => a - b);
}
/** When he bursts (ms from now): as the gains that set it off land, and never before he has had time to heat up. */
export const hitFor = (lands: readonly number[], speed = 1): number => Math.max(FORGE.hit / speed, ...lands);
