/**
 * RED RAKE, who plays it (R-FX-RED-RAKE-01, owner 2026-12-22). The one place that decides it: a card whose damage to its OWN side has
 * no effect of its own is listed here, and nothing else in the game needs to know. A card with its own effect (Fel Spikes' skewers,
 * Gasket's pass, Spinetail's whip) is never listed. A rune, a spell or a hero power that damages your minions calls `playRedRake`
 * with a `point` source (its badge, the pointer); none does yet.
 *
 * Pure and picture-free.
 */
import type { CombatEvent } from '@game/core';

/** Hawg cuts itself (its Shout); Eatah cuts every friendly Beast (its Echo). */
export const RED_RAKE_CARDS: ReadonlySet<string> = new Set(['b4_hawg', 'b4_eatah']);
export const isRedRake = (cardId: string | null | undefined): boolean => !!cardId && RED_RAKE_CARDS.has(cardId);

/** One fire of one source: every minion it damaged in one wave. `at`: each hit's place in the log. */
export interface RakeCast { source: string; wave: number; targets: { uid: string; amount: number; at: number }[] }

/**
 * The casts in this stretch of a fight's log: the `dmg` hits a listed card dealt, one cast per source per wave, so a source that
 * fires twice (a gilded Hawg or Eatah) is two casts, each on its own beat. A hit a Ward took is no `dmg`, so it is not cut.
 */
export function rakeCasts(events: readonly CombatEvent[], start: number, end: number, cardIds: ReadonlyMap<string, string>): RakeCast[] {
  const out: RakeCast[] = [];
  for (let i = Math.max(0, start); i < end && i < events.length; i++) {
    const e = events[i];
    if (e?.type !== 'dmg' || typeof e.source !== 'string' || e.wave === undefined || !isRedRake(cardIds.get(e.source))) continue;
    let cast = out.find((c) => c.source === e.source && c.wave === e.wave);
    if (!cast) { cast = { source: e.source, wave: e.wave, targets: [] }; out.push(cast); }
    if (!cast.targets.some((t) => t.uid === e.target)) cast.targets.push({ uid: e.target, amount: e.amount, at: i });
  }
  return out;
}

/** One hit record of the Shop (`RunState.recruitBuffFx`, a record with `damage`). */
export interface ShopHit { sourceUid?: string | null; sourceCardId?: string | null; targetUid: string; damage?: number }
/** The Shop's casts among records that land together: one per source, in the order given. Records that are not a listed card's hit
 *  are left out (they keep whatever plays them). */
export function shopRakeCasts<T extends ShopHit>(records: readonly T[]): { source: string; cardId: string; hits: T[] }[] {
  const out: { source: string; cardId: string; hits: T[] }[] = [];
  for (const r of records) {
    if (!r.damage || !r.sourceUid || !isRedRake(r.sourceCardId)) continue;
    let cast = out.find((c) => c.source === r.sourceUid);
    if (!cast) { cast = { source: r.sourceUid, cardId: r.sourceCardId!, hits: [] }; out.push(cast); }
    if (!cast.hits.some((h) => h.targetUid === r.targetUid)) cast.hits.push(r);
  }
  return out;
}
