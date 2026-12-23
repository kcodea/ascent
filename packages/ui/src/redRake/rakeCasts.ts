/**
 * RED RAKE, who plays it (R-FX-RED-RAKE-01, owner 2026-12-22). The one place that decides it: a card whose damage to its OWN side has
 * no effect of its own is listed here, and nothing else in the game needs to know. A card with its own effect (Fel Spikes' skewers,
 * Gasket's pass, Spinetail's whip) is never listed. A rune, a spell or a hero power that damages your minions calls `playRedRake`
 * with a `point` source: Rune of Aggressive from its badge (`RED_RAKE_RUNES`, R-RUNE-RED-RAKE-01).
 *
 * Pure and picture-free.
 */
import type { CombatEvent } from '@game/core';

/** Hawg cuts itself (its Shout); Eatah cuts every friendly Beast (its Echo). */
export const RED_RAKE_CARDS: ReadonlySet<string> = new Set(['b4_hawg', 'b4_eatah']);
export const isRedRake = (cardId: string | null | undefined): boolean => !!cardId && RED_RAKE_CARDS.has(cardId);

/** The runes that cut your own minions, by the flag their fire is marked with. The hit itself names the cut minion as its source. */
export const RED_RAKE_RUNES: ReadonlySet<string> = new Set(['runeAggressive']);
export interface RakeRune { flag: string; side: 'player' | 'enemy' }
/** How far (events) before its hit a rune's fire may sit. */
const FIRE_WINDOW = 8;
/** The rune behind this self-inflicted hit: its fire names the minion (`from`), with no other hit of that minion between them. */
function runeBehind(events: readonly CombatEvent[], at: number, uid: string): RakeRune | null {
  for (let i = at - 1; i >= Math.max(0, at - FIRE_WINDOW); i--) {
    const e = events[i];
    if (e?.type === 'dmg' && e.target === uid) return null;
    if (e?.type === 'questTrigger' && e.from === uid && RED_RAKE_RUNES.has(e.flag)) return { flag: e.flag, side: e.side };
  }
  return null;
}

/** One fire of one source: every minion it damaged in one wave. `at`: each hit's place in the log. `rune`: a rune did it, so it leaves the badge. */
export interface RakeCast { rune?: RakeRune; source: string; wave: number; targets: { uid: string; amount: number; at: number }[] }

/**
 * The casts in this stretch of a fight's log: the `dmg` hits a listed card dealt, one cast per source per wave, so a source that
 * fires twice (a gilded Hawg or Eatah) is two casts, each on its own beat. A hit a Ward took is no `dmg`, so it is not cut.
 */
export function rakeCasts(events: readonly CombatEvent[], start: number, end: number, cardIds: ReadonlyMap<string, string>): RakeCast[] {
  const out: RakeCast[] = [];
  for (let i = Math.max(0, start); i < end && i < events.length; i++) {
    const e = events[i];
    if (e?.type !== 'dmg' || typeof e.source !== 'string' || e.wave === undefined) continue;
    const rune = e.source === e.target ? runeBehind(events, i, e.target) : null;
    if (!rune && !isRedRake(cardIds.get(e.source))) continue;
    let cast = out.find((c) => c.source === e.source && c.wave === e.wave);
    if (!cast) { cast = { ...(rune ? { rune } : {}), source: e.source, wave: e.wave, targets: [] }; out.push(cast); }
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
