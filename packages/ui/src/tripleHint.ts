import { canBeGilded } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { discoverOfferCard, gildCopiesNeeded, handCardLocked, type RunState } from '@game/sim';

/**
 * WOULD TAKING THIS CARD COMPLETE A GILD? One rule for the two places a new copy is offered: the Shop and the Discover
 * (R-TRIPLE-HINT-DISCOVER-01). It mirrors the reducer's `checkTriples`: a locked hand card, a Gilded copy, a spell, a
 * Ruby and a minion that never combines all stay out, and the copies needed are the run's own (`gildCopiesNeeded`).
 */
export function completesTriple(run: RunState): (cardId: string) => boolean {
  const counts = new Map<string, number>();
  for (const c of [...run.board, ...run.hand.filter((h) => !handCardLocked(run, h))]) if (!c.golden) counts.set(c.cardId, (counts.get(c.cardId) ?? 0) + 1);
  return (cardId) => {
    const cd = CARD_INDEX[cardId];
    return !!cd && !cd.spell && !cd.ruby && !cd.noTriple && canBeGilded(cd) && (counts.get(cardId) ?? 0) >= gildCopiesNeeded(run, cardId) - 1;
  };
}

/** The open Discover's options (by index) whose pick completes a Gild. A pick that lands Gilded, locked, or in the Shop completes none. */
export function discoverTriples(run: RunState): boolean[] {
  if (!run.discover) return [];
  const intoShop = !!run.discoverIntoShopUid && run.shop.some((o) => o.uid === run.discoverIntoShopUid);
  const completes = completesTriple(run);
  return run.discover.map((id, i) => {
    if (intoShop || !completes(id)) return false;
    const pick = discoverOfferCard(run, i);
    return !!pick && !pick.golden && !handCardLocked(run, pick);
  });
}
