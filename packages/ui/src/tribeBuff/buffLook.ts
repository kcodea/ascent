/** The tribe effect a giver's buff plays, once its own effect has had its say (R-TRIBE-BUFF-01). In the Shop a card with a buff effect of
 *  its own (`minionBuffed`: Kennelmaster's bite, Broodfire's fire) keeps it. A fight resolves a card's own effect before it asks here. */
import { bindingFor } from '../choreo/bindings';
import type { CoreGift } from '@game/sim';
import { lookOf, type TribeLook } from './tribeTiming';

export const buffLookOf = (cardId: string, shop: boolean, core?: CoreGift): TribeLook | null => (shop && bindingFor(cardId, 'minionBuffed') ? null : lookOf(cardId, core));
