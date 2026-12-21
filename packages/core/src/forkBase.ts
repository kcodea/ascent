/**
 * SEASON 1 FORKS: the ONE place that knows how a fork's id relates to its base card (R-S6-FORK-BASE-01).
 *
 * A card the season changes ships as a fork, a deep copy under the id `s6_<base id>` (`packages/content/src/cards/set6/
 * fork.ts`). Anything keyed by the SHIPPED id (an FX binding, a voice clip, a rune payout, an announcer line, a skull)
 * must ask through here, or the fork silently loses it. Lives in core so the combat simulator can ask too; content
 * re-exports it as `season1ForkBase` for sim and ui.
 */
export const SEASON1_FORK_PREFIX = 's6_';

/** The base id a fork was made from, or the id itself. */
export const forkBaseId = (id: string): string => (id.startsWith(SEASON1_FORK_PREFIX) ? id.slice(SEASON1_FORK_PREFIX.length) : id);

/** Is `cardId` the card `baseId`, or a Season 1 fork of it? A missing id is never a match. */
export const isCardOrFork = (cardId: string | null | undefined, baseId: string): boolean =>
  !!cardId && forkBaseId(cardId) === baseId;
