/** WHEN FRONT TO BACK'S BOOK CLAPS, and how strong it is (R-FX-FRONT-TO-BACK-01). Pure. */
import { isCardOrFork } from '@game/core';

/** The spell, or a season's own copy of it. */
export const isFrontToBack = (spellId: string | null | undefined): boolean => isCardOrFork(spellId, 'fronttoback');

/** 0 the thin book, 1 the thick one, 2 the great one. */
export type Strength = 0 | 1 | 2;
/** Owner 2026-12-27: "when it grants total stats over 100 and then total stats over 500" (Attack and Health of one cast, together). */
export const BIG_OVER = 100, GREAT_OVER = 500;
export const strengthOf = (total: number): Strength => (total > GREAT_OVER ? 2 : total > BIG_OVER ? 1 : 0);

/** ms at 1x, from the cast. `hit`: the clap, when the number goes up. */
export const BOOK = [
  { pages: 2, hit: 350, size: 1, loose: 0, far: 0, turns: 0 },
  { pages: 5, hit: 400, size: 1.13, loose: 4, far: 60, turns: 0 },
  { pages: 7, hit: 660, size: 1.25, loose: 8, far: 76, turns: 9 },
] as const;
/** Cast more than once: the same book opens and claps again this often. */
export const CLAP_AGAIN = 300;
/** The copies you hold take the improvement this long after the last clap. */
export const HELD_AFTER = 440;
/** …and their light lasts this long. */
export const HELD_MS = 760;

/** The strength of a run of casts on one minion: its strongest. */
export const strengthOfAll = (gains: readonly number[]): Strength => gains.reduce<Strength>((s, g) => Math.max(s, strengthOf(g)) as Strength, 0);
export const clapAt = (s: Strength, k: number): number => BOOK[s].hit + k * CLAP_AGAIN;
/** The gain of each cast, from what was recorded and how often it was cast: a record each, or an even share of one. */
export function gainsOf(records: readonly number[], casts: number): number[] {
  const n = Math.max(1, Math.floor(casts));
  if (records.length >= n) return [...records];
  const sum = records.reduce((a, b) => a + b, 0);
  return Array.from({ length: n }, () => sum / n);
}
