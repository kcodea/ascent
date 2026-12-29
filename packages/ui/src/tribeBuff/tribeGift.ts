/** Is a Shop buff record a gift that plays its giver's tribe effect (R-TRIBE-BUFF-01)? Read before anything plays, to hold its number. */
import type { RunState } from '@game/sim';
import { forkBaseId } from '@game/core';
import { tribeLookFor } from '../buffFxRender';
import { bindingFor } from '../choreo/bindings';
import { isHornFx } from '../choreo/captainHorn';
import { isWraithGift } from '../overflow/shopWraiths';
import type { TribeLook } from './tribeTiming';

export function tribeGift(e: RunState['recruitBuffFx'][number]): TribeLook | null {
  if (isWraithGift(e) || e.damage || e.spellId || e.sourceRuneId || e.fromHeroPower || !e.sourceUid || e.sourceUid === e.targetUid || isHornFx(e) || bindingFor(e.sourceCardId, 'minionBuffed')) return null;
  return tribeLookFor(e.sourceCardId, { ancient: e.ancient, core: e.core?.gift });
}

/** Her text gives your Dwarves the buff, herself among them: one tribe effect for all of it (base id; owner 2026-12-29). */
const SHARES_ITS_GIFT: ReadonlySet<string> = new Set(['dw3_salezarsails']);
/** This minion's own gain is part of the tribe effect it is playing for its allies, so it plays no self-buff effect as well (R-FX-SALE-GIVER-01).
 *  With no ally to give to there is no tribe effect, and the self-buff effect stays. */
export const sharesTribeGift = (uid: string, cardId: string, records: RunState['recruitBuffFx']): boolean =>
  SHARES_ITS_GIFT.has(forkBaseId(cardId)) && records.some((e) => e.sourceUid === uid && tribeGift(e) !== null);
