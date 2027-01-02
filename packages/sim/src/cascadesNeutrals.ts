import { CARD_INDEX, equipmentOf } from '@game/content';
import { canCopy, type CardDef, type Tribe } from '@game/core';
import { equipmentState, tuneUpEquipment } from './equipment';
import { conjureToHand, gainGold, isTribe } from './recruit';
import type { BoardCard, RunState } from './state';

/**
 * ── CASCADES, NEUTRALS + SPELLS (owner roster 2026-11-29) — the Shop bodies ────────────────────────────────────
 *
 * One home for this batch's new behaviour, so `recruit.ts` carries only one-line factory entries:
 *
 *  - Pocket Change  (`spellGainGoldIfTypes`): Gold if you control minions of 3 different types.
 *  - Last Orders    (`armNextAleExtraCast`): the charge lives on the run (`lastOrdersArmed`), read by `spellCasts`.
 *  - Tune-Up        (`spellTuneUp`): refresh the selected Equipment's own charges, its next use costs 1 less.
 *  - Mirror Image   (`spellCopyTargetPlain`): a plain copy of the target to hand.
 *  - Again!         (`spellResetQuest`): a Quest minion that has paid its Reward counts its Quest from 0 again.
 *
 * The Equipment charge and cost rules themselves stay in `equipment.ts` (`equipmentOwnCapacity`, `equipmentCostOf`):
 * Tool Belt, Grand Architect and Tune-Up are terms of those two functions, never a second rule.
 * Bounty Board is paid in `minionQuest.ts` (`payBountyBoard`); Triple Seeker's type roll is `syncMinionQuestTypes`.
 */

/**
 * How many DIFFERENT types your board can show at once, one type per minion (Pocket Change).
 *
 * "Minions of 3 different types" needs three minions that can each stand for a different type, so a dual-type minion
 * counts as either of its types but never as both (the Exhibition ruling, 2026-08-16), an All-types minion fills any
 * one slot, and a Neutral has no type. That is a small matching problem: each minion takes one type nobody else took.
 * Solved by augmenting paths over the board (at most 7 minions), in board order, so it is deterministic and exact.
 */
export function distinctTypesControlled(state: Pick<RunState, 'board' | 'tribes'>): number {
  const types = new Set<Tribe>(state.tribes.filter((t) => t !== 'neutral'));
  for (const c of state.board) {
    const def = CARD_INDEX[c.cardId];
    for (const t of [c.tribe, def?.tribe2, ...(c.addedTribes ?? [])]) if (t && t !== 'neutral') types.add(t);
  }
  const all = [...types];
  const owner = new Map<Tribe, BoardCard>(); // type -> the minion standing for it
  const place = (card: BoardCard, seen: Set<Tribe>): boolean => {
    for (const t of all) {
      if (seen.has(t) || !isTribe(card, t)) continue;
      seen.add(t);
      const holder = owner.get(t);
      if (!holder || place(holder, seen)) { owner.set(t, card); return true; }
    }
    return false;
  };
  let count = 0;
  for (const card of state.board) if (place(card, new Set())) count++;
  return count;
}

/** POCKET CHANGE: "If you control minions of 3 different types, gain 3 Gold." Returns whether it paid. */
export function pocketChangeCast(state: RunState, types: number, amount: number): boolean {
  if (distinctTypesControlled(state) < types) return false;
  gainGold(state, amount);
  return true;
}

/** Is there an Equipment for a Tune-Up to act on: one held now, or one a board minion grants? Tune-Up is only offered
 *  (the Shop, spell Discovers, random spell grants: `runSpells`) while this holds. */
export function hasEquipmentInPlay(state: Partial<Pick<RunState, 'equipment' | 'board'>>): boolean {
  if ((state.equipment?.available.length ?? 0) > 0) return true;
  return (state.board ?? []).some((c) => !!equipmentOf(CARD_INDEX[c.cardId]));
}

/** The Equipment a Tune-Up lands on: the one the slot shows, else the left-most held. Undefined with none held. */
export function tuneUpTargetOf(state: Pick<RunState, 'equipment'>): string | undefined {
  const e = equipmentState(state);
  return e.available.some((g) => g.equipmentId === e.selectedEquipmentId) ? e.selectedEquipmentId : e.available[0]?.equipmentId;
}

/** TUNE-UP: "Refresh your Equipment charge. Its next use costs 1 less." The SELECTED Equipment (what the slot shows)
 *  gets all its own charges back and `less` Gold off its next use. Returns false with no Equipment held. */
export function tuneUpCast(state: RunState, less: number): boolean {
  const id = tuneUpTargetOf(state);
  return !!id && tuneUpEquipment(state, id, less);
}

/** MIRROR IMAGE: "Get a plain copy of a friendly minion." A fresh copy of the target's CARD (base stats plus the run's
 *  card-wide buffs, never Gilded, none of the target's own buffs), into hand. */
/**
 * AGAIN! (owner 2026-12-15): "reset a Quest minion that has granted a reward ... so that its quest can be completed
 * again. can be cast on gilded quest minions as well. this doesnt change stats". On a board minion whose own Quest is paid
 * (`minionQuestDone`):
 * its count goes back to 0 and the paid mark is cleared, so it is armed again exactly as when it first landed. Nothing
 * else on the body moves: stats, keywords, Gilding and a rolled Quest type all stay. Cast on a minion with no Quest (one that
 * EVOLVED for its Reward included) the spell is spent and does nothing. A Quest still in progress is refused before the
 * cast (`targetNotOpenQuest`, `spellRefusesTarget`), so the spell stays in hand.
 */
export function againCast(target: BoardCard | undefined): void {
  if (!target || !target.minionQuestDone || !CARD_INDEX[target.cardId]?.quest) return;
  target.minionQuestProgress = 0;
  target.minionQuestDone = undefined;
}

export function mirrorImageCast(state: RunState, target: BoardCard | undefined): void {
  const def: CardDef | undefined = target ? CARD_INDEX[target.cardId] : undefined;
  if (!def || def.spell || def.ruby || !canCopy(def.id)) return;
  conjureToHand(state, [def], 1);
}
