/**
 * WHICH GAINS ARE FLASHOVER'S FUSE (R-FX-FLASHOVER-FUSE-01), with nothing drawn behind it: what the combat replay and the Shop
 * need to know to hand a gain to the fuse and to hold its number until the fuse ignites.
 */
import { HEALTH_TO_ATTACK_EFFECT, healthToAttackRate } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { isTribe, type BoardCard } from '@game/sim';
import type { BuffCast } from '../choreo/channels/buffCast';

/** Flashover's evolved form, the one card whose passive this is. */
export const FLASHOVER_ID = 'd2_flashover_lit';

const isGiver = (cardId: string | undefined): boolean =>
  !!cardId && (CARD_INDEX[cardId]?.effects ?? []).some((e) => e.do === HEALTH_TO_ATTACK_EFFECT);

/** Is a Flashover (any copy carrying the marker) on this board? */
export const hasFuseGiver = (board: readonly { cardId: string }[]): boolean => board.some((c) => isGiver(c.cardId));

/**
 * COMBAT: the engine gives a Dragon that gained Health its Attack as one buff from the FIRST Flashover on the side, with the
 * full amount (a Gilded one and a second copy add to it; owner ruling 2026-12-19: one fuse). That buff is Attack only, and its
 * source is that Flashover. A spell that gave the Health stamps its id on it too, so the id does not decide anything here.
 */
export const isFuseCast = (c: BuffCast, cardOf: ReadonlyMap<string, string>): boolean =>
  isGiver(cardOf.get(c.source)) && c.attack > 0 && c.health <= 0 && c.label === undefined;

/**
 * THE SHOP: a gain is seen as a board diff around whatever caused it, so Flashover's Attack is folded into the record of the
 * Health that set it off. This is that share, worked out the way `flashoverShopGain` (sim) gives it: a BOARD minion of the
 * marker's tribe, one per Flashover on the board, two for a Gilded one, never more than the Attack the record carries. Also
 * names the Flashover the engine credits (the first on the board). Null when the fuse has nothing to do with this gain.
 */
export function shopFuseShare(
  board: readonly BoardCard[],
  targetUid: string,
  gain: { attack: number; health: number },
): { giverUid: string; attack: number } | null {
  if (!(gain.health > 0) || !(gain.attack > 0)) return null;
  const target = board.find((c) => c.uid === targetUid);
  const giver = board.find((c) => isGiver(c.cardId));
  if (!target || !giver) return null;
  const rate = healthToAttackRate(board, (c) => CARD_INDEX[c.cardId]?.effects ?? [], (tribe) => isTribe(target, tribe as Parameters<typeof isTribe>[1]));
  const attack = Math.min(gain.attack, gain.health * rate);
  return attack > 0 ? { giverUid: giver.uid, attack } : null;
}
