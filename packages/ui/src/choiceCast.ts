import type { RunState } from '@game/sim';

type Before = Pick<RunState, 'chooseOne' | 'pendingTarget' | 'hand'>;
/**
 * The Choose One SPELL that a pick, or the aim after it, has just cast (R-FX-CHOICE-CAST-01). Dropping one casts nothing: it only opens the choice,
 * and the choice may still open an aim. It is cast when it leaves the hand, so that is what is asked. Null for everything else: a minion, an
 * Equipment, a refused pick, a cancel, and Common Ground's second pick (its cast showed when it was dropped on the first).
 */
export function castByChoice(before: Before, after: Pick<RunState, 'hand'>): { cardId: string; card: RunState['hand'][number] } | null {
  const c = before.chooseOne ?? before.pendingTarget;
  if (!c?.spell || before.pendingTarget?.spellFirstUid) return null;
  const card = before.hand.find((h) => h.uid === c.uid);
  return card && !after.hand.some((h) => h.uid === c.uid) ? { cardId: c.cardId, card } : null;
}
