/** Is a Shop buff record a gift that plays its giver's tribe effect (R-TRIBE-BUFF-01)? Read before anything plays, to hold its number. */
import type { RunState } from '@game/sim';
import type { ConsequenceEvent } from '@game/core';
import { tribeLookFor } from '../buffFxRender';
import { bindingFor, sourceBuffDefFor } from '../choreo/bindings';
import type { BuffCast } from '../choreo/channels/buffCast';
import { isImpCard } from '../choreo/impBuffs';
import { isSoulBuff, soulsInShop } from '../choreo/undeadAura';
import type { CompiledTimeline } from '../choreographer/timelineTypes';
import { ancientOfLabel } from '../fx/ancientTendrils';
import { isHornFx } from '../choreo/captainHorn';
import { isWraithGift } from '../overflow/shopWraiths';
import type { TribeLook } from './tribeTiming';

export function tribeGift(e: RunState['recruitBuffFx'][number]): TribeLook | null {
  if (isWraithGift(e) || e.damage || e.spellId || e.sourceRuneId || e.fromHeroPower || !e.sourceUid || e.sourceUid === e.targetUid || isHornFx(e) || bindingFor(e.sourceCardId, 'minionBuffed')) return null;
  return tribeLookFor(e.sourceCardId, { ancient: e.ancient, core: e.core?.gift });
}

/**
 * A MINION THAT RAISES ITS ALLIES AND ITSELF PLAYS ONE EFFECT (R-FX-SALE-GIVER-01, owner 2026-12-29, Sailsey first, then "Yes to
 * removing self buff from others like salesy"): its own gain is part of the tribe effect it is playing, so the stock self-buff rings
 * stay away. With no ally to give to there is no tribe effect and the rings play. Its own card is lit like
 * its allies' (`TribeArt.land`) where the look shows nothing on its giver. A tribe that still has the ribbon keeps the rings:
 * the ribbon draws nothing on its giver. A card with a self-buff effect of its own (Embermouth) keeps that.
 */
export const STOCK_SELF_BUFF = 'self-buff-burst';
export const stockSelfBuff = (cardId: string): boolean => bindingFor(cardId, 'minionSelfBuffed')?.def === STOCK_SELF_BUFF;

/** In a Shop action. */
export const sharesTribeGift = (uid: string, cardId: string, run: Pick<RunState, 'recruitBuffFx' | 'auraFx'> & { board: readonly { uid: string; cardId: string }[] }): boolean => {
  if (!stockSelfBuff(cardId)) return false;
  const imps = (run.auraFx ?? []).some((a) => a.tribe === 'demon');
  return run.recruitBuffFx.some((e) => e.sourceUid === uid && tribeGift(e) !== null && !soulsInShop(run.auraFx, e)
    && !(imps && isImpCard(run.board.find((c) => c.uid === e.targetUid)?.cardId)));
};

/** In a fight, for the buffs of one moment. */
export const sharesTribeCast = (uid: string, cardOf: ReadonlyMap<string, string> | undefined, casts: readonly BuffCast[]): boolean => {
  const giver = cardOf?.get(uid);
  if (!giver || !cardOf || sourceBuffDefFor(giver) !== null) return false;
  return casts.some((c) => c.source === uid && c.spellId === undefined && !(c.imp && isImpCard(cardOf.get(c.target))) && !isSoulBuff(c, cardOf)
    && tribeLookFor(giver, { ancient: ancientOfLabel(c.label, undefined), fight: true, arrived: c.arrived, core: c.core }) !== null);
};

/** At End of Turn: the beats on which the minion that set them off plays its tribe effect for an ally. */
export function tribeGiftBeats(t: Pick<CompiledTimeline, 'beats' | 'consequenceDeliveries'>, echoOwners?: ReadonlyMap<string, { uid: string; cardId: string }>): Set<string> {
  const beats = new Map(t.beats.map((b) => [b.id, b])), said = t.consequenceDeliveries.map((d) => ({ id: d.beatId, what: d.consequence.payload as ConsequenceEvent }));
  const other = new Set(said.filter((d) => d.what.type === 'auraChanged' && (d.what.aura === 'impAura' || d.what.aura === 'undeadAura')).map((d) => d.id)); // grins and soul edges
  const out = new Set<string>();
  for (const { id, what: c } of said) {
    if (c.type !== 'statsChanged' || c.target.zone !== 'board' || (c.channel && c.channel !== 'ordinary') || c.spellId || c.castByRune || c.castByUid || c.shouts?.length || c.overflows?.length || other.has(id)) continue;
    const src = beats.get(id)?.source, giver = echoOwners?.get(id) ?? (src?.kind === 'minion' && src.uid ? { uid: src.uid, cardId: src.id } : undefined);
    if (giver && giver.uid !== c.target.uid && stockSelfBuff(giver.cardId) && !bindingFor(giver.cardId, 'minionBuffed') && tribeLookFor(giver.cardId)) out.add(id);
  }
  return out;
}
