import { CARD_INDEX } from '@game/content';
import { ATTACK_TO_HEALTH_EFFECT, attackToHealthLanding, attackToHealthRate, healthToAttackLanding, withAttackToHealth, withHealthToAttack, type Tribe } from '@game/core';
import { addBuff, isTribe } from './recruit';
import type { BoardCard, RunState } from './state';

/**
 * ── SEASON 1 UNDEAD (owner planner 2026-12-21): the Shop halves ─────────────────────────────────────────────
 *
 * One home for the season's Undead Shop-side bodies, so each chokepoint in `recruit.ts` is a one-line call. The
 * cross-phase bodies and Waster's rate + loop guard are in `core/effects/season1Undead.ts`; the combat halves are in
 * `core/effects/factories.ts` and `simulate.ts` under the same heading.
 */

/**
 * WASTER — "Your Undead gain Health when they gain Attack." Called from `addBuff`, the one place every Shop stat gain
 * lands: a BOARD minion of the Waster's type (Undead) that gains Attack gains that much Health, once per Waster on the
 * board (twice for a Gilded one). A Gild's doubled base is not a gain. One hop each way (see the core guard): it never
 * answers its own grant or a Flashover grant, and Flashover never answers it.
 */
export function wasterShopGain(state: RunState | null, card: BoardCard, attack: number, source: string): void {
  if (!state || attack <= 0 || source === 'Gild' || attackToHealthLanding() || healthToAttackLanding() || !state.board.includes(card)) return;
  const rate = attackToHealthRate(state.board, (c) => CARD_INDEX[c.cardId]?.effects ?? [], (tribe) => isTribe(card, tribe as Tribe));
  if (rate <= 0) return;
  const giver = state.board.find((c) => CARD_INDEX[c.cardId]?.effects.some((e) => e.do === ATTACK_TO_HEALTH_EFFECT));
  withAttackToHealth(() => withHealthToAttack(() => { addBuff(card, (giver && CARD_INDEX[giver.cardId]?.name) || 'Waster', 0, attack * rate); }));
}
