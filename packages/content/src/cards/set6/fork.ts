import type { CardDef } from '@game/core';

/**
 * SEASON 1 FORKS (owner 2026-12-21: "branch off and start building out the season"; the season's cards land in a NEW set so
 * Cascades stays exactly as it is until the season ships). A card the season CHANGES is a fork: a deep copy of the shipped
 * card under the id `s6_<base id>`, with the season's numbers and text. The base card is excluded from the season's pool and
 * keeps shipping in its own set untouched. Art, rune grants and anything else keyed by the base id follow the fork through
 * `SEASON1_FORK_OF` (sets.ts builds `SET_FORKS.set6` from it; the UI's art alias reads it).
 */
export const SEASON1_FORK_PREFIX = 's6_';

export function fork(base: CardDef, patch: Partial<CardDef>): CardDef {
  const copy = structuredClone(base) as CardDef;
  return { ...copy, ...patch, id: `${SEASON1_FORK_PREFIX}${base.id}` } as CardDef;
}

/** The base id a fork was made from, or the id itself. */
export const forkBaseId = (id: string): string => (id.startsWith(SEASON1_FORK_PREFIX) ? id.slice(SEASON1_FORK_PREFIX.length) : id);
