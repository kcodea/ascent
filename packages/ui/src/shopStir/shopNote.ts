import type { CombatEvent } from '@game/core';

/** A buff to the Shop's minions earned in a fight, as the engine narrates it: `+4/+4 Shop` for all of them, `+3/+3 next Shop (x2)`
 *  for all of the next Shop, twice over, `+6/+3 right-most Shop minion` for one (R-SHOP-STIR-02). */
export interface ShopNote { /** The minion that gave it, or `rune:` and the flag of the rune that did (R-RUNE-SHOP-MIST-01). */ uid: string; one: boolean; attack: number; health: number }
const NOTE = /^\+(-?\d+)\/\+(-?\d+) (?:(right-most Shop minion)|(?:next )?Shop(?: \(x(\d+)\))?)$/;
/** A rune that buffs the Shop in a fight (Reinvestment, Remains) says so on its own fire. Yours only: a foe's Shop is not on screen. */
const RUNE = 'rune:';
export const popRuneOf = (uid: string): string | null => (uid.startsWith(RUNE) ? uid.slice(RUNE.length) : null);
export const runeShopNoteOf = (e: CombatEvent | undefined): ShopNote | null => (e?.type === 'questTrigger' && e.shop && e.side === 'player' && (e.shop.attack > 0 || e.shop.health > 0) ? { uid: RUNE + e.flag, one: false, ...e.shop } : null);
export function shopNoteOf(e: CombatEvent | undefined): ShopNote | null {
  const m = e?.type === 'sc' && e.source && e.text ? NOTE.exec(e.text) : null;
  if (!m || e?.type !== 'sc') return null;
  const times = Number(m[4] ?? 1), attack = Number(m[1]) * times, health = Number(m[2]) * times;
  return attack > 0 || health > 0 ? { uid: e.source, one: !!m[3], attack, health } : null;
}
