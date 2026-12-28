/** WHEN DEFENSIVE ALE'S SHIELDS FLY AND LAND, and which minions each cast reached (R-FX-DEFENSIVE-ALE-01). Pure. */
import { isCardOrFork } from '@game/core';

/** The spell, or a season's own copy of it. */
export const isDefensiveAle = (spellId: string | null | undefined): boolean => isCardOrFork(spellId, 'wo_health');

/** ms at 1x, from the cast. `hit`: every shield locks in behind its card and the number goes up. */
export const SHIELD = { rise: 10, risen: 120, split: 165, parted: 205, hit: 370, gleam: 460, gleamed: 650, draw: 650, gone: 830, end: 1000 } as const;
/** In a fight, a cast repeated in one moment follows the one before by this much: the casts lie over each other. */
export const SHIELD_AGAIN = 200;

/**
 * The minions each cast reached, from the records of the whole action (one a minion a cast, in the order they were cast). A record never
 * says which cast it is from; every cast of one action reaches equally many minions and never the same one twice.
 */
export function splitCasts<T>(hits: readonly T[], casts: number, uidOf: (hit: T) => string): T[][] {
  const each = casts > 1 && hits.length % casts === 0 ? hits.length / casts : Infinity, out: T[][] = [];
  let seen = new Set<string>();
  for (const h of hits) {
    const last = out[out.length - 1];
    if (!last || last.length >= each || seen.has(uidOf(h))) { out.push([h]); seen = new Set([uidOf(h)]); } else { last.push(h); seen.add(uidOf(h)); }
  }
  return out;
}

/** How many minions one cast reaches (`wo_health`): the shields it splits into, at most. */
export const SHIELDS = 3;
